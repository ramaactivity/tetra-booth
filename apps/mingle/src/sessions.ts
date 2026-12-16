import { files, kv } from "@tetra/platform-capacitor";
import { AssetKindSchema, newSessionId, type Paper, PaperSchema } from "@tetra/shared";
import { z } from "zod";

/**
 * Sesi Mingle lokal (satu jepretan per slot frame = satu sesi, #353). Disimpan sebagai folder `sessions/{id}/` berisi
 * original.jpg (+ original-1.jpg … untuk foto berikutnya) + piece.jpg + strip.jpg, lalu `session.json` ditulis **terakhir**: sesi dianggap ada
 * hanya kalau manifest ada, jadi aplikasi tertutup di tengah jalan tidak meninggalkan sesi setengah jadi
 * (pengganti transaksi SQLite, DECISIONS #334). Tidak ada langkah yang menunggu jaringan.
 */
export const SessionManifest = z.object({
  id: z.string(),
  eventId: z.string(),
  pickupCode: z.string(),
  createdAt: z.string(),
  /** Fotografer menekan Cetak (atau cetak otomatis acara); dikirim ke meja cetak oleh `desk.ts` (MG5). */
  print: z.enum(["no", "queued"]).default("no"),
  /** Lembar cetakan pertama (mode Event: dipilih crew − n +, sama dengan booth desktop); Cetak lagi di reprintCopies. */
  copies: z.number().int().min(1).max(10).default(1),
  /** Cetak lagi dari mode crew (M07): tiap kali = job baru `{id}-r{n}` (laptop printer menolak id yang sama). */
  reprints: z.number().int().min(0).default(0),
  /** Lembar per Cetak lagi (urut job `-r1`, `-r2`…); kosong / kurang = 1 lembar (sesi sebelum 16 Des). */
  reprintCopies: z.array(z.number().int().min(1).max(10)).default([]),
  /** Kertas cetak dari layout acara (dikirim ke laptop printer). */
  paper: PaperSchema.default("4R"),
  /** Jumlah foto sesi (= slot layout, #353). */
  shots: z.number().int().min(1).default(1),
  /** Jumlah Ulang foto yang dipakai tamu (statistik cloud). */
  retakes: z.number().int().min(0).default(0),
  /**
   * Tamu masih di layar hasil dan boleh Ulang foto: unggah & cetak menunggu sampai Selesai. Aplikasi tertutup di
   * tengah jalan tidak menahan sesi selamanya (lihat `held`).
   */
  open: z.boolean().default(false),
  /** Sesi mode tes (Backstage → Tes dulu, #357): tidak diunggah, tidak masuk galeri & rekap, dihapus saat Selesai tes. */
  test: z.boolean().default(false),
  /** Aset unggahan (hasil buildOutputs booth-core), dibuat sekali di belakang layar. */
  assets: z
    .array(
      z.object({ kind: AssetKindSchema, idx: z.number(), path: z.string(), bytes: z.number() }),
    )
    .optional(),
  /** Semua aset sudah tercatat di cloud (upload_status complete). */
  uploaded: z.boolean().default(false),
});
export type SessionManifest = z.infer<typeof SessionManifest>;

const dir = (id: string) => `sessions/${id}`;

/** Nomor ambil cetakan: awalan kode pendek tablet tanpa nol (M01 → M1) + urutan per acara, mis. M1-127. */
export async function nextPickupCode(eventId: string, shortCode: string) {
  const key = `pickup:${eventId}`;
  const n = Number((await kv.get(key)) ?? 0) + 1;
  await kv.set(key, String(n));
  return `${shortCode.replace(/^([A-Z])0*(\d)/, "$1$2")}-${n}`;
}

/** Manifest sesi baru (ID dibuat di tablet, jadi QR bisa tampil sebelum file selesai tersimpan). */
export const newManifest = (
  eventId: string,
  pickupCode: string,
  o: { autoPrint: boolean; paper: Paper; shots: number; test: boolean },
): SessionManifest => ({
  id: newSessionId(),
  eventId,
  pickupCode,
  createdAt: new Date().toISOString(),
  print: o.autoPrint ? "queued" : "no",
  copies: 1,
  reprints: 0,
  reprintCopies: [],
  paper: o.paper,
  shots: o.shots,
  retakes: 0,
  open: true,
  test: o.test,
  uploaded: false,
});

/** Sesi yang tamunya belum selesai di layar hasil; > 10 menit dianggap selesai (aplikasi tertutup di tengah jalan). */
export const held = (m: SessionManifest) =>
  m.open && Date.now() - Date.parse(m.createdAt) < 10 * 60_000;

/** Foto ke-i sesi: foto pertama tetap `original.jpg` (sesi lama & galeri crew). */
export const originalPath = (id: string, i: number) =>
  `${dir(id)}/${i === 0 ? "original.jpg" : `original-${i}.jpg`}`;

/**
 * Simpan foto-foto + desain tegak (piece) + lembar cetak (strip), manifest terakhir (lihat atas). Ulang foto memanggil
 * ini lagi dengan id yang sama: semua file ditimpa.
 */
export async function saveSession(m: SessionManifest, originals: Blob[], piece: Blob, strip: Blob) {
  const bytes = async (b: Blob) => new Uint8Array(await b.arrayBuffer());
  for (const [i, o] of originals.entries())
    await files.write(originalPath(m.id, i), await bytes(o));
  await files.write(`${dir(m.id)}/piece.jpg`, await bytes(piece));
  await files.write(`${dir(m.id)}/strip.jpg`, await bytes(strip));
  await writeManifest(m);
}

