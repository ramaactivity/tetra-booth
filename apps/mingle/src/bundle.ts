import { loadEvent } from "@tetra/booth-core";
import { files, kv } from "@tetra/platform-capacitor";
import { EventBundleSchema } from "@tetra/shared";
import { cpuCanvas, type RenderContext, render } from "@tetra/template-engine";
import { ApiError, api } from "./api";

const dir = (id: string) => `events/${id}/bundle`;
const SAFE_FILE = /^[\w.-]{1,120}$/;

const sha256 = async (bytes: Uint8Array<ArrayBuffer>) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

/** Versi bundle yang sudah lengkap tersimpan di tablet (null = belum pernah). */
export const savedVersion = async (id: string) => Number((await kv.get(`bundle:${id}`)) ?? NaN);

/**
 * Unduh bundle acara (config + frame/font) ke tablet supaya acara jalan tanpa internet. Tiap file dicek sha256;
 * versi baru dicatat terakhir, jadi unduhan yang terputus dianggap belum ada dan diulang utuh.
 */
export async function downloadBundle(token: string, id: string, onProgress: (p: number) => void) {
  const m = await api.bundle(token, id);
  let done = 0;
  for (const f of m.files) {
    if (!SAFE_FILE.test(f.file)) throw new ApiError("bad_file");
    let res: Response;
    try {
      res = await fetch(f.url);
    } catch {
      throw new ApiError("offline");
    }
    if (!res.ok) throw new ApiError("download_failed");
    const bytes = new Uint8Array(await res.arrayBuffer());
    if ((await sha256(bytes)) !== f.sha256) throw new ApiError("checksum");
    await files.write(`${dir(id)}/${f.file}`, bytes);
    onProgress(++done / m.files.length);
  }
  await files.write(`${dir(id)}/config.json`, new TextEncoder().encode(JSON.stringify(m.config)));
  await kv.set(`bundle:${id}`, String(m.bundleVersion));
}

/** Foto contoh bergaris (pola placeholder desain v2) untuk pratinjau cetak sebelum ada jepretan. */
function samplePhoto(w: number, h: number) {
  const c = cpuCanvas(w, h);
  const g = c.getContext("2d");
  if (g) {
    g.fillStyle = "#efede8";
    g.fillRect(0, 0, w, h);
    g.strokeStyle = "#e6e3dd";
    g.lineWidth = Math.max(8, w / 40);
    for (let x = -h; x < w; x += g.lineWidth * 2) {
      g.beginPath();
      g.moveTo(x, h);
      g.lineTo(x + h, 0);
      g.stroke();
    }
  }
  return c;
}

/**
 * Pratinjau hasil cetak Mingle lewat template-engine (aturan #2: satu renderer). Sampai frame khusus Mingle ada
 * (MG4, DECISIONS #333), dipakai desain Photo Stage (4R landscape satu foto) bila ada, selain itu layout utama.
 */
export async function previewUrl(id: string): Promise<string> {
  const raw = new TextDecoder().decode(await files.read(`${dir(id)}/config.json`));
  const bundle = EventBundleSchema.parse(JSON.parse(raw));
  const ev = await loadEvent(bundle, {
    asset: (_eventId, assetId) => files.read(`${dir(id)}/${bundle.assets[assetId] ?? ""}`),
  });
  const fonts = ev.render?.fonts ?? {};
  const ctx: RenderContext = {
    createCanvas: cpuCanvas,
    fontFamily: (fontId) => fonts[fontId] ?? "Geist Variable",
  };
  const layout = bundle.stageLayout ?? bundle.layout;
  const canvas = render(
    layout,
    {
      photos: layout.slots.map((s) => samplePhoto(s.w, s.h)),
      assets: ev.render?.images ?? {},
      vars: { event_name: ev.name, date: ev.date },
    },
    ctx,
  ) as OffscreenCanvas;
  return URL.createObjectURL(await canvas.convertToBlob({ type: "image/jpeg", quality: 0.9 }));
}
