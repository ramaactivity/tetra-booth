import { files, kv } from "@tetra/platform-capacitor";
import { newSessionId } from "@tetra/shared";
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
  /** Fotografer menekan Cetak; dikirim ke meja cetak di MG5. */
  print: z.enum(["no", "queued"]).default("no"),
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
export const newManifest = (eventId: string, pickupCode: string): SessionManifest => ({
  id: newSessionId(),
  eventId,
  pickupCode,
  createdAt: new Date().toISOString(),
  print: "no",
});

/** Simpan foto + hasil cetak, manifest terakhir (lihat atas). */
export async function saveSession(m: SessionManifest, original: Blob, strip: Blob) {
  const bytes = async (b: Blob) => new Uint8Array(await b.arrayBuffer());
  await files.write(`${dir(m.id)}/original.jpg`, await bytes(original));
  await files.write(`${dir(m.id)}/strip.jpg`, await bytes(strip));
  await writeManifest(m);
}

const writeManifest = (m: SessionManifest) =>
  files.write(`${dir(m.id)}/session.json`, new TextEncoder().encode(JSON.stringify(m)));

export const requestPrint = (m: SessionManifest) => writeManifest({ ...m, print: "queued" });

/** Buang jepretan (mata tertutup dsb.). MG4: sesi yang sudah terunggah tidak dibuang dari sini. */
export const discardSession = (id: string) => files.remove(dir(id));

export const stripUrl = async (id: string) =>
  URL.createObjectURL(new Blob([await files.read(`${dir(id)}/strip.jpg`)], { type: "image/jpeg" }));

/** Sesi lengkap untuk acara ini, terbaru dulu. Folder tanpa manifest (terputus) diabaikan. */
export async function listSessions(eventId: string): Promise<SessionManifest[]> {
  const out: SessionManifest[] = [];
  for (const id of await files.list("sessions")) {
    const raw = await files.read(`${dir(id)}/session.json`).catch(() => null);
    if (!raw) continue;
    const m = SessionManifest.safeParse(JSON.parse(new TextDecoder().decode(raw)));
    if (m.success && m.data.eventId === eventId) out.push(m.data);
  }
  return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
