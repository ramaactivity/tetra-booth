import { Capacitor, registerPlugin } from "@capacitor/core";
import type { LiveFrame } from "@tetra/booth-core";
import { kv } from "@tetra/platform-capacitor";
import { z } from "zod";
import { copy } from "./copy";

export type CameraBrand = "sony" | "canon" | "lumix" | "nikon" | "fuji";
export type CameraInfo = {
  brand: CameraBrand | "tablet";
  model: string;
  /** Sudah lolos matriks uji 05-KAMERA. */
  tested: boolean;
};
/** Tahap sambung kamera untuk M03: kabel → mode USB/PTP → izin USB Android → siap. */
export type CameraStage = "cable" | "mode" | "permission";

/**
 * Kamera Tetra Mingle (03-ARSITEKTUR §3.1). Beda dengan BoothCamera: foto utama datang dari **tombol kamera**
 * (`onShutter`), bukan dari aplikasi. Implementasi native (libgphoto2, MG3 bagian 2) dan simulasi memenuhi ini.
 */
export interface MingleCamera {
  /** Tunggu sampai kamera siap; `onStage` dipanggil tiap tahap berganti (layar M03). */
  connect(onStage: (s: CameraStage, brand?: CameraBrand) => void): Promise<CameraInfo>;
  startLiveView(onFrame: (f: LiveFrame) => void): Promise<void>;
  stopLiveView(): Promise<void>;
  /** Foto penuh dari tombol rana kamera; kembalikan fungsi pelepas. */
  onShutter(cb: (jpeg: Blob) => void): () => void;
  /** Jepret dari layar (cadangan bila kamera mendukung). */
  capture(): Promise<Blob>;
  /** Kamera terlepas (kabel dicabut); kembalikan fungsi pelepas. */
  onLost(cb: () => void): () => void;
  /** Pratinjau dicerminkan seperti selfie (kamera depan tablet); foto yang disimpan tidak dicerminkan. */
  mirror?: boolean;
  /** Lepas kamera saat sumber foto diganti. */
  close?(): void;
  /**
   * Status sambungan untuk Backstage: dipanggil sekarang dan tiap berubah (info = tersambung, null = belum/putus).
   * Ikut mulai mencari kamera, jadi Backstage yang dibuka dari Pilih acara juga menyambung.
   */
  watch?(cb: (info: CameraInfo | null, busy?: boolean) => void): () => void;
  /** Coba sambungkan ulang sekarang (tombol crew); tablet juga mencoba sendiri tiap detik. */
  reconnect?(): void;
  /** Setelan eksposur DSLR untuk Backstage (kamera tablet: tidak ada). */
  props?(): Promise<CamProp[]>;
  setProp?(name: string, value: string): Promise<void>;
}

/**
 * Nilai kamera dalam bentuk yang dibaca crew; nilai asli tetap yang dikirim ke kamera. Lumix lewat libgphoto2 memberi
 * ISO mentah: bit 28 = ISO diperluas (L.100 = 268435556, uji GH5 16 Des), -1 = Auto, -2 = Intelligent (sama dengan
 * label desktop di LumixProps.cs).
 */
export function camValue(name: string, v: string) {
  if (v === "") return copy.backstage.cam.sameAsLive;
  if (!name.startsWith("iso")) return v;
  if (v === "-1") return "Auto";
  if (v === "-2") return "Intelligent";
  const n = Number(v);
  return n >= 0x10000000 && n < 0x20000000 ? `L.${n - 0x10000000}` : v;
}

/** Setelan kamera (nama widget gphoto2: iso, shutterspeed, aperture/f-number, whitebalance, exposurecompensation). */
export type CamProp = { name: string; value: string; options: string[] };

/**
 * ISO/shutter "saat jepret" seperti desktop (#113, W-034): setelan virtual yang dipasang kamera hanya selama jepret
 * dari layar, lalu dikembalikan ke nilai live view. "" = sama dengan live view. Disimpan per tablet.
 */
const VIRTUAL = { iso_capture: "iso", shutter_capture: "shutterspeed" } as const;
type Shot = { iso?: string | undefined; shutterspeed?: string | undefined };
const Shot = z
  .object({ iso: z.string().optional(), shutterspeed: z.string().optional() })
  .catch((): Shot => ({}));
const SHOT_KEY = "camShot";

