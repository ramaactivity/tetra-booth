import { KeepAwake } from "@capacitor-community/keep-awake";
import { Stage } from "@tetra/booth-core";
import { kv } from "@tetra/platform-capacitor";
import { PairResponse, printPaper } from "@tetra/shared";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { loadMingleEvent, type MingleEvent, renderStrip } from "./bundle";
import { type CameraInfo, createCamera } from "./camera";
import { type DeskState, startDesk } from "./desk";
import { Camera } from "./screens/Camera";
import { Crew } from "./screens/Crew";
import { Desk } from "./screens/Desk";
import { Events } from "./screens/Events";
import { Gallery } from "./screens/Gallery";
import { Live } from "./screens/Live";
import { Pair } from "./screens/Pair";
import { Result } from "./screens/Result";
import {
  listSessions,
  newManifest,
  nextPickupCode,
  requestPrint,
  type SessionManifest,
  saveSession,
  stripUrl,
  updateManifest,
} from "./sessions";
import { MINGLE_CANVAS } from "./ui";
import { startUploader, type UploadState } from "./upload";

/** Satu jepretan: file asli dari kamera + object URL untuk galeri layar hasil. */
type Shot = { blob: Blob; url: string };
/** Tamu menekan Ulang foto ke-`index` di layar hasil; jepretan berikutnya menggantikan foto itu (#353). */
type Retake = {
  session: SessionManifest;
  shots: Shot[];
  used: number[];
  index: number;
  url: string;
};

/** Alur Mingle sebagai state machine eksplisit (konvensi CLAUDE.md). */
type Screen =
  | { name: "boot" }
  | { name: "pair" }
  | { name: "events"; device: PairResponse }
  | { name: "desk"; device: PairResponse }
  | { name: "camera"; device: PairResponse; event: MingleEvent }
  | {
      name: "live";
      device: PairResponse;
      event: MingleEvent;
      info: CameraInfo;
      /** Jepretan sesi yang sedang dikumpulkan (frame > 1 slot): satu jepretan per slot (#353). */
      draft?: Shot[];
      retake?: Retake;
    }
  | { name: "crew"; device: PairResponse; event: MingleEvent; info: CameraInfo }
  | { name: "gallery"; device: PairResponse; event: MingleEvent; info: CameraInfo }
  | {
      name: "result";
      device: PairResponse;
      event: MingleEvent;
      info: CameraInfo;
      session: SessionManifest;
      /** Desain berbingkai (piece) untuk tampilan Cetakan. */
      url: string;
      shots: Shot[];
      /** Ulang foto yang sudah dipakai, per foto. */
      used: number[];
      /** Foto yang tampil saat layar hasil dibuka (setelah Ulang = foto yang diulang). */
      index: number;
    };

