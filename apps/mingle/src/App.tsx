import { KeepAwake } from "@capacitor-community/keep-awake";
import { Stage } from "@tetra/booth-core";
import { kv } from "@tetra/platform-capacitor";
import { type BoothStatus, PairResponse, printPaper } from "@tetra/shared";
import { Printer } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { loadMingleEvent, type MingleEvent, renderStrip, uprightPortrait } from "./bundle";
import { type CameraInfo, type CameraSource, createCameraFor } from "./camera";
import { copy } from "./copy";
import { type DeskState, deskReason, startDesk } from "./desk";
import { gb, LOW_SPACE, startPublish, useSpace } from "./folder";
import { startHeartbeat } from "./heartbeat";
import { setPortrait } from "./kiosk";
import { logLine } from "./log";
import {
  loadOverrides,
  loadRun,
  type Overrides,
  onGuestSession,
  type Run,
  resume,
  saveOverrides,
  saveRun,
} from "./run";
import { Attract } from "./screens/Attract";
import { Bumper } from "./screens/Bumper";
import { Camera } from "./screens/Camera";
import { Crew } from "./screens/Crew";
import { Desk } from "./screens/Desk";
import { Events } from "./screens/Events";
import { Gallery, src } from "./screens/Gallery";
import { Live } from "./screens/Live";
import { Pair } from "./screens/Pair";
import { GUEST_BASE, Result } from "./screens/Result";
import { StartDialog } from "./screens/StartDialog";
import {
  discardSession,
  galleryPaths,
  listSessions,
  newManifest,
  nextPickupCode,
  requestPrint,
  type SessionManifest,
  saveSession,
  updateManifest,
} from "./sessions";
import { Look } from "./sticker";
import { MINGLE_CANVAS, useBattery } from "./ui";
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

/** Mode Event: live view tanpa sesi selama ini → layar awal (sama dengan batas diam pilih desain booth). */
const LIVE_IDLE_MS = 60_000;
/** Lama tanda "Cetakan diproses" tampil (cukup dibaca crew sekali lirik, tidak menahan tamu berikutnya). */
const SENT_MS = 4000;