function withShot(raw: {
  props(): Promise<CamProp[]>;
  setProp(name: string, value: string): Promise<void>;
}) {
  let shot: Promise<Shot> | null = null;
  const load = () =>
    (shot ??= kv
      .get(SHOT_KEY)
      .then((v) => Shot.parse(JSON.parse(v ?? "{}")))
      .catch((): Shot => ({})));
  const save = async (s: Shot) => {
    shot = Promise.resolve(s);
    await kv.set(SHOT_KEY, JSON.stringify(s));
  };
  return {
    /** Untuk jepret dari tablet: "" (sama dengan live view) tidak dikirim. */
    shot: async (): Promise<Shot> => {
      const s = await load();
      return { iso: s.iso || undefined, shutterspeed: s.shutterspeed || undefined };
    },
    async props() {
      const [ps, s] = await Promise.all([raw.props(), load()]);
      // Belum pernah diatur → mulai dari nilai kamera saat ini, bukan "sama live view": setelan jepret hampir selalu
      // dibedakan dari live view (Rama 17 Des). Disimpan sekali supaya tidak ikut berubah saat live view digeser.
      const seeded = { ...s };
      for (const real of Object.values(VIRTUAL)) {
        const p = ps.find((x) => x.name === real);
        if (p && seeded[real] === undefined) seeded[real] = p.value;
      }
      if (seeded.iso !== s.iso || seeded.shutterspeed !== s.shutterspeed) await save(seeded);
      const extra = Object.entries(VIRTUAL).flatMap(([name, real]) => {
        const p = ps.find((x) => x.name === real);
        return p ? [{ name, value: seeded[real] ?? "", options: ["", ...p.options] }] : [];
      });
      return [...ps, ...extra];
    },
    async setProp(name: string, value: string) {
      const real = VIRTUAL[name as keyof typeof VIRTUAL];
      if (!real) return raw.setProp(name, value);
      await save({ ...(await load()), [real]: value });
    },
  };
}

/** Sumber foto per tablet (#363): kamera DSLR lewat USB, atau kamera bawaan tablet belakang / depan. */
export type CameraSource = "dslr" | "back" | "front";

/**
 * Kamera simulasi untuk browser, emulator, dan uji otomatis tanpa hardware. Rana fisik ditiru dengan tombol
 * Spasi atau `window.__mingleShutter()` (uji).
 */
export function createSimulatedCamera(opts: { stageMs?: number } = {}): MingleCamera {
  const live = new OffscreenCanvas(1280, 853);
  const shutters = new Set<(b: Blob) => void>();
  let raf = 0;

  const paint = (c: OffscreenCanvas, t: number, label: string) => {
    const g = c.getContext("2d");
    if (!g) return;
    const { width: w, height: h } = c;
    g.fillStyle = `hsl(${(t / 60) % 360} 30% 52%)`;
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#f8f7f4";
    for (let i = 0; i < 4; i++) {
      g.beginPath();
      g.arc(
        w * (0.2 + i * 0.2) + Math.sin(t / 900 + i) * w * 0.03,
        h * 0.48,
        h * 0.11,
        0,
        Math.PI * 2,
      );
      g.fill();
    }
    g.fillStyle = "rgba(29,29,27,.55)";
    g.font = `700 ${Math.round(h * 0.05)}px sans-serif`;
    g.fillText(label, w * 0.04, h * 0.92);
  };
  const shoot = async () => {
    const c = new OffscreenCanvas(3000, 2000);
    paint(c, performance.now(), `KAMERA SIMULASI ${new Date().toLocaleTimeString("id-ID")}`);
    return c.convertToBlob({ type: "image/jpeg", quality: 0.9 });
  };
  const fire = async () => {
    const b = await shoot();
    for (const cb of shutters) cb(b);
  };
  const onKey = (e: KeyboardEvent) => e.code === "Space" && void fire();
  const sim: CamProp[] = [
    { name: "iso", value: "400", options: ["Auto", "100", "200", "400", "800", "1600", "3200"] },
    { name: "shutterspeed", value: "1/60", options: ["1/30", "1/50", "1/60", "1/125", "1/250"] },
    { name: "aperture", value: "5.6", options: ["2.8", "4", "5.6", "8", "11"] },
    { name: "whitebalance", value: "Auto", options: ["Auto", "Daylight", "Cloudy", "Tungsten"] },
  ];
  const settings = withShot({
    props: async () => sim.map((p) => ({ ...p })),
    setProp: async (name, value) => {
      const p = sim.find((x) => x.name === name);
      if (p) p.value = value;
    },
  });

  return {
    async connect(onStage) {
      const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
      for (const s of ["cable", "permission", "mode"] as const) {
        onStage(s);
        await wait(opts.stageMs ?? 700);
      }
      return { brand: "sony", model: "Kamera simulasi", tested: false };
    },
    async startLiveView(onFrame) {
      cancelAnimationFrame(raf);
      window.addEventListener("keydown", onKey);
      const loop = (t: number) => {
        paint(live, t, "LIVE VIEW SIMULASI");
        onFrame({ source: live, width: live.width, height: live.height });
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
    },
    async stopLiveView() {
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKey);
    },
    onShutter(cb) {
      shutters.add(cb);
      // Dipasang saat berlangganan (bukan saat dibuat): StrictMode dev membuat instance kamera dua kali.
      (window as unknown as { __mingleShutter?: () => Promise<void> }).__mingleShutter = fire;
      return () => shutters.delete(cb);
    },
    capture: shoot,
    onLost: () => () => {},
    props: settings.props,
    setProp: settings.setProp,
    watch(cb) {
      cb({ brand: "sony", model: "Kamera simulasi", tested: false });
      return () => {};
    },
  };
}

