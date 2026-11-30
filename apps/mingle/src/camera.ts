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
  connect(onStage: (s: CameraStage) => void): Promise<CameraInfo>;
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
