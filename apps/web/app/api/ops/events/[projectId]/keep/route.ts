import { z } from "zod";
import { guestPhotosVisible } from "@/lib/events";
import { bearerOk, opsOrgId } from "@/lib/ops-sync";
import { createServiceClient } from "@/lib/supabase/service";

/** Rama: 5–15 foto per acara (kebijakan privasi menyebut paling banyak 15). */
const MAX_PER_EVENT = 15;
const THUMB: Record<string, string> = { original: "thumb_original", strip: "thumb_strip" };
const Body = z.object({
  photos: z
    .array(
      z.object({
        session_id: z.string().regex(/^[\w-]{1,64}$/),
        kind: z.enum(["original", "strip", "animation"]),
        idx: z.number().int().min(0).max(99),
      }),
    )
    .max(200),
});

/**
 * Foto pilihan yang tetap disimpan setelah masa galeri berakhir (#379): dilewati cron purge dan tetap tampil di galeri
 * klien yang sudah berakhir. Dipanggil Ops (pilihan Studio Konten + jaring pengaman Ops). Bearer `TETRA_OPS_API_TOKEN`.
 *
 * Isi = daftar LENGKAP foto pilihan satu booking (mengganti pilihan sebelumnya; kirim `[]` untuk mengosongkan), jadi
 * aman dipanggil ulang. Hanya foto yang lolos saringan galeri publik yang bisa dipilih. Event yang sudah purge tidak
 * diubah (fotonya yang tidak dipilih sudah terhapus).
 */
export async function POST(req: Request, ctx: { params: Promise<{ projectId: string }> }) {
  const token = process.env.TETRA_OPS_API_TOKEN ?? "";
  const org = opsOrgId();
  if (!token || !org) return new Response("not configured", { status: 503 });
  if (!bearerOk(req.headers.get("authorization"), token))
    return new Response("unauthorized", { status: 401 });
  const projectId = (await ctx.params).projectId;
  if (!/^[\w-]{1,64}$/.test(projectId)) return new Response("bad request", { status: 400 });
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: "bad_request" }, { status: 400 });
  const want = body.data.photos;

  const db = createServiceClient();
  const { data: events, error } = await db
    .from("events")
    .select("id, purged_at, settings, run, event_date, guest_revealed_at")
    .eq("organization_id", org)
    .eq("ops_project_id", projectId);
  if (error) return new Response("server error", { status: 500 });
  const live = (events ?? []).filter((e) => !e.purged_at);
  const liveIds = live.map((e) => e.id);
  if (!liveIds.length) return Response.json({ kept: [], rejected: want });

  // Saringan galeri publik (sama dengan GET .../photos).
  const sids = [...new Set(want.map((p) => p.session_id))];
  const { data: sessions, error: sErr } = sids.length
    ? await db
        .from("sessions")
        .select("id, event_id, source, private_at")
        .eq("organization_id", org)
        .in("event_id", liveIds)
        .in("id", sids)
        .eq("is_test", false)
        .is("hidden_at", null)
        .is("deleted_at", null)
        .is("private_at", null)
    : { data: [], error: null };
  if (sErr) return new Response("server error", { status: 500 });
  const evOf = new Map(live.map((e) => [e.id, e]));
  const ok = new Map(
    (sessions ?? [])
      .filter((s) => {
        const ev = evOf.get(s.event_id);
        return ev && (s.source !== "guest" || guestPhotosVisible(ev));
      })
      .map((s) => [s.id, s.event_id]),
  );
  const { data: assets, error: aErr } = ok.size
    ? await db
        .from("assets")
        .select("id, session_id, kind, idx")
        .eq("organization_id", org)
        .in("session_id", [...ok.keys()])
        .in("kind", ["original", "strip", "animation", "thumb_original", "thumb_strip"])
        .is("hidden_at", null)
        .is("review_status", null)
    : { data: [], error: null };
  if (aErr) return new Response("server error", { status: 500 });
  const byKey = new Map((assets ?? []).map((a) => [`${a.session_id}:${a.kind}:${a.idx}`, a.id]));

  const kept: typeof want = [];
  const rejected: typeof want = [];
  const ids: string[] = [];
  const perEvent = new Map<string, number>();
  for (const p of want) {
    const id = byKey.get(`${p.session_id}:${p.kind}:${p.idx}`);
    if (
      !id ||
      kept.some((k) => k.session_id === p.session_id && k.kind === p.kind && k.idx === p.idx)
    ) {
      if (!id) rejected.push(p);
      continue;
    }
    const ev = ok.get(p.session_id) as string;
    perEvent.set(ev, (perEvent.get(ev) ?? 0) + 1);
    kept.push(p);
    ids.push(id);
    const thumb = THUMB[p.kind] && byKey.get(`${p.session_id}:${THUMB[p.kind]}:${p.idx}`);
    if (thumb) ids.push(thumb);
  }
  if ([...perEvent.values()].some((n) => n > MAX_PER_EVENT))
    return Response.json({ error: "too_many", max_per_event: MAX_PER_EVENT }, { status: 400 });

  // Ganti pilihan lama: lepas yang tidak ada di daftar baru, tandai yang baru.
  const { data: before, error: bErr } = await db
    .from("assets")
    .select("id, sessions!inner(event_id)")
    .eq("organization_id", org)
    .in("sessions.event_id", liveIds)
    .not("kept_at", "is", null);
  if (bErr) return new Response("server error", { status: 500 });
  const next = new Set(ids);
  const drop = (before ?? []).map((a) => a.id).filter((id) => !next.has(id));
  const now = new Date().toISOString();
  const r1 = drop.length
    ? await db.from("assets").update({ kept_at: null }).eq("organization_id", org).in("id", drop)
    : { error: null };
  const r2 = ids.length
    ? await db
        .from("assets")
        .update({ kept_at: now })
        .eq("organization_id", org)
        .in("id", ids)
        .is("kept_at", null)
    : { error: null };
  if (r1.error || r2.error) return new Response("server error", { status: 500 });
  return Response.json({ kept, rejected });
}