export function App() {
  const [screen, setScreen] = useState<Screen>({ name: "boot" });
  const camera = useMemo(() => createCamera(), []);
  const [recent, setRecent] = useState<string[]>([]);
  const [count, setCount] = useState(0);
  const [composing, setComposing] = useState(false);
  /** Tombol Cetak di layar hasil: setelan acara (paket dengan cetak), bisa diubah crew di tablet ini (#353). */
  const [printOn, setPrintOn] = useState(true);
  const [upload, setUpload] = useState<UploadState>({ pending: 0, error: null });
  const uploader = useRef<ReturnType<typeof startUploader> | null>(null);
  const [desk, setDesk] = useState<DeskState>({ target: null, check: null, pending: 0 });
  const printer = useRef<ReturnType<typeof startDesk> | null>(null);
  const deviceName = "device" in screen ? screen.device.name : null;
  // Antrean unggah jalan sejak tablet terpasang, terpisah dari layar (MG4, TSD §4.2).
  const token = "device" in screen ? screen.device.token : null;
  useEffect(() => {
    if (!token) return;
    const u = startUploader(token, setUpload);
    uploader.current = u;
    return () => {
      u.stop();
      uploader.current = null;
    };
  }, [token]);

  // Antrean meja cetak (MG5) juga jalan sejak tablet terpasang, terpisah dari unggah: cetak tidak menunggu internet.
  useEffect(() => {
    if (!deviceName) return;
    const d = startDesk(() => deviceName, setDesk);
    printer.current = d;
    return () => {
      d.stop();
      printer.current = null;
    };
  }, [deviceName]);

  useEffect(() => {
    void (async () => {
      const saved = PairResponse.safeParse(JSON.parse((await kv.get("device")) ?? "null"));
      setScreen(saved.success ? { name: "events", device: saved.data } : { name: "pair" });
    })();
  }, []);

  // Layar tetap menyala selama live view & hasil (02-DESIGN-NOTES aturan 7).
  const shooting = screen.name === "live" || screen.name === "result";
  useEffect(() => {
    if (!shooting) return;
    void KeepAwake.keepAwake().catch(() => {});
    return () => void KeepAwake.allowSleep().catch(() => {});
  }, [shooting]);

  // Jepretan dari tombol kamera / layar → kumpulkan satu per slot → render (template-engine) → simpan lokal → M05.
  // Tanpa jaringan. Jepretan diantrekan, tidak pernah ditolak: rana boleh ditekan lagi saat foto sebelumnya disimpan.
  const screenRef = useRef(screen);
  screenRef.current = screen;
  const queue = useRef<Promise<void>>(Promise.resolve());
  /** Simpan sesi terakhir: Selesai menunggu ini supaya manifest sudah ada di disk. */
  const saving = useRef<Promise<void>>(Promise.resolve());

  /** Tamu selesai di layar hasil: sesi boleh diunggah & dicetak. */
  const finish = useCallback((session: SessionManifest, shots: Shot[]) => {
    for (const s of shots) URL.revokeObjectURL(s.url);
    void saving.current
      .then(() => updateManifest(session.id, { open: false }))
      .then(() => {
        uploader.current?.kick();
        printer.current?.kick();
      });
  }, []);

  const process = useCallback(
    async (photo: Blob) => {
      let s = screenRef.current;
      if (s.name !== "live" && s.name !== "result") return;
      const shot: Shot = { blob: photo, url: URL.createObjectURL(photo) };
      if (s.name === "result") {
        // Jepretan baru memotong layar hasil: tamu sebelumnya dianggap selesai.
        finish(s.session, s.shots);
        s = { ...s, name: "live", draft: [] };
      }
      const live = s;
      const slots = Math.max(1, live.event.layout.slots.length);
      let shots: Shot[];
      let used: number[];
      let index = 0;
      const r = live.retake;
      if (r) {
        URL.revokeObjectURL(r.shots[r.index]?.url ?? "");
        shots = r.shots.with(r.index, shot);
        used = r.used.with(r.index, (r.used[r.index] ?? 0) + 1);
        index = r.index;
      } else {
        shots = [...(live.draft ?? []), shot];
        used = shots.map(() => 0);
        if (shots.length < slots) {
          setScreen({ ...live, draft: shots });
          return;
        }
      }
      setComposing(true);
      const bitmaps = await Promise.all(shots.map((x) => createImageBitmap(x.blob)));
      const pickupCode =
        r?.session.pickupCode ?? (await nextPickupCode(live.event.id, live.device.shortCode));
      const { piece, sheet } = await renderStrip(live.event, bitmaps, pickupCode);
      for (const b of bitmaps) b.close();
      const session = r
        ? { ...r.session, retakes: r.session.retakes + 1 }
        : newManifest(live.event.id, pickupCode, {
            // Cetak otomatis (setelan acara): antre ke meja cetak setelah tamu selesai (`held`).
            autoPrint: live.event.settings.autoPrint,
            paper: printPaper(live.event.layout.paper),
            shots: slots,
          });
      const url = URL.createObjectURL(piece);
      const { draft: _d, retake: _r, ...base } = live;
      setScreen({ ...base, name: "result", session, url, shots, used, index });
      setComposing(false);
      saving.current = saveSession(
        session,
        shots.map((x) => x.blob),
        piece,
        sheet,
      );
      await saving.current;
      if (r) setRecent((list) => list.map((u) => (u === r.url ? url : u)));
      else {
        setRecent((list) => [url, ...list].slice(0, 3));
        setCount((n) => n + 1);
      }
    },
    [finish],
  );
  const shoot = useCallback(
    (photo: Blob) => {
      queue.current = queue.current
        .then(() => process(photo))
        .catch((e: unknown) => {
          setComposing(false);
          console.error("jepretan gagal diproses", e);
        });
    },
    [process],
  );
  useEffect(() => (shooting ? camera.onShutter(shoot) : undefined), [camera, shooting, shoot]);

  /** Selesai (tombol / waktu habis): sesi dilepas ke unggah & cetak, kembali ke live view. */
  const done = useCallback(() => {
    const s = screenRef.current;
    if (s.name !== "result") return;
    finish(s.session, s.shots);
    const { session: _s, url: _u, shots: _sh, used: _us, index: _i, ...base } = s;
    setScreen({ ...base, name: "live" });
  }, [finish]);
  const onReady = useCallback(
    (info: CameraInfo) =>
      setScreen((s) => (s.name === "camera" ? { ...s, name: "live", info } : s)),
    [],
  );

  return (
    <Stage design={MINGLE_CANVAS}>
      {screen.name === "pair" && (
        <Pair onPaired={(device) => setScreen({ name: "events", device })} />
      )}
      {screen.name === "events" && (
        <Events
          device={screen.device}
          desk={desk.target?.name ?? null}
          onDesk={() => setScreen({ name: "desk", device: screen.device })}
          onUse={async (e) => {
            await kv.set("activeEvent", e.id);
            const event = await loadMingleEvent(e.id);
            const crewPrint = await kv.get(`print:${e.id}`);
            setPrintOn(crewPrint ? crewPrint === "on" : event.settings.print);
            const done = await listSessions(e.id);
            setCount(done.length);
            setRecent(await Promise.all(done.slice(0, 3).map((s) => stripUrl(s.id))));
            setScreen({ name: "camera", device: screen.device, event });
          }}
        />
      )}
      {screen.name === "desk" && (
        <Desk
          device={screen.device.name}
          onDone={() => {
            printer.current?.kick();
            setScreen({ name: "events", device: screen.device });
          }}
        />
      )}
      {screen.name === "camera" && (
        <Camera
          camera={camera}
          device={screen.device.name}
          onReady={onReady}
          onBack={() => setScreen({ name: "events", device: screen.device })}
        />
      )}
      {screen.name === "live" && (
        <Live
          camera={camera}
          info={screen.info}
          event={screen.event}
          recent={recent}
          count={count}
          upload={upload}
          desk={desk}
          composing={composing}
          shot={
            screen.retake
              ? { retake: screen.retake.index + 1 }
              : screen.draft?.length
                ? { n: screen.draft.length + 1, of: screen.event.layout.slots.length }
                : null
          }
          onCancel={() => {
            const r = screen.retake;
            if (r) {
              // Batal ulang: kembali ke layar hasil dengan foto lama.
              const { retake: _r, draft: _d, ...base } = screen;
              setScreen({
                ...base,
                name: "result",
                session: r.session,
                url: r.url,
                shots: r.shots,
                used: r.used,
                index: r.index,
              });
            } else {
              for (const s of screen.draft ?? []) URL.revokeObjectURL(s.url);
              setScreen({ ...screen, draft: [] });
            }
          }}
          onShoot={() => void camera.capture().then(shoot)}
          onCrew={() => setScreen({ ...screen, name: "crew" })}
          onGallery={() => setScreen({ ...screen, name: "gallery" })}
        />
      )}
      {screen.name === "gallery" && (
        <Gallery
          event={screen.event}
          print={printOn}
          publicUrl={screen.event.publicUrl}
          onBack={() => setScreen({ ...screen, name: "live" })}
          onPrinted={() => printer.current?.kick()}
        />
      )}
      {screen.name === "crew" && (
        <Crew
          device={screen.device.name}
          deviceToken={screen.device.token}
          event={screen.event}
          info={screen.info}
          upload={upload}
          desk={desk}
          onBack={() => setScreen({ ...screen, name: "live" })}
          onEvents={() => setScreen({ name: "events", device: screen.device })}
          onDesk={() => setScreen({ name: "desk", device: screen.device })}
          onReprint={() => printer.current?.kick()}
          onGallery={() => setScreen({ ...screen, name: "gallery" })}
          print={printOn}
          onPrint={(on) => {
            setPrintOn(on);
            void kv.set(`print:${screen.event.id}`, on ? "on" : "off");
          }}
        />
      )}
      {screen.name === "result" && (
        <Result
          key={`${screen.session.id}-${screen.session.retakes}`}
          sessionId={screen.session.id}
          pieceUrl={screen.url}
          layout={screen.event.layout}
          photos={screen.shots.map((s) => s.url)}
          used={screen.used}
          retakeMax={screen.event.retakeMax}
          start={screen.index}
          seconds={screen.event.settings.resultSec}
          print={printOn ? (screen.session.print === "queued" ? "queued" : "ready") : "off"}
          onPrint={() => {
            const session = { ...screen.session, print: "queued" as const };
            // Ditandai di manifest; meja cetak mengirimnya setelah tamu selesai (`held`), jadi Ulang foto tetap ikut.
            void saving.current.then(() => requestPrint(session.id));
            setScreen({ ...screen, session });
          }}
          onRetake={(index) => {
            const { session, url, shots, used, index: _i, ...base } = screen;
            setScreen({ ...base, name: "live", retake: { session, shots, used, index, url } });
          }}
          onDone={done}
        />
      )}
    </Stage>
  );
}
