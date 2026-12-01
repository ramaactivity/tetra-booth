import type { LayoutSpec } from "@tetra/shared";
import { describe, expect, it } from "vitest";
import type { CanvasLike, Ctx2D, RenderContext } from "../src";
import { render } from "../src";

/** Ctx palsu yang mencatat panggilan, untuk menguji matematika cover & urutan gambar tanpa rasterizer. */
const recorder = () => {
  const calls: string[] = [];
  const ctx: Ctx2D = {
    fillStyle: "",
    font: "",
    textAlign: "left",
    textBaseline: "top",
    save: () => calls.push("save"),
    restore: () => calls.push("restore"),
    translate: (x, y) => calls.push(`translate ${x} ${y}`),
    scale: (x, y) => calls.push(`scale ${x} ${y}`),
    rotate: (r) => calls.push(`rotate ${r.toFixed(4)}`),
    beginPath: () => {},
    rect: (x, y, w, h) => calls.push(`clip ${x} ${y} ${w} ${h}`),
    clip: () => {},
    fillRect: (x, y, w, h) => calls.push(`fillRect ${x} ${y} ${w} ${h}`),
    fillText: (t, x, y) => calls.push(`text "${t}" ${x} ${y}`),
    // 30 px per huruf: "X" muat di kotak 1200, teks panjang dipadatkan (lihat uji di bawah).
    measureText: (t) => ({ width: t.length * 30 }),
    drawImage: (img: { width: number }, dx, dy, dw, dh) =>
      calls.push(`draw ${img.width}w ${[dx, dy, dw, dh].map((n) => n.toFixed(2)).join(" ")}`),
    getImageData: () => ({ data: new Uint8ClampedArray() }),
  };
  const canvas = (w: number, h: number): CanvasLike => ({
    width: w,
    height: h,
    getContext: () => ctx,
  });
  const rc: RenderContext = { createCanvas: canvas, fontFamily: () => "F" };
  return { calls, rc };
};

const spec: LayoutSpec = {
  id: "t",
  version: 1,
  paper: "4R",
  canvas: { width: 1200, height: 1800, dpi: 300 },
  background: { color: "#ffffff" },
  slots: [
    { id: "wide", x: 100, y: 100, w: 1000, h: 500, fit: "cover", z: "below_overlay" },
    { id: "rot", x: 0, y: 0, w: 200, h: 200, fit: "cover", z: "above_overlay", rotation: 90 },
  ],
  overlay: { assetId: "ov" },
  texts: [
    {
      x: 0,
      y: 1700,
      w: 1200,
      fontAssetId: "f",
      size: 40,
      color: "#000000",
      align: "center",
      value: "{event_name}",
    },
  ],
};

