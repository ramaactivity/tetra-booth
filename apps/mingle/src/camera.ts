import { Capacitor, registerPlugin } from "@capacitor/core";
import type { LiveFrame } from "@tetra/booth-core";

export type CameraBrand = "sony" | "canon" | "lumix" | "nikon" | "fuji";
export type CameraInfo = {
  brand: CameraBrand;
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
}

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

  return {
    async connect(onStage) {
      const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
      for (const s of ["cable", "mode", "permission"] as const) {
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
  live(o: { on: boolean }): Promise<void>;
  capture(): Promise<{ path: string }>;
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

/** Foto dari plugin (file di folder app) → Blob lewat server lokal Capacitor, tanpa base64. */
const readPhoto = async (path: string) => (await fetch(Capacitor.convertFileSrc(path))).blob();

/** Kamera USB asli (MG3 bagian 2). Live view = JPEG per frame dari /_ptp/live (MainActivity), bukan base64. */
export function createNativeCamera(): MingleCamera {
  let liveOn = false;
  return {
    connect(onStage) {
      return new Promise((resolve) => {
        const h = Ptp.addListener("state", (s) => {
          if (s.state === "ready" && s.model) {
            void h.then((x) => x.remove());
            const brand = BRANDS.find(([re]) => re.test(s.model ?? ""))?.[1] ?? "canon";
            resolve({ brand, model: s.model, tested: TESTED.has(s.model) });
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
    capture: async () => readPhoto((await Ptp.capture()).path),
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
