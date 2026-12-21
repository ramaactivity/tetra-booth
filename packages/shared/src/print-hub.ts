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
  // Semua IPv4 laptop (#411): laptop dengan dua jaringan (WiFi venue + tethering HP) bisa menjawab lewat alamat
  // yang tidak terjangkau penanya. Opsional: laptop versi lama tidak mengirimnya; isi rusak diabaikan.
  addrs: z.array(z.string().max(45)).max(16).optional().catch(undefined),
});

export type FoundHub = { id: string; name: string; url: string };

/**
 * Jawaban pencarian → satu laptop per id. Calon alamat: alamat pengirim jawaban dulu, lalu IPv4 yang dilaporkan
 * laptop. Kalau calonnya lebih dari satu, dipakai yang pertama menjawab HTTP apa pun (`probe` gagal = buntu;
 * 403 tanpa kode = terjangkau), supaya tablet/booth tidak menyimpan alamat jalur yang buntu (acara Sentul 19 Des).
 */
export async function pickHubs(
  replies: { address: string; data: string }[],
  t: string,
  probe: (url: string) => Promise<unknown>,
): Promise<FoundHub[]> {
  const found = new Map<string, { id: string; name: string; urls: string[] }>();
  for (const r of replies) {
    let x: ReturnType<typeof HubFound.safeParse>;
    try {
      x = HubFound.safeParse(JSON.parse(r.data));
    } catch {
      continue;
    }
    if (!x.success || x.data.t !== t) continue;
    const h = found.get(x.data.id) ?? { id: x.data.id, name: x.data.name, urls: [] };
    for (const a of [r.address, ...(x.data.addrs ?? [])]) {
      const u = `http://${a}:${x.data.port}`;
      if (!h.urls.includes(u)) h.urls.push(u);
    }
    found.set(x.data.id, h);
  }
  const ok = (u: string) =>
    probe(u).then(
      () => true,
      () => false,
    );
  return Promise.all(
    [...found.values()].map(async ({ id, name, urls }) => {
      let url = urls[0] ?? "";
      if (urls.length > 1)
        for (const u of urls)
          if (await ok(u)) {
            url = u;
            break;
          }
      return { id, name, url };
    }),
  );
}

/** Jawaban `GET /jobs`: status job kiriman di laptop printer (id tanpa awalan `lan-`). */
export const HubJobStates = z.record(
  z.string(),
  z.object({ status: z.string(), error: z.string().nullable() }),
);
export type HubJobStates = z.infer<typeof HubJobStates>;

/** Label job (nomor ambil Mingle, mis. M1-127) yang ikut tampil di antrean meja cetak. */
export const HubLabel = z.string().regex(/^[\w-]{1,20}$/);