type PtpState = {
  state: CameraStage | "ready" | "lost";
  model?: string;
  caps?: number;
  error?: string;
  /** USB vendor id kamera yang tercolok. */
  vendor?: number;
};
type Handle = { remove: () => Promise<void> };
/** Plugin native apps/mingle/android/.../PtpCameraPlugin.java (libgphoto2). */
const Ptp = registerPlugin<{
  start(): Promise<void>;
  status(): Promise<PtpState>;
  live(o: { on: boolean }): Promise<void>;
  capture(o: Shot): Promise<{ path: string }>;
  props(): Promise<{ props: CamProp[] }>;
  setProp(o: { name: string; value: string }): Promise<void>;
  addListener(e: "state", cb: (s: PtpState) => void): Promise<Handle>;
  addListener(e: "shutter", cb: (s: { path: string }) => void): Promise<Handle>;
}>("PtpCamera");

/** Model yang sudah lolos matriks 05-KAMERA di Pad 6 (laporan di docs/reports/mingle/). */
const TESTED = new Set(["Canon EOS 60D"]);
const VENDORS: Record<number, CameraBrand> = {
  1193: "canon",
  1356: "sony",
  1242: "lumix",
  1200: "nikon",
  1227: "fuji",
};
const BRANDS: [RegExp, CameraBrand][] = [
  [/^canon/i, "canon"],
  [/^sony/i, "sony"],
  [/^panasonic/i, "lumix"],
  [/^nikon/i, "nikon"],
  [/^fuji/i, "fuji"],
];

const infoOf = (model: string): CameraInfo => ({
  brand: BRANDS.find(([re]) => re.test(model))?.[1] ?? "canon",
  model,
  tested: TESTED.has(model),
});

/** Foto dari plugin (file di folder app) → Blob lewat server lokal Capacitor, tanpa base64. */
const readPhoto = async (path: string) => (await fetch(Capacitor.convertFileSrc(path))).blob();

