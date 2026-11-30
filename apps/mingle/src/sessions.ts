import { files, kv } from "@tetra/platform-capacitor";
import { AssetKindSchema, newSessionId, type Paper, PaperSchema } from "@tetra/shared";
import { z } from "zod";

/**
 * Sesi Mingle lokal (satu jepretan = satu sesi, 03-ARSITEKTUR §4). Disimpan sebagai folder
 * `sessions/{id}/` berisi original.jpg + strip.jpg, lalu `session.json` ditulis **terakhir**: sesi dianggap ada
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
  /** Cetak lagi dari mode crew (M07): tiap kali = job baru `{id}-r{n}` (laptop printer menolak id yang sama). */
  reprints: z.number().int().min(0).default(0),
  /** Kertas cetak dari layout acara (dikirim ke laptop printer). */
  paper: PaperSchema.default("4R"),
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
  o: { autoPrint: boolean; paper: Paper },
): SessionManifest => ({
  id: newSessionId(),
  eventId,
  pickupCode,
  createdAt: new Date().toISOString(),
  print: o.autoPrint ? "queued" : "no",
  reprints: 0,
  paper: o.paper,
  uploaded: false,
});

/** Simpan foto + desain tegak (piece) + lembar cetak (strip), manifest terakhir (lihat atas). */
export async function saveSession(m: SessionManifest, original: Blob, piece: Blob, strip: Blob) {
  const bytes = async (b: Blob) => new Uint8Array(await b.arrayBuffer());
  await files.write(`${dir(m.id)}/original.jpg`, await bytes(original));
  await files.write(`${dir(m.id)}/piece.jpg`, await bytes(piece));
  await files.write(`${dir(m.id)}/strip.jpg`, await bytes(strip));
  await writeManifest(m);
}

export const writeManifest = (m: SessionManifest) =>
  files.write(`${dir(m.id)}/session.json`, new TextEncoder().encode(JSON.stringify(m)));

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

export const requestPrint = (id: string) => updateManifest(id, { print: "queued" });

/** Cetak lagi (mode crew): tambah satu job cetak; dikirim antrean meja cetak seperti cetakan pertama. */
export async function requestReprint(m: SessionManifest) {
  await updateManifest(m.id, { reprints: m.reprints + 1 });
}

/** Job cetak sesi ini, urut: cetakan pertama (kalau ditandai Cetak), lalu tiap Cetak lagi. */
export const printJobs = (m: SessionManifest) => [
  ...(m.print === "queued" ? [m.id] : []),
  ...Array.from({ length: m.reprints }, (_, i) => `${m.id}-r${i + 1}`),
];

/** Buang jepretan (mata tertutup dsb.). MG4: sesi yang sudah terunggah tidak dibuang dari sini. */
export const discardSession = (id: string) => files.remove(dir(id));

/** Desain tegak untuk layar & galeri. Sesi sebelum 30 Nov hanya punya strip.jpg. */
export const piecePath = async (id: string) =>
  (await files.read(`${dir(id)}/piece.jpg`).then(
    () => true,
    () => false,
  ))
    ? `${dir(id)}/piece.jpg`
    : `${dir(id)}/strip.jpg`;

/**
 * Gambar untuk galeri mode crew: `thumb` = foto kecil (aset unggah 300 px), `photo` = foto 2400 px, `sheet` = desain
 * tegak. Sebelum aset unggah dibuat (15 s pertama) jatuh ke file asli.
 */
export function galleryPaths(m: SessionManifest) {
  const asset = (kind: string) => m.assets?.find((a) => a.kind === kind)?.path;
  return {
    thumb: asset("thumb_original") ?? `${dir(m.id)}/piece.jpg`,
    photo: asset("original") ?? `${dir(m.id)}/original.jpg`,
    sheet: `${dir(m.id)}/piece.jpg`,
  };
}

export const stripUrl = async (id: string) =>
  URL.createObjectURL(new Blob([await files.read(await piecePath(id))], { type: "image/jpeg" }));

/** Semua sesi lengkap di tablet (semua acara), terbaru dulu. Folder tanpa manifest (terputus) diabaikan. */
export async function listAllSessions(): Promise<SessionManifest[]> {
  const out: SessionManifest[] = [];
  for (const id of await files.list("sessions")) {
    const raw = await files.read(`${dir(id)}/session.json`).catch(() => null);
    if (!raw) continue;
    const m = SessionManifest.safeParse(JSON.parse(new TextDecoder().decode(raw)));
    if (m.success) out.push(m.data);
  }
  return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Sesi lengkap untuk acara ini, terbaru dulu. */
export const listSessions = async (eventId: string) =>
  (await listAllSessions()).filter((m) => m.eventId === eventId);
