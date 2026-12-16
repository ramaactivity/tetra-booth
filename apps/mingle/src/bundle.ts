import { loadEvent } from "@tetra/booth-core";
import { files, kv } from "@tetra/platform-capacitor";
import {
  EventBundleSchema,
  type EventDesign,
  type LayoutSpec,
  type MingleSettings,
} from "@tetra/shared";
import {
  cpuCanvas,
  type ImageLike,
  type RenderContext,
  renderPiece,
  toSheet,
  withQr,
} from "@tetra/template-engine";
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

/** Acara aktif siap render: bundle + gambar/font termuat + layout Mingle. */
export type MingleEvent = {
  id: string;
  name: string;
  tagline?: string | undefined;
  date: string;
  layout: LayoutSpec;
  /**
   * Desain booth event (Mode Event, #397): sama dengan Tetra Booth desktop, tamu memilih bila acara punya 2–5 desain
   * (yang pertama = desain utama); acara satu desain = hanya desain utama. Mode Mingle tetap memakai `layout`.
   */
  designs: EventDesign[];
  /** Desain mode Mingle (keliling): `layout` dikembalikan ke sini saat crew mematikan Mode Event. */
  mingleLayout: LayoutSpec;
  /** Setelan acara dari admin (`events.settings.mingle`, MG4). */
  settings: MingleSettings;
  /** Jatah Ulang per foto di layar hasil (setelan acara `retakeMax`, #351). */
  retakeMax: number;
  /** Batas lembar sekali cetak di mode Event (setelan acara `maxPrints`, sama dengan booth desktop). */
  maxPrints: number;
  /** Galeri semua foto acara `/l/{slug}` bila galeri publik aktif (#199); null = belum aktif. */
  publicUrl: string | null;
  /** Jadwal & paket dari Tetra Ops (rekap: lebih/kurang dari paket). */
  schedule: { start?: string | undefined; end?: string | undefined; hours?: number | undefined };
  images: Record<string, ImageBitmap>;
  ctx: RenderContext;
};

/**
 * Muat acara dari bundle di tablet (offline). Desain cetak Mingle dari admin (MG4); kosong = desain Photo Stage
 * (4R landscape satu foto, DECISIONS #333), lalu layout utama. Satu sesi = satu jepretan per slot (#353).
 */
export async function loadMingleEvent(id: string): Promise<MingleEvent> {
  const raw = new TextDecoder().decode(await files.read(`${dir(id)}/config.json`));
  const bundle = EventBundleSchema.parse(JSON.parse(raw));
  const ev = await loadEvent(bundle, {
    asset: (_eventId, assetId) => files.read(`${dir(id)}/${bundle.assets[assetId] ?? ""}`),
  });
  const fonts = ev.render?.fonts ?? {};
  return {
    id,
    name: ev.name,
    tagline: ev.tagline,
    date: ev.date,
    layout: bundle.mingleLayout ?? bundle.stageLayout ?? bundle.layout,
    mingleLayout: bundle.mingleLayout ?? bundle.stageLayout ?? bundle.layout,
    designs: bundle.designs ?? [
      { id: "main", name: "Desain utama", info: "", layout: bundle.layout },
    ],
    settings: bundle.settings.mingle,
    retakeMax: bundle.settings.retakeMax,
    maxPrints: bundle.settings.maxPrints,
    schedule: {
      start: bundle.info?.scheduledStart,
      end: bundle.info?.scheduledEnd,
      hours: bundle.info?.packageHours,
    },
    publicUrl: ev.slug && ev.publicGallery ? `https://booth.tetraphoto.com/l/${ev.slug}` : null,
    images: ev.render?.images ?? {},
    ctx: { createCanvas: cpuCanvas, fontFamily: (fontId) => fonts[fontId] ?? "Geist Variable" },
  };
}

/**
 * Render hasil lewat template-engine (aturan #2: satu renderer). `piece` = desain tegak untuk layar & galeri,
 * `sheet` = lembar cetak 1200×1800 (desain landscape diputar 90° untuk printer), sama dengan booth (#78).
 */
