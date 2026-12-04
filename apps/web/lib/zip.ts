import "./server-only";
import { SESSION_ID_PATTERN } from "@tetra/shared";
import { downloadZip, predictLength } from "client-zip";
import { allRows } from "@/lib/all-rows";
import { rateOk } from "@/lib/booth";
import { isBot, trackClient } from "@/lib/client-track";
import { guestPhotosVisible } from "@/lib/events";
import { eventByClientToken } from "@/lib/gallery";
import { getStream, objectBytes } from "@/lib/r2";
import { createServiceClient } from "@/lib/supabase/service";

const KINDS = {
  strip: ["strip_web"],
  original: ["original"],
  stage: ["original"],
  guest: ["original", "strip_web"],
  // Foto yang ditandai favorit klien (audit 27 Nov), dari sumber mana pun.
  favorit: ["strip_web", "original"],
} as const;

/**
 * Aset galeri klien yang tampil (filter sama dengan galleryOf): tidak disembunyikan, lolos moderasi, bukan sesi uji
 * crew. Dipakai ZIP "Download semua" dan simpan ke Google Drive (lib/drive.ts), jadi dua jalur itu selalu sama isinya.
 */
export const clientAssets = (
  db: ReturnType<typeof createServiceClient>,
  ev: { id: string; organization_id: string },
  kinds: readonly string[],
) =>
  db
    .from("assets")
    .select(
      "id, kind, idx, r2_key, bytes, sessions!inner(id, event_id, started_at, hidden_at, deleted_at, source, group_name)",
    )
    .eq("organization_id", ev.organization_id)
    .in("kind", kinds)
    .is("hidden_at", null)
    .is("review_status", null)
    .eq("sessions.event_id", ev.id)
    // Sesi uji crew tidak tampil di galeri, jadi tidak ikut ZIP/Drive juga (sama dengan galleryOf).
    .eq("sessions.is_test", false)
    .is("sessions.hidden_at", null)
    .is("sessions.deleted_at", null);

/**
 * Unduh semua foto galeri klien sebagai ZIP (FSD §3 "Download semua", TSD §7), di-stream langsung dari R2
 * tanpa kompresi (JPEG). Content-Length dihitung di depan (HEAD tiap objek + predictLength), jadi kalau unduhan
 * terputus browser menandainya GAGAL, bukan menyimpan ZIP rusak. ponytail: masih dibatasi durasi function
 * Vercel (300 dtk ≈ 600 MB di 2 MB/dtk); event lebih besar dari itu → ZIP dibuat di background ke R2.
 * Dipanggil dari `pages/api/g/[token]/zip.ts`, BUKAN route handler App Router: Next 16 membuang header
 * Content-Length dari Response route handler (send-response.js FORBIDDEN_HEADERS), audit 27 Nov.
 */
export type ClientZip =
  | { status: number; error: string }
  | { stream: ReadableStream<Uint8Array>; length: number; filename: string };

