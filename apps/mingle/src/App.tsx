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
import { Live } from "./screens/Live";
import { Pair } from "./screens/Pair";
import { Result } from "./screens/Result";
import {
  discardSession,
  listSessions,
  newManifest,
  nextPickupCode,
  requestPrint,
  type SessionManifest,
  saveSession,
  stripUrl,
} from "./sessions";
import { MINGLE_CANVAS } from "./ui";
import { startUploader, type UploadState } from "./upload";

/** Alur Mingle sebagai state machine eksplisit (konvensi CLAUDE.md). */
type Screen =
  | { name: "boot" }
  | { name: "pair" }
  | { name: "events"; device: PairResponse }
  | { name: "desk"; device: PairResponse }
  | { name: "camera"; device: PairResponse; event: MingleEvent }
  | { name: "live"; device: PairResponse; event: MingleEvent; info: CameraInfo }
  | { name: "crew"; device: PairResponse; event: MingleEvent; info: CameraInfo }
  | {
      name: "result";
      device: PairResponse;
      event: MingleEvent;
      info: CameraInfo;
      session: SessionManifest;
      url: string;
    };

export function App() {
  const [screen, setScreen] = useState<Screen>({ name: "boot" });
  const camera = useMemo(() => createCamera(), []);
  const [recent, setRecent] = useState<string[]>([]);
  const [count, setCount] = useState(0);
  const [composing, setComposing] = useState(false);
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

  // Jepretan dari tombol kamera / layar → render (template-engine) → simpan lokal → M05. Tanpa jaringan.
  // Jepretan diantrekan, tidak pernah ditolak: rana boleh ditekan lagi saat foto sebelumnya masih disimpan.
  const screenRef = useRef(screen);
  screenRef.current = screen;
  const queue = useRef<Promise<void>>(Promise.resolve());
  /** Simpan sesi terakhir: Cetak di layar hasil menunggu ini supaya manifest sudah ada di disk. */
  const saving = useRef<Promise<void>>(Promise.resolve());
  const process = useCallback(async (photo: Blob) => {
    const s = screenRef.current;
    if (s.name !== "live" && s.name !== "result") return;
    setComposing(true);
    const bitmap = await createImageBitmap(photo);
    const pickupCode = await nextPickupCode(s.event.id, s.device.shortCode);
    const { piece, sheet } = await renderStrip(s.event, bitmap, pickupCode);
    bitmap.close();
    // Cetak otomatis (setelan acara): langsung antre ke meja cetak, tanpa tombol Cetak.
    const session = newManifest(s.event.id, pickupCode, {
      autoPrint: s.event.settings.autoPrint,
      paper: printPaper(s.event.layout.paper),
    });
    const url = URL.createObjectURL(piece);
    // Tamu langsung melihat hasil; jepretan berikutnya menunggu sampai sesi ini tersimpan.
    setScreen({ ...s, name: "result", session, url });
    setComposing(false);
    saving.current = saveSession(session, photo, piece, sheet);
    await saving.current;
    setRecent((r) => [url, ...r].slice(0, 3));
    setCount((n) => n + 1);
    uploader.current?.kick();
    if (session.print === "queued") printer.current?.kick();
  }, []);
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

  const toLive = useCallback(
    () => setScreen((s) => (s.name === "result" ? { ...s, name: "live" } : s)),
    [],
  );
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
          onShoot={() => void camera.capture().then(shoot)}
          onCrew={() => setScreen({ ...screen, name: "crew" })}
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
        />
      )}
      {screen.name === "result" && (
        <Result
          key={screen.session.id}
          sessionId={screen.session.id}
          stripUrl={screen.url}
          pickupCode={screen.session.pickupCode}
          seconds={screen.event.settings.resultSec}
          printed={screen.session.print === "queued"}
          onPrint={() => {
            const session = { ...screen.session, print: "queued" as const };
            // Cetak dari manifest terbaru di disk (bukan salinan layar), lalu langsung kirim ke meja cetak.
            void saving.current
              .then(() => requestPrint(session.id))
              .then(() => printer.current?.kick());
            setScreen({ ...screen, session });
          }}
          onDiscard={() => {
            void discardSession(screen.session.id);
            setRecent((r) => r.filter((u) => u !== screen.url));
            setCount((n) => Math.max(0, n - 1));
            toLive();
          }}
          onDone={toLive}
        />
      )}
    </Stage>
  );
}