export async function renderStrip(
  ev: MingleEvent,
  photos: ImageLike[],
  pickupCode?: string,
  /** Halaman tamu sesi untuk QR di cetakan; kosong = QR contoh (pratinjau desain). */
  qrUrl?: string,
): Promise<{ piece: Blob; sheet: Blob }> {
  // QR halaman tamu di tiap cetakan, sama dengan booth (#247): menimpa QR contoh di overlay atau di pojok kosong.
  // Dulu Mingle tidak memanggil ini, jadi cetakan tanpa QR (uji Rama 16 Des).
  const ovId = ev.layout.overlay?.assetId;
  const layout = withQr(ev.layout, ovId ? ev.images[ovId] : undefined, ev.ctx);
  const piece = renderPiece(
    layout,
    {
      // Foto ke-i mengisi slot ke-i; kurang foto (pratinjau) = foto terakhir diulang.
      photos: ev.layout.slots.map((_, i) => photos[Math.min(i, photos.length - 1)] as ImageLike),
      assets: ev.images,
      vars: { event_name: ev.name, date: ev.date, ...(pickupCode && { pickup_code: pickupCode }) },
      qrUrl,
    },
    ev.ctx,
  );
  const sheet = toSheet(layout, piece, ev.ctx);
  const jpeg = (c: unknown) =>
    (c as OffscreenCanvas).convertToBlob({ type: "image/jpeg", quality: 0.92 });
  const p = await jpeg(piece);
  return { piece: p, sheet: sheet === piece ? p : await jpeg(sheet) };
}

/** Pratinjau desain Mode Event (foto contoh bergaris), dibuat sekali per acara. */
const previews = new Map<string, Promise<Record<string, string>>>();
export function designPreviews(ev: MingleEvent) {
  // Bundle baru (desain diubah di admin) = kunci baru.
  const key = `${ev.id}:${ev.designs.map((d) => `${d.id}@${d.layout.id}.${d.layout.version}`).join(",")}`;
  let p = previews.get(key);
  if (!p) {
    p = (async () => {
      const out: Record<string, string> = {};
      for (const d of ev.designs) {
        const s = d.layout.slots[0];
        const sample = samplePhoto(s?.w ?? 1200, s?.h ?? 800);
        out[d.id] = URL.createObjectURL(
          (await renderStrip({ ...ev, layout: d.layout }, [sample])).piece,
        );
      }
      return out;
    })();
    p.catch(() => previews.delete(key));
    previews.set(key, p);
  }
  return p;
}

/** Pratinjau M02: hasil cetak dengan foto contoh bergaris. */
export async function previewUrl(id: string): Promise<string> {
  const ev = await loadMingleEvent(id);
  const s = ev.layout.slots[0];
  return URL.createObjectURL(
    (await renderStrip(ev, [samplePhoto(s?.w ?? 1200, s?.h ?? 800)])).piece,
  );
}

/**
 * Mode portrait (#353): foto dari kamera yang dipasang tegak. Kamera yang mencatat putaran (EXIF) sudah tegak saat
 * dibaca browser; foto yang masih mendatar diputar `deg` derajat searah jarum jam (sama dengan putaran live view).
 */
export async function uprightPortrait(photo: Blob, deg: 90 | 270): Promise<Blob> {
  const bmp = await createImageBitmap(photo);
  if (bmp.height >= bmp.width) {
    bmp.close();
    return photo;
  }
  const c = new OffscreenCanvas(bmp.height, bmp.width);
  const g = c.getContext("2d");
  if (!g) {
    bmp.close();
    return photo;
  }
  g.translate(c.width / 2, c.height / 2);
  g.rotate((deg * Math.PI) / 180);
  g.drawImage(bmp, -bmp.width / 2, -bmp.height / 2);
  bmp.close();
  return c.convertToBlob({ type: "image/jpeg", quality: 0.92 });
}