/**
 * Manifest per sesi di memori. Antrean cetak & unggah membaca daftar sesi tiap 5–15 dtk; tanpa ini tiap putaran membaca
 * ulang `session.json` semua sesi di tablet (ratusan per acara, menumpuk antar acara) lewat jembatan native. Semua
 * tulisan manifest lewat `writeManifest` di aplikasi yang sama, jadi isi memori selalu sama dengan disk.
 */
const cache = new Map<string, SessionManifest>();

export async function writeManifest(m: SessionManifest) {
  await files.write(`${dir(m.id)}/session.json`, new TextEncoder().encode(JSON.stringify(m)));
  cache.set(m.id, m);
}

/**
 * Ubah sebagian manifest dari isi terbaru di disk, bukan salinan lama di memori: antrean unggah dan tombol Cetak
 * menulis manifest yang sama, dan salinan lama bisa menimpa "Cetak" yang baru ditekan (layar hasil ≤ 30 dtk > tahan
 * unggah 15 dtk). Sesi yang sudah dibuang (manifest hilang) tidak dibuat ulang.
 */
export async function updateManifest(id: string, patch: Partial<SessionManifest>) {
  const raw = await files.read(`${dir(id)}/session.json`).catch(() => null);
  if (!raw) return;
  const cur = SessionManifest.parse(JSON.parse(new TextDecoder().decode(raw)));
  await writeManifest({ ...cur, ...patch });
}

export const requestPrint = (id: string, copies = 1) =>
  updateManifest(id, { print: "queued", copies });

/** Cetak lagi (galeri / Backstage): tambah satu job cetak `copies` lembar; dikirim antrean meja cetak. */
export async function requestReprint(m: SessionManifest, copies = 1) {
  const list = Array.from({ length: m.reprints }, (_, i) => m.reprintCopies[i] ?? 1);
  await updateManifest(m.id, { reprints: m.reprints + 1, reprintCopies: [...list, copies] });
}

/** Cetak (pertama) atau Cetak lagi, sesuai status sesi. */
export const printMore = (m: SessionManifest, copies = 1) =>
  m.print === "queued" ? requestReprint(m, copies) : requestPrint(m.id, copies);

/** Job cetak sesi ini, urut: cetakan pertama (kalau ditandai Cetak), lalu tiap Cetak lagi. */
export const printJobs = (m: SessionManifest) => [
  ...(m.print === "queued" ? [m.id] : []),
  ...Array.from({ length: m.reprints }, (_, i) => `${m.id}-r${i + 1}`),
];

/** Lembar per job: cetakan pertama = `copies`, Cetak lagi ke-n = `reprintCopies[n-1]` (bawaan 1). */
export function jobCopies(m: SessionManifest, job: string) {
  if (job === m.id) return m.copies;
  const n = Number(/-r(\d+)$/.exec(job)?.[1] ?? 0);
  return m.reprintCopies[n - 1] ?? 1;
}

/** Lembar yang diminta sesi ini (statistik cloud); API menolak > 20, jadi dibatasi supaya unggah tidak macet. */
export const sheetCount = (m: SessionManifest) =>
  Math.min(
    20,
    (m.print === "queued" ? m.copies : 0) +
      Array.from({ length: m.reprints }, (_, i) => m.reprintCopies[i] ?? 1).reduce(
        (a, b) => a + b,
        0,
      ),
  );

/** Buang jepretan (mata tertutup dsb.). MG4: sesi yang sudah terunggah tidak dibuang dari sini. */
export async function discardSession(id: string) {
  cache.delete(id);
  await files.remove(dir(id));
}

/** Desain tegak untuk layar & galeri. Sesi sebelum 30 Nov hanya punya strip.jpg. */
export const piecePath = async (id: string) =>
  (await files.read(`${dir(id)}/piece.jpg`).then(
    () => true,
    () => false,
  ))
    ? `${dir(id)}/piece.jpg`
    : `${dir(id)}/strip.jpg`;

/**
 * Gambar galeri (#355): `thumb` = foto asli pertama ukuran kartu (aset unggah 960 px), `photos` = semua foto sesi
 * (aset 2400 px), `sheet` = desain berbingkai. Sebelum aset unggah dibuat (setelah tamu Selesai) jatuh ke file asli.
 */
export function galleryPaths(m: SessionManifest) {
  const asset = (kind: string, idx: number) =>
    m.assets?.find((a) => a.kind === kind && a.idx === idx)?.path;
  return {
    thumb: asset("thumb_original", 1) ?? originalPath(m.id, 0),
    photos: Array.from(
      { length: m.shots },
      (_, i) => asset("original", i + 1) ?? originalPath(m.id, i),
    ),
    sheet: `${dir(m.id)}/piece.jpg`,
  };
}

export const stripUrl = async (id: string) =>
  URL.createObjectURL(new Blob([await files.read(await piecePath(id))], { type: "image/jpeg" }));

/** Semua sesi lengkap di tablet (semua acara), terbaru dulu. Folder tanpa manifest (terputus) diabaikan. */
export async function listAllSessions(): Promise<SessionManifest[]> {
  const out: SessionManifest[] = [];
  const ids = await files.list("sessions");
  const there = new Set(ids);
  for (const id of cache.keys()) if (!there.has(id)) cache.delete(id);
  for (const id of ids) {
    const hit = cache.get(id);
    if (hit) {
      out.push(hit);
      continue;
    }
    const raw = await files.read(`${dir(id)}/session.json`).catch(() => null);
    if (!raw) continue;
    const m = SessionManifest.safeParse(JSON.parse(new TextDecoder().decode(raw)));
    if (!m.success) continue;
    cache.set(id, m.data);
    out.push(m.data);
  }
  return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Sesi lengkap untuk acara ini, terbaru dulu. */
export const listSessions = async (eventId: string) =>
  (await listAllSessions()).filter((m) => m.eventId === eventId);