/** Kamera USB asli (MG3 bagian 2). Live view = JPEG per frame dari /_ptp/live (MainActivity), bukan base64. */
export function createNativeCamera(): MingleCamera {
  let liveOn = false;
  const settings = withShot({
    props: async () => (await Ptp.props()).props,
    setProp: (name, value) => Ptp.setProp({ name, value }),
  });
  return {
    connect(onStage) {
      return new Promise((resolve) => {
        const h = Ptp.addListener("state", (s) => {
          if (s.state === "ready" && s.model) {
            void h.then((x) => x.remove());
            resolve(infoOf(s.model));
          } else if (s.state === "cable" || s.state === "mode" || s.state === "permission") {
            onStage(s.state, s.vendor === undefined ? undefined : VENDORS[s.vendor]);
          }
        });
        void Ptp.start();
      });
    },
    async startLiveView(onFrame) {
      liveOn = true;
      await Ptp.live({ on: true });
      void (async () => {
        let seq = 0;
        while (liveOn) {
          try {
            const r = await fetch(`/_ptp/live?after=${seq}`, { cache: "no-store" });
            if (r.status !== 200) continue; // 204: belum ada frame baru dalam 1 s
            seq = Number(r.headers.get("x-seq")) || seq + 1;
            const bmp = await createImageBitmap(await r.blob());
            if (liveOn) onFrame({ source: bmp, width: bmp.width, height: bmp.height });
            bmp.close();
          } catch (e) {
            console.warn("frame live view gagal", e);
            await new Promise((ok) => setTimeout(ok, 200));
          }
        }
      })();
    },
    async stopLiveView() {
      liveOn = false;
      await Ptp.live({ on: false });
    },
    onShutter(cb) {
      const h = Ptp.addListener("shutter", ({ path }) => {
        readPhoto(path).then(cb, (e: unknown) =>
          console.error("foto kamera tidak terbaca", path, e),
        );
      });
      return () => void h.then((x) => x.remove());
    },
    watch(cb) {
      // -53 = USB dipegang app lain: File Manager Huawei terbuka sendiri saat kamera dinyalakan (uji GH5 16 Des).
      const on = (s: PtpState) =>
        cb(
          s.state === "ready" && s.model ? infoOf(s.model) : null,
          s.state === "mode" && /\(-53\)/.test(s.error ?? ""),
        );
      const h = Ptp.addListener("state", on);
      void Ptp.status()
        .then(on)
        .then(() => Ptp.start());
      return () => void h.then((x) => x.remove());
    },
    reconnect: () => void Ptp.start(),
    capture: async () => readPhoto((await Ptp.capture(await settings.shot())).path),
    props: settings.props,
    setProp: settings.setProp,
    onLost(cb) {
      const h = Ptp.addListener("state", (s) => s.state === "lost" && cb());
      return () => void h.then((x) => x.remove());
    },
  };
}

/** Tablet/HP Android → kamera USB asli; browser & emulator uji (VITE_CAMERA=sim) → simulasi. */
export const createCamera = (): MingleCamera =>
  Capacitor.getPlatform() === "android" && import.meta.env.VITE_CAMERA !== "sim"
    ? createNativeCamera()
    : createSimulatedCamera();

/**
 * Kamera bawaan tablet (#363, mockup M20) lewat getUserMedia, pola `booth-core/camera/webcam.ts`: foto = frame video
 * (takePhoto Chromium lambat, W-010). Tidak ada tombol rana fisik: tamu memotret dari tombol layar. Di layar tegak
 * Android sudah memberi gambar tegak, jadi tidak perlu diputar seperti DSLR.
 */
export function createTabletCamera(face: "back" | "front"): MingleCamera {
  let stream: MediaStream | null = null;
  let video: HTMLVideoElement | null = null;
  let opening: Promise<void> | null = null;
  let raf = 0;
  const lost = new Set<() => void>();
  const open = () =>
    (opening ??= (async () => {
      const s = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: face === "front" ? "user" : "environment" },
          width: { ideal: 2560 },
          height: { ideal: 1920 },
        },
      });
      const v = document.createElement("video");
      v.muted = true;
      v.playsInline = true;
      v.srcObject = s;
      await v.play();
      s.getVideoTracks()[0]?.addEventListener("ended", () => {
        for (const cb of lost) cb();
      });
      stream = s;
      video = v;
    })().catch((e: unknown) => {
      opening = null;
      throw e;
    }));
  const model = face === "front" ? "Kamera depan tablet" : "Kamera belakang tablet";
  return {
    mirror: face === "front",
    async connect() {
      await open();
      return { brand: "tablet", model, tested: true };
    },
    async startLiveView(onFrame) {
      await open();
      cancelAnimationFrame(raf);
      const loop = () => {
        const v = video;
        if (v?.videoWidth) onFrame({ source: v, width: v.videoWidth, height: v.videoHeight });
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
    },
    async stopLiveView() {
      cancelAnimationFrame(raf);
    },
    onShutter: () => () => {},
    async capture() {
      await open();
      const v = video;
      if (!v?.videoWidth) throw new Error("kamera tablet belum siap");
      const c = new OffscreenCanvas(v.videoWidth, v.videoHeight);
      c.getContext("2d")?.drawImage(v, 0, 0);
      return c.convertToBlob({ type: "image/jpeg", quality: 0.92 });
    },
    onLost(cb) {
      lost.add(cb);
      return () => lost.delete(cb);
    },
    close() {
      cancelAnimationFrame(raf);
      for (const tr of stream?.getTracks() ?? []) tr.stop();
      stream = null;
      video = null;
      opening = null;
    },
  };
}

export const createCameraFor = (source: CameraSource): MingleCamera =>
  source === "dslr" ? createCamera() : createTabletCamera(source);
