import { z } from "zod";

/**
 * Protokol printer bersama lewat WiFi lokal (#261): satu laptop printer (pusat) mencetak kiriman booth lain dan
 * tablet Tetra Mingle (MG5). Pencarian = siaran UDP `HUB_HELLO` ke `HUB_FIND_PORT`, pusat menjawab JSON `HubFound`;
 * lalu HTTP ke `HUB_PORT` dengan header `x-tetra-key` (kode 4 angka di layar pusat): `GET /status`,
 * `GET /jobs?ids=`, `POST /print` (body JPEG, header `x-tetra-job` / `-copies` / `-paper`, opsional `-label`).
 */
export const HUB_PORT = 47880;
export const HUB_FIND_PORT = 47881;
export const HUB_HELLO = "tetra-print?";

export const HubStatus = z.object({
  id: z.string(),
  name: z.string(),
  // nullish: Camera Service mengirim message null saat printer sehat; optional() menolaknya → tablet/booth mengira laptop "tidak menjawab" (acara Sentul 19 Des).
  printer: z.object({ status: z.string(), message: z.string().nullish() }),
  paper: z.object({ remaining: z.number(), capacity: z.number() }),
  tone: z.unknown(),
});
export type HubStatus = z.infer<typeof HubStatus>;

/** Jawaban siaran pencarian (`t` membedakan printer bersama dan layar galeri Photo Stage). */
export const HubFound = z.object({
  t: z.string(),
  id: z.string().max(64),
  name: z.string().max(80),
  port: z.number().int(),
});

/** Jawaban `GET /jobs`: status job kiriman di laptop printer (id tanpa awalan `lan-`). */
export const HubJobStates = z.record(
  z.string(),
  z.object({ status: z.string(), error: z.string().nullable() }),
);
export type HubJobStates = z.infer<typeof HubJobStates>;

/** Label job (nomor ambil Mingle, mis. M1-127) yang ikut tampil di antrean meja cetak. */
export const HubLabel = z.string().regex(/^[\w-]{1,20}$/);