describe("cover & urutan gambar", () => {
  it("foto 3:2 di slot 2:1 di-scale ke lebar lalu di-crop tengah; rotasi & urutan sesuai TSD §6", () => {
    const { calls, rc } = recorder();
    render(
      spec,
      {
        photos: [
          { width: 900, height: 600 },
          { width: 100, height: 400 },
        ],
        assets: { ov: { width: 1200, height: 1800 } },
        vars: { event_name: "X" },
      },
      rc,
    );
    // scale = max(1000/900, 500/600) = 1.111 → 1000×666.67, digambar terpusat di slot
    expect(calls).toContain("translate 600 350");
    expect(calls).toContain("clip -500 -250 1000 500");
    expect(calls.find((c) => c.startsWith("draw 900w"))).toBe(
      "draw 900w -500.00 -333.33 1000.00 666.67",
    );
    // slot kedua: rotasi 90°, foto 1:4 di slot 1:1 → scale 2 → 200×800
    expect(calls).toContain(`rotate ${(Math.PI / 2).toFixed(4)}`);
    expect(calls.find((c) => c.startsWith("draw 100w"))).toBe(
      "draw 100w -100.00 -400.00 200.00 800.00",
    );
    // urutan: background → slot bawah → overlay → slot atas → teks
    const idx = (p: string) => calls.findIndex((c) => c.startsWith(p));
    expect(idx("fillRect 0 0 1200 1800")).toBeLessThan(idx("draw 900w"));
    expect(idx("draw 900w")).toBeLessThan(idx("draw 1200w"));
    expect(idx("draw 1200w")).toBeLessThan(idx("draw 100w"));
    expect(idx("draw 100w")).toBeLessThan(idx('text "X" 600 1700'));
  });

  it("urutan layer editor: teks di bawah overlay & `order` mendahului urutan array", () => {
    const { calls, rc } = recorder();
    const ordered: LayoutSpec = {
      ...spec,
      slots: spec.slots.map((s, i) =>
        i === 0 ? { ...s, order: 2 } : { ...s, z: "below_overlay" as const, order: 1 },
      ),
      texts: spec.texts.map((t) => ({ ...t, z: "below_overlay" as const, order: 0 })),
    };
    render(
      ordered,
      {
        photos: [
          { width: 900, height: 600 },
          { width: 100, height: 400 },
        ],
        assets: { ov: { width: 1200, height: 1800 } },
        vars: { event_name: "X" },
      },
      rc,
    );
    const idx = (p: string) => calls.findIndex((c) => c.startsWith(p));
    expect(idx('text "X"')).toBeLessThan(idx("draw 100w"));
    expect(idx("draw 100w")).toBeLessThan(idx("draw 900w"));
    expect(idx("draw 900w")).toBeLessThan(idx("draw 1200w"));
  });

  it("teks lebih lebar dari kotaknya dipadatkan mendatar di titik jangkar, tanpa maxWidth (WebView Android)", () => {
    const { calls, rc } = recorder();
    const long = "N".repeat(60); // 1800 px di kotak 1200 → skala 2/3
    render(
      spec,
      { photos: [], assets: { ov: { width: 1200, height: 1800 } }, vars: { event_name: long } },
      rc,
    );
    const i = calls.indexOf(`text "${long}" 0 0`);
    expect(i).toBeGreaterThan(1);
    expect(calls.slice(i - 2, i)).toEqual(["translate 600 1700", `scale ${1200 / 1800} 1`]);
    expect(calls[i + 1]).toBe("restore");
  });

  it("overlay digambar di posisi & ukurannya; tanpa posisi = penuh kanvas", () => {
    const run = (overlay: LayoutSpec["overlay"]) => {
      const { calls, rc } = recorder();
      render(
        { ...spec, overlay },
        {
          photos: [
            { width: 900, height: 600 },
            { width: 100, height: 400 },
          ],
          assets: { ov: { width: 500, height: 500 } },
          vars: {},
        },
        rc,
      );
      return calls.find((c) => c.startsWith("draw 500w"));
    };
    expect(run({ assetId: "ov" })).toBe("draw 500w 0.00 0.00 1200.00 1800.00");
    expect(run({ assetId: "ov", x: 10, y: 20, w: 300, h: 400 })).toBe(
      "draw 500w 10.00 20.00 300.00 400.00",
    );
  });
});

describe("QR link sesi (spec.qr)", () => {
  it("digambar paling akhir: kotak putih seukuran size lalu modul di dalam tepi 2 modul", () => {
    const { calls, rc } = recorder();
    const photo = { width: 1000, height: 500 };
    render(
      { ...spec, overlay: undefined, qr: { x: 900, y: 1500, size: 250 } },
      {
        photos: [photo, photo],
        assets: {},
        vars: {},
        qrUrl: "https://booth.tetraphoto.com/s/AbCdEfGhIj",
      },
      rc,
    );
    const box = calls.indexOf("fillRect 900 1500 250 250");
    expect(box).toBeGreaterThan(calls.lastIndexOf('text "" 600 1700'));
    const modules = calls.slice(box + 1).filter((c) => c.startsWith("fillRect"));
    expect(modules.length).toBeGreaterThan(100);
    // Semua modul di dalam kotak QR, tidak menyentuh tepi putih (2 modul).
    for (const m of modules) {
      const [x, y] = m.split(" ").slice(1, 3).map(Number) as [number, number];
      expect(x).toBeGreaterThan(900 + 10);
      expect(y).toBeGreaterThan(1500 + 10);
      expect(x).toBeLessThan(900 + 250);
    }
  });
});

describe("renderPiece scale (versi web tajam)", () => {
  it("kanvas × scale, koordinat desain tetap (ctx.scale di awal)", async () => {
    const { calls, rc } = recorder();
    const { renderPiece } = await import("../src");
    const photo = { width: 1000, height: 500 };
    const out = renderPiece(spec, { photos: [photo, photo], assets: {}, vars: {} }, rc, 2);
    expect([out.width, out.height]).toEqual([2400, 3600]);
    expect(calls[0]).toBe("scale 2 2");
    expect(calls).toContain("fillRect 0 0 1200 1800");
  });
});