/** Alur Mingle sebagai state machine eksplisit (konvensi CLAUDE.md). */
type Screen =
  | { name: "boot" }
  | { name: "pair" }
  | { name: "events"; device: PairResponse }
  | {
      name: "desk";
      device: PairResponse;
      /** Dibuka dari Backstage: kembali ke Backstage (acara & kamera tetap), bukan ke Pilih acara. */
      from?: { event: MingleEvent; info: CameraInfo; fromEvents?: boolean };
    }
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
  /** Mode Event (#397): layar awal tanpa live view; `pick` = layar pilih desain (acara 2–5 desain). */
  | { name: "attract"; device: PairResponse; event: MingleEvent; info: CameraInfo; pick?: boolean }
  /** `fromEvents`: dibuka dari Pilih acara sebelum kamera tersambung → Kembali ke Pilih acara, bukan layar foto. */
  | {
      name: "crew";
      device: PairResponse;
      event: MingleEvent;
      info: CameraInfo;
      fromEvents?: boolean;
    }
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
  // Bumper pembuka tiap app dibuka (#409); uji otomatis (webdriver) langsung ke layar pertama.
  const [bumper, setBumper] = useState(() => !navigator.webdriver);
  // Sumber foto per tablet (#363): DSLR lewat USB atau kamera bawaan tablet belakang / depan.
  const [source, setSourceState] = useState<CameraSource>("dslr");
  const camera = useMemo(() => createCameraFor(source), [source]);
  const sourceRef = useRef(source);
  sourceRef.current = source;
  useEffect(() => () => camera.close?.(), [camera]);
  /** Tombol galeri di live view: foto pertama sesi terakhir saja (bukan desain berbingkai/tumpukan, masukan Rama 1 Des). */
  const [recent, setRecent] = useState<{ id: string; url: string }[]>([]);
  const [_count, setCount] = useState(0);
  const [composing, setComposing] = useState(false);
  /**
   * Foto yang sedang dijepret / diproses (jepret dari layar yang belum kembali + jepretan yang belum masuk slot).
   * Selama > 0 live view menampilkan layar "Cekrek!" dan tombol jepret terkunci (audit 15 Des: tamu menekan lagi
   * karena tidak ada tanda foto sedang diambil).
   */
  const [busy, setBusy] = useState(0);
  /** Jepretan terakhir gagal / dilepas crew: pesan di layar foto sampai jepretan berikutnya berhasil. */
  const [camErr, setCamErr] = useState(false);
  /** Waktu layar hasil terakhir dibuka: jepretan yang datang sebelum itu milik sesi yang sudah lengkap. */
  const resultAt = useRef(0);
  /** Timer acara (Backstage, #357) & setelan acara yang diubah crew di tablet ini. */
  const [run, setRunState] = useState<Run>({ state: "idle", pausedMs: 0, ticks: {} });
  const [ov, setOv] = useState<Overrides>({});
  /** Mode tes (Tes dulu): sesi tidak diunggah, tidak masuk galeri & rekap. */
  const [test, setTest] = useState(false);
  /** Dialog "Acara sudah mulai?" di atas live view. */
  const [ask, setAsk] = useState(false);
  /** PIN Backstage sudah dibuka dan belum ada tamu berfoto sejak itu: kembali dari dialog tanpa PIN lagi. */
  const [unlocked, setUnlocked] = useState(false);
  const runRef = useRef(run);
  runRef.current = run;
  const testRef = useRef(test);
  testRef.current = test;
  const ovRef = useRef(ov);
  ovRef.current = ov;
  const setRun = useCallback((eventId: string, r: Run) => {
    setRunState(r);
    void saveRun(eventId, r);
  }, []);
  /**
   * Kembali "ke kamera": Mode Event = layar awal (live view mati sampai tamu mulai, #397); mode Mingle & sesi tes =
   * live view. Desain ikut mode: Mode Event memakai desain booth acara, Mingle memakai desain tablet.
   */
  const home = useCallback(
    (s: { device: PairResponse; event: MingleEvent; info: CameraInfo }): Screen => {
      const base = { device: s.device, info: s.info };
      if (ovRef.current.mode !== "event")
        return { ...base, name: "live", event: { ...s.event, layout: s.event.mingleLayout } };
      if (!testRef.current) return { ...base, name: "attract", event: s.event };
      const d = s.event.designs[0];
      return { ...base, name: "live", event: d ? { ...s.event, layout: d.layout } : s.event };
    },
    [],
  );
  /** Setelan efektif = ubahan crew di tablet, kalau tidak ada ikut dashboard. */
  const eff = (e: MingleEvent) => ({
    resultSec: ov.resultSec ?? e.settings.resultSec,
    retakeMax: ov.retakeMax ?? e.retakeMax,
    mode: ov.mode ?? "mingle",
    maxPrints: ov.maxPrints ?? e.maxPrints,
    print: ov.print ?? e.settings.print,
    autoPrint: ov.autoPrint ?? e.settings.autoPrint,
    mirrorSec: ov.mirrorSec ?? e.settings.mirrorSec,
    countdownSec: ov.countdownSec ?? e.settings.countdownSec,
    countdownSound: ov.countdownSound ?? e.settings.countdownSound,
    look: Look.parse(ov.look ?? {}),
    orientation: ov.orientation ?? e.settings.orientation,
    camRotate: ov.camRotate ?? 90,
  });
  const [upload, setUpload] = useState<UploadState>({ pending: 0, error: null });
  const uploader = useRef<ReturnType<typeof startUploader> | null>(null);
  const [desk, setDesk] = useState<DeskState>({
    target: null,
    check: null,
    pending: 0,
    backup: null,
  });
  /** Kembali dari layar meja cetak ke Backstage: buka halaman Meja cetak lagi (sekali pakai). */
  const crewPage = useRef<"desk" | null>(null);
  const printer = useRef<ReturnType<typeof startDesk> | null>(null);
  const deviceName = "device" in screen ? screen.device.name : null;
  /** Acara terakhir yang dibuka: salinan ke laptop tetap jalan saat crew membuka layar meja cetak / pilih acara. */
  const lastEvent = useRef<MingleEvent | null>(null);
  if ("event" in screen) lastEvent.current = screen.event;
  const battery = useBattery();
  const space = useSpace();
  /** Satu masalah untuk crew di layar foto; cetakan menunggu lebih penting dari baterai yang masih bisa dicas. */
  const alert = (() => {
    if (camErr) return copy.live.camNoReply;
    const n = desk.pending;
    if (n > 0 && (!desk.check || desk.check === "badkey"))
      return !desk.target
        ? copy.live.deskNone(n)
        : desk.check === "badkey"
          ? copy.live.deskKey(n)
          : copy.live.deskAway(n);
    if (space && space.free < LOW_SPACE) return copy.live.lowSpace(gb(space.free));
    if (battery && !battery.charging && battery.pct < 20) return copy.live.lowBattery(battery.pct);
    return null;
  })();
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

  // Kabar ke admin tiap 60 dtk + laporan jarak jauh (#410). Status dibaca dari ref supaya selalu yang terbaru.
  const lastInfo = useRef<CameraInfo | null>(null);
  if ("info" in screen) lastInfo.current = screen.info;
  const status = useRef<() => BoothStatus>(() => ({}));
  status.current = (): BoothStatus => {
    const e = lastEvent.current;
    // Kamera dari layar yang terbuka (tanpa menyalakan pencarian kamera): layar foto = siap, layar sambung = belum.
    const info = lastInfo.current;
    const ready = "info" in screen && !camErr;
    const camera =
      info && (ready || screen.name === "camera" || camErr)
        ? { kind: info.brand, connected: ready, model: info.model.slice(0, 80) }
        : undefined;
    return {
      ...(e ? { activeEvent: e.id, activeEventName: e.name.slice(0, 120) } : {}),
      ...(camera ? { camera } : {}),
      uploadPending: upload.pending,
      lastError: upload.error?.slice(0, 300) ?? null,
      ...(space ? { diskFreeGb: Math.round(space.free / 1e8) / 10 } : {}),
      ...(battery ? { battery } : {}),
      desk: {
        name: desk.target?.name.slice(0, 80) ?? null,
        url: desk.target?.url.slice(0, 120) ?? null,
        state: !desk.target
          ? "none"
          : desk.check === "badkey"
            ? "badkey"
            : desk.check
              ? "ok"
              : "unreachable",
        pending: desk.pending,
        reason:
          desk.check && desk.check !== "badkey" ? null : (deskReason()?.slice(0, 300) ?? null),
      },
    };
  };
  useEffect(() => {
    if (!token) return;
    return startHeartbeat(token, () => status.current());
  }, [token]);
  // Kamera putus/sambung dan pindah layar tercatat di log tablet (bahan "Minta laporan").
  useEffect(() => {
    logLine("INFO", `[layar] ${screen.name}`);
  }, [screen.name]);
  useEffect(() => {
    if (camErr) logLine("WARN", "[kamera] tidak menjawab");
  }, [camErr]);

  // Antrean meja cetak (MG5) juga jalan sejak tablet terpasang, terpisah dari unggah: cetak tidak menunggu internet.
  useEffect(() => {
    if (!deviceName) return;
    const current = () => {
      const e = lastEvent.current;
      return e ? { id: e.id, name: e.name, date: e.date } : null;
    };
    const d = startDesk(() => deviceName, setDesk, current);
    printer.current = d;
    // Salinan ke Documents tablet (folder yang terlihat di Files), tidak menunggu laptop maupun internet.
    const pub = startPublish(current);
    return () => {
      d.stop();
      pub.stop();
      printer.current = null;
    };
  }, [deviceName]);

  useEffect(() => {
    void (async () => {
      const src = await kv.get("cameraSource");
      if (src === "back" || src === "front") setSourceState(src);
      const saved = PairResponse.safeParse(JSON.parse((await kv.get("device")) ?? "null"));
      setScreen(saved.success ? { name: "events", device: saved.data } : { name: "pair" });
    })();
  }, []);

  // Layar tetap menyala & rana kamera didengar selama live view, hasil, dan galeri tamu (02-DESIGN-NOTES aturan 7).
  // Galeri ikut sejak audit 15 Des: dulu rana di galeri tidak didengar, fotonya ditahan plugin lalu tiba-tiba masuk
  // sebagai "Foto 1" saat kembali ke kamera.
  const shooting =
    screen.name === "live" ||
    screen.name === "attract" ||
    screen.name === "result" ||
    screen.name === "gallery";
  // Mode portrait (#353): layar acara (foto, hasil, galeri, Backstage) ikut orientasi acara; pasang tablet, pilih
  // acara, dan sambung kamera tetap mendatar.
  const portrait =
    (screen.name === "live" ||
      screen.name === "attract" ||
      screen.name === "result" ||
      screen.name === "gallery" ||
      screen.name === "crew") &&
    eff(screen.event).orientation === "portrait";
  useEffect(() => void setPortrait(portrait).catch(() => {}), [portrait]);
  useEffect(() => {
    if (screen.name === "crew") crewPage.current = null;
  }, [screen.name]);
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

  /**
   * Tamu selesai di layar hasil: sesi boleh diunggah & dicetak. `prints` (mode Event, Cetak & selesai) ditulis dalam
   * tulisan manifest yang sama: dua tulisan terpisah bisa saling menimpa.
   */
  const finish = useCallback((session: SessionManifest, shots: Shot[], prints = 0) => {
    for (const s of shots) URL.revokeObjectURL(s.url);
    const patch: Partial<SessionManifest> = { open: false };
    if (prints > 0) Object.assign(patch, { print: "queued", copies: prints });
    void saving.current
      .then(() => updateManifest(session.id, patch))
      .then(() => {
        uploader.current?.kick();
        printer.current?.kick();
      });
  }, []);

  const process = useCallback(
    async (raw: Blob, at: number, release: () => void) => {
      let s = screenRef.current;
      if (s.name !== "live" && s.name !== "result" && s.name !== "gallery" && s.name !== "attract")
        return;
      // Rana ditekan dua kali / jepretan sisa di slot terakhir: foto itu tiba sebelum layar hasil terbuka, jadi
      // bukan tamu berikutnya. Dulu foto ini memotong layar hasil dan membuka sesi baru (laporan Rama 15 Des).
      if (s.name === "result" && at < resultAt.current) {
        console.warn("jepretan sisa sesi sebelumnya dibuang");
        return;
      }
      // Mode portrait: DSLR tegak biasanya menandai putaran lewat EXIF; foto yang tetap mendatar diputar di sini.
      // Kamera tablet sudah mengikuti arah layar (sama dengan live view-nya), jadi tidak diputar.
      const o = ovRef.current;
      const photo =
        sourceRef.current === "dslr" &&
        (o.orientation ?? s.event.settings.orientation) === "portrait"
          ? await uprightPortrait(raw, o.camRotate ?? 90)
          : raw;
      const shot: Shot = { blob: photo, url: URL.createObjectURL(photo) };
      if (s.name === "result") {
        // Jepretan baru memotong layar hasil: tamu sebelumnya dianggap selesai.
        finish(s.session, s.shots);
        s = { ...s, name: "live", draft: [] };
      }
      // Rana ditekan saat tamu melihat galeri: kembali ke kamera, foto ini jadi foto pertama sesi baru.
      if (s.name === "gallery") s = { ...s, name: "live" };
      // Rana kamera ditekan di layar awal Mode Event: sesi baru dengan desain utama.
      if (s.name === "attract") {
        const d = s.event.designs[0];
        s = {
          name: "live",
          device: s.device,
          info: s.info,
          event: d ? { ...s.event, layout: d.layout } : s.event,
        };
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
      const session = r
        ? { ...r.session, retakes: r.session.retakes + 1 }
        : newManifest(live.event.id, pickupCode, {
            // Cetak otomatis (setelan acara): antre ke meja cetak setelah tamu selesai (`held`).
            // Paket tanpa cetak (soft file) tidak pernah dicetak otomatis, walau sakelarnya pernah dinyalakan.
            // Mode Event: crew memilih lembar di layar hasil; diam = tidak cetak (sama dengan booth desktop).
            autoPrint:
              ovRef.current.mode !== "event" &&
              (ovRef.current.print ?? live.event.settings.print) &&
              (ovRef.current.autoPrint ?? live.event.settings.autoPrint),
            paper: printPaper(live.event.layout.paper),
            shots: slots,
            test: testRef.current,
          });
      // Sesi dibuat sebelum render: QR di cetakan menunjuk halaman tamu sesi ini (/s/{id}).
      const { piece, sheet } = await renderStrip(
        live.event,
        bitmaps,
        pickupCode,
        `${GUEST_BASE}${session.id}`,
      );
      for (const b of bitmaps) b.close();
      const url = URL.createObjectURL(piece);
      const { draft: _d, retake: _r, ...base } = live;
      setScreen({ ...base, name: "result", session, url, shots, used, index });
      resultAt.current = Date.now();
      setComposing(false);
      // Layar "Cekrek!" selesai di sini, bukan setelah simpan ke disk (live view bisa dibuka lagi sebelum itu).
      release();
      saving.current = saveSession(
        session,
        shots.map((x) => x.blob),
        piece,
        sheet,
      );
      await saving.current;
      if (r) {
        // Foto pertama diulang: thumbnail tumpukan ikut diganti.
        if (r.index === 0 && shots[0]) {
          const first = URL.createObjectURL(shots[0].blob);
          setRecent((list) =>
            list.map((x) => {
              if (x.id !== session.id) return x;
              if (x.url.startsWith("blob:")) URL.revokeObjectURL(x.url);
              return { ...x, url: first };
            }),
          );
        }
      } else if (!session.test && shots[0]) {
        const first = URL.createObjectURL(shots[0].blob);
        setRecent((list) => {
          for (const x of list) if (x.url.startsWith("blob:")) URL.revokeObjectURL(x.url);
          return [{ id: session.id, url: first }];
        });
        setCount((n) => n + 1);
        setUnlocked(false);
        // Timer acara mulai sendiri saat tamu pertama berfoto (pola booth).
        const next = onGuestSession(runRef.current, session.createdAt);
        if (next) setRun(live.event.id, next);
      }
    },
    [finish, setRun],
  );
  const shoot = useCallback(
    (photo: Blob) => {
      const at = Date.now();
      let held = true;
      setCamErr(false);
      const release = () => {
        if (held) setBusy((n) => Math.max(0, n - 1));
        held = false;
      };
      setBusy((n) => n + 1);
      queue.current = queue.current
        .then(() => process(photo, at, release))
        .catch((e: unknown) => {
          setComposing(false);
          console.error("jepretan gagal diproses", e);
        })
        .finally(release);
    },
    [process],
  );
  // Rana kamera didengar di SEMUA layar selama kamera tersambung (audit 15 Des): plugin menahan jepretan saat tidak
  // ada pendengar lalu menumpahkan semuanya sekaligus, jadi tes rana 3× di Backstage dulu menjadi satu sesi tamu
  // penuh (terunggah, bahkan tercetak otomatis). Layar foto → sesi tamu; Backstage menampilkannya sendiri sebagai
  // foto tes (Crew); layar lain (pilih acara, meja cetak, sambung kamera) → dibuang.
  const route = useCallback(
    (photo: Blob) => {
      const n = screenRef.current.name;
      if (n === "live" || n === "attract" || n === "result" || n === "gallery") shoot(photo);
      else if (n !== "crew") console.warn("jepretan rana di luar layar foto dibuang", n);
    },
    [shoot],
  );
  useEffect(() => camera.onShutter(route), [camera, route]);
  /** Jepret dari tablet (akhir hitung mundur): satu fungsi stabil supaya timer hitung mundur tidak diulang. */
  const capture = useCallback(() => {
    setBusy((n) => n + 1);
    void camera
      .capture()
      .then(shoot, (e: unknown) => {
        console.error("jepret dari layar gagal", e);
        setCamErr(true);
      })
      .finally(() => setBusy((n) => Math.max(0, n - 1)));
  }, [camera, shoot]);
  /**
   * Crew melepas layar "Cekrek!" yang tertahan (uji Huawei + GH5 16 Des: layar menunggu foto tanpa batas). Antrean
   * diputus juga: foto yang tertahan di belakang jepretan macet tidak ikut menunggu selamanya.
   */
  const unstick = useCallback(() => {
    console.warn("layar jepret dilepas crew");
    queue.current = Promise.resolve();
    setBusy(0);
    setComposing(false);
    setCamErr(true);
  }, []);

  /** Selesai (tombol / waktu habis): sesi dilepas ke unggah & cetak, kembali ke kamera (Mode Event: layar awal). */
  /** Tanda "Cetakan diproses" sesudah Cetak & selesai (lembar, nomor ambil); hilang sendiri SENT_MS / diketuk. */
  const [sent, setSent] = useState<{ n: number; code: string } | null>(null);
  useEffect(() => {
    if (!sent) return;
    const id = setTimeout(() => setSent(null), SENT_MS);
    return () => clearTimeout(id);
  }, [sent]);
  const done = useCallback(
    (prints = 0) => {
      const s = screenRef.current;
      if (s.name !== "result") return;
      finish(s.session, s.shots, prints);
      if (prints > 0) setSent({ n: prints, code: s.session.pickupCode });
      setScreen(home(s));
    },
    [finish, home],
  );
  // Mode Event: live view terbuka tapi tidak ada yang berfoto 60 dtk → layar awal (live view kamera mati, hemat
  // baterai kamera & tablet, #397). Sentuhan apa pun (mis. crew menekan jepret) memulai hitungan lagi.
  const idleLive =
    screen.name === "live" &&
    eff(screen.event).mode === "event" &&
    !test &&
    !ask &&
    !screen.draft?.length &&
    !screen.retake &&
    busy === 0 &&
    !composing;
  useEffect(() => {
    if (!idleLive) return;
    const go = () =>
      setScreen((s) => (s.name === "live" && !s.draft?.length && !s.retake ? home(s) : s));
    let id = setTimeout(go, LIVE_IDLE_MS);
    const reset = () => {
      clearTimeout(id);
      id = setTimeout(go, LIVE_IDLE_MS);
    };
    window.addEventListener("pointerdown", reset);
    return () => {
      clearTimeout(id);
      window.removeEventListener("pointerdown", reset);
    };
  }, [idleLive, home]);
  const onReady = useCallback(
    (info: CameraInfo) => setScreen((s) => (s.name === "camera" ? home({ ...s, info }) : s)),
    [home],
  );

  const setSource = (src: CameraSource) => {
    setSourceState(src);
    void kv.set("cameraSource", src);
    // DSLR butuh langkah kabel/USB lagi; kamera tablet langsung jalan di layar yang sama.
    if (src === "dslr" && screen.name === "crew")
      setScreen({ name: "camera", device: screen.device, event: screen.event });
  };
  // Ganti depan/belakang dari Backstage: nama kamera di Backstage ikut diperbarui.
  useEffect(() => {
    if (source === "dslr") return;
    void camera
      .connect(() => {})
      .then((info) => setScreen((s) => ("info" in s ? { ...s, info } : s)))
      .catch(() => {});
  }, [camera, source]);

  /** Buka acara di tablet (setelan, timer, galeri terakhir), dipakai Pakai acara ini & Backstage dari Pilih acara. */
  async function openEvent(id: string) {
    await kv.set("activeEvent", id);
    const event = await loadMingleEvent(id);
    setOv(await loadOverrides(id));
    setRunState(await loadRun(id));
    setTest(false);
    setUnlocked(false);
    const done = (await listSessions(id)).filter((m) => !m.test);
    setCount(done.length);
    setRecent(
      await Promise.all(
        done.slice(0, 1).map(async (s) => ({ id: s.id, url: await src(galleryPaths(s).thumb) })),
      ),
    );
    return event;
  }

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
          onRename={(name) => {
            const device = { ...screen.device, name };
            void kv.set("device", JSON.stringify(device));
            setScreen({ name: "events", device });
          }}
          onRepair={() =>
            // Hanya kunci tablet yang dilupakan: sesi, foto, meja cetak, dan setelan acara tetap di tablet.
            void kv.remove("device").then(() => setScreen({ name: "pair" }))
          }
          onUse={async (e) => {
            const event = await openEvent(e.id);
            setScreen({ name: "camera", device: screen.device, event });
          }}
          onCrew={async (e) => {
            const event = await openEvent(e.id);
            setScreen({
              name: "crew",
              device: screen.device,
              event,
              info: { brand: "tablet", model: copy.events.noCamera, tested: false },
              fromEvents: true,
            });
          }}
        />
      )}
      {screen.name === "desk" && (
        <Desk
          device={screen.device.name}
          desk={desk}
          onDone={() => {
            printer.current?.kick();
            const f = screen.from;
            if (f) crewPage.current = "desk";
            setScreen(
              f
                ? { name: "crew", device: screen.device, ...f }
                : { name: "events", device: screen.device },
            );
          }}
        />
      )}
      {screen.name === "camera" && (
        <Camera
          camera={camera}
          source={source}
          onSource={setSource}
          device={screen.device.name}
          onReady={onReady}
          onBack={() => setScreen({ name: "events", device: screen.device })}
        />
      )}
      {screen.name === "live" && (
        <Live
          alert={alert}
          camera={camera}
          event={screen.event}
          recent={recent.map((x) => x.url)}
          composing={composing}
          busy={busy > 0}
          onUnstick={unstick}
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
          onShoot={capture}
          onCrew={() => setScreen({ ...screen, name: "crew" })}
          onBack={
            // Mode Event di luar tes: live view dibuka dari layar awal / pilih desain, jadi ada jalan kembali.
            ov.mode === "event" && !test
              ? () =>
                  setScreen({
                    name: "attract",
                    device: screen.device,
                    info: screen.info,
                    event: screen.event,
                    pick: screen.event.designs.length > 1,
                  })
              : undefined
          }
          onGallery={() => setScreen({ ...screen, name: "gallery" })}
          flow={{
            mirrorSec: eff(screen.event).mirrorSec,
            countdownSec: eff(screen.event).countdownSec,
            sound: eff(screen.event).countdownSound,
          }}
          filled={(screen.retake?.shots ?? screen.draft ?? []).map((s) => s.url)}
          look={eff(screen.event).look}
          onFlip={
            source === "dslr" ? undefined : () => setSource(source === "back" ? "front" : "back")
          }
          rotate={
            source === "dslr" && eff(screen.event).orientation === "portrait"
              ? eff(screen.event).camRotate
              : 0
          }
          quiet={ask || run.state === "paused"}
          test={test}
          onEndTest={() => {
            // Foto tes dibuang dari tablet, lalu crew memilih lagi: Mulai acara atau tes lagi.
            void listSessions(screen.event.id).then((list) =>
              Promise.all(list.filter((m) => m.test).map((m) => discardSession(m.id))),
            );
            setTest(false);
            setAsk(true);
          }}
        />
      )}
      {sent && (
        <button
          type="button"
          data-testid="print-sent"
          onClick={() => setSent(null)}
          className="absolute inset-0 z-40 flex animate-[fade_200ms_ease-out] flex-col items-center justify-center gap-5 bg-canvas px-12 text-center text-graphite"
        >
          <span className="grid size-[120px] place-items-center rounded-full bg-sage text-sage-deep">
            <Printer size={56} strokeWidth={2.2} />
          </span>
          <b className="text-[56px] leading-[1.05] font-semibold tracking-[-0.035em]">
            {copy.sent.title}
          </b>
          <span className="text-[26px] font-medium text-graphite-2 tabular-nums">
            {copy.sent.sub(sent.n, sent.code)}
          </span>
          <span className="absolute bottom-10 text-lg font-medium text-graphite-2">
            {copy.sent.next}
          </span>
        </button>
      )}
      {screen.name === "attract" && (
        <Attract
          event={screen.event}
          pick={!!screen.pick}
          alert={alert}
          onStart={() => {
            const d = screen.event.designs;
            if (d.length > 1) return setScreen({ ...screen, pick: true });
            setScreen({
              name: "live",
              device: screen.device,
              info: screen.info,
              event: d[0] ? { ...screen.event, layout: d[0].layout } : screen.event,
            });
          }}
          onPick={(id) => {
            const d = screen.event.designs.find((x) => x.id === id);
            if (!d) return;
            setScreen({
              name: "live",
              device: screen.device,
              info: screen.info,
              event: { ...screen.event, layout: d.layout },
            });
          }}
          onBack={() => setScreen({ ...screen, pick: false })}
          onHome={() => setScreen({ name: "events", device: screen.device })}
          onCrew={() =>
            setScreen({
              name: "crew",
              device: screen.device,
              event: screen.event,
              info: screen.info,
            })
          }
          onGallery={
            recent.length
              ? () =>
                  setScreen({
                    name: "gallery",
                    device: screen.device,
                    event: screen.event,
                    info: screen.info,
                  })
              : null
          }
        />
      )}
      {(screen.name === "live" || screen.name === "attract") && ask && (
        <StartDialog
          state={run.state}
          onStart={() => {
            setRun(
              screen.event.id,
              run.state === "idle"
                ? { ...run, state: "waiting" }
                : resume(run, new Date().toISOString()),
            );
            setAsk(false);
          }}
          onTest={() => {
            setTest(true);
            setAsk(false);
          }}
          onBackstage={() => {
            setAsk(false);
            setScreen({
              name: "crew",
              device: screen.device,
              event: screen.event,
              info: screen.info,
            });
          }}
        />
      )}
      {screen.name === "gallery" && (
        <Gallery
          event={screen.event}
          print={eff(screen.event).print}
          publicUrl={screen.event.publicUrl}
          maxPrints={eff(screen.event).mode === "event" ? eff(screen.event).maxPrints : 1}
          onBack={() => setScreen(home(screen))}
          onPrinted={() => printer.current?.kick()}
        />
      )}
      {screen.name === "crew" && (
        <Crew
          device={screen.device.name}
          deviceToken={screen.device.token}
          event={screen.event}
          info={screen.info}
          camera={camera}
          source={source}
          onSource={setSource}
          upload={upload}
          desk={desk}
          run={run}
          onRun={(r) => setRun(screen.event.id, r)}
          overrides={ov}
          settings={eff(screen.event)}
          onOverrides={(o) => {
            setOv(o);
            void saveOverrides(screen.event.id, o);
          }}
          unlocked={unlocked}
          onUnlock={() => setUnlocked(true)}
          onBack={() => {
            if (screen.fromEvents) return setScreen({ name: "events", device: screen.device });
            // Acara belum mulai / dijeda / selesai: tanya dulu Mulai acara atau Tes dulu (pola booth).
            if (run.state !== "waiting" && run.state !== "running") setAsk(true);
            setScreen(home(screen));
          }}
          onEvents={() => setScreen({ name: "events", device: screen.device })}
          onDesk={() =>
            setScreen({
              name: "desk",
              device: screen.device,
              from: {
                event: screen.event,
                info: screen.info,
                ...(screen.fromEvents && { fromEvents: true }),
              },
            })
          }
          page0={crewPage.current ?? undefined}
          onReprint={() => printer.current?.kick()}
          onRetryUpload={() => uploader.current?.kick()}
          onGallery={() => setScreen({ ...screen, name: "gallery" })}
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
          retakeMax={eff(screen.event).retakeMax}
          start={screen.index}
          reveal={screen.session.retakes === 0 && screen.index === 0}
          seconds={eff(screen.event).resultSec}
          print={
            eff(screen.event).print
              ? screen.session.print === "queued"
                ? "queued"
                : "ready"
              : "off"
          }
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
          onDone={() => done()}
          event={
            eff(screen.event).mode === "event"
              ? { max: eff(screen.event).maxPrints, onFinish: done }
              : undefined
          }
        />
      )}
      {bumper && <Bumper onDone={() => setBumper(false)} />}
    </Stage>
  );
}