export async function clientZip(
  token: string,
  params: URLSearchParams,
  ip: string,
  ua: string | null,
): Promise<ClientZip> {
  const fail = (status: number, error: string) => ({ status, error });
  if (!(await rateOk(`zip:${ip}`, 600, 10))) return fail(429, "rate_limited");
  const ev = await eventByClientToken(token);
  if (!ev) return fail(404, "not_found");
  const q = params.get("kind");
  // Photo Stage (#180): foto fotografer pelaminan terpisah dari original booth.
  const kind = q === "original" || q === "stage" || q === "guest" || q === "favorit" ? q : "strip";
  // Guest Cam (#197): tertutup selama mode "setelah acara" belum dibuka.
  if (kind === "guest" && !guestPhotosVisible(ev)) return fail(404, "not_found");
  // Unduh satu rombongan (#191): `session` = ID sesi stage di event ini.
  const one = params.get("session");
  if (one && !SESSION_ID_PATTERN.test(one)) return fail(400, "bad_request");
  // "Unduh semua" klien (ringkasan event): hanya unduhan seluruh galeri, bukan per rombongan.
  if (!one && !isBot(ua)) await trackClient(ev.id, "zip").catch(() => {});
  const db = createServiceClient();
  const favIds =
    kind === "favorit"
      ? (
          await allRows((from, to) =>
            db
              .from("favorites")
              .select("asset_id")
              .eq("event_id", ev.id)
              .order("asset_id")
              .range(from, to),
          )
        ).map((f) => f.asset_id)
      : [];
  if (kind === "favorit" && !favIds.length) return fail(404, "not_found");
  const base = () => clientAssets(db, ev, KINDS[kind]);
  const query = () =>
    kind === "favorit"
      ? base()
      : kind === "stage" || kind === "guest"
        ? base().eq("sessions.source", kind)
        : // Booth & Tetra Mingle sama-sama strip + foto asli.
          base().in("sessions.source", ["booth", "mingle"]);
  // Semua baris, bukan 1000 pertama (max_rows PostgREST, audit 27 Nov: ZIP acara besar terpotong).
  const data =
    kind === "favorit"
      ? (
          await Promise.all(
            Array.from({ length: Math.ceil(favIds.length / 200) }, (_, i) =>
              allRows((from, to) =>
                query()
                  .in("id", favIds.slice(i * 200, i * 200 + 200))
                  .order("id")
                  .range(from, to),
              ),
            ),
          )
        ).flat()
      : await allRows((from, to) =>
          (one ? query().eq("sessions.id", one) : query()).order("id").range(from, to),
        );
  const sorted = data.sort((a, b) => a.sessions.started_at.localeCompare(b.sessions.started_at));
  // Ukuran tiap objek di depan (untuk Content-Length). Objek yang hilang (belum terunggah / dibersihkan)
  // dilewati di sini, bukan di tengah stream (#253) — kalau dilewati di tengah, Content-Length meleset.
  const r2Key = (k: string) => k.split("#")[0] ?? k;
  const sizes: (number | null)[] = [];
  for (let i = 0; i < sorted.length; i += 32)
    sizes.push(
      ...(await Promise.all(sorted.slice(i, i + 32).map((a) => objectBytes(r2Key(a.r2_key))))),
    );
  const rows = sorted.flatMap((a, i) => {
    const size = sizes[i];
    return size == null ? [] : [{ ...a, size }];
  });
  const meta = rows.map((a, n) => ({
    name:
      kind === "stage" || kind === "guest"
        ? `${String(n + 1).padStart(4, "0")}-${(a.sessions.group_name ?? "Tamu").replace(/[^\w .-]+/g, "").slice(0, 60)}-${kind === "guest" ? (a.kind === "strip_web" ? "strip-" : "foto-") : ""}${a.idx}.jpg`
        : kind === "favorit"
          ? `${String(n + 1).padStart(4, "0")}-${a.sessions.id}-${a.kind === "strip_web" ? "strip" : `foto-${a.idx}`}.jpg`
          : `${String(n + 1).padStart(4, "0")}-${a.sessions.id}${kind === "original" ? `-${a.idx}` : ""}.jpg`,
    lastModified: new Date(a.sessions.started_at),
    size: a.size,
  }));
  async function* files() {
    for (const [n, m] of meta.entries()) {
      // Objek sudah dicek ada; gagal di sini = stream error → browser menandai unduhan gagal.
      const input = await getStream(r2Key(rows[n]?.r2_key ?? ""));
      if (!input) throw new Error(`zip: objek kosong ${rows[n]?.r2_key}`);
      yield { ...m, input };
    }
  }
  const slug =
    ev.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "galeri";
  const stream = downloadZip(files()).body;
  if (!stream) return fail(500, "server_error");
  return {
    stream,
    length: Number(predictLength(meta)),
    filename: `${slug}-${kind}${one ? `-${one}` : ""}.zip`,
  };
}
