import { StoredBundle } from "@tetra/shared";
import { allRows } from "@/lib/all-rows";
import { guestPhotosVisible } from "@/lib/events";
import { bearerOk, opsOrgId } from "@/lib/ops-sync";
import { presignGet } from "@/lib/r2";
import { createServiceClient } from "@/lib/supabase/service";
import { spotOf } from "@/lib/tetra-ops";

const DAY = 86_400;
const key = (k: string) => k.split("#")[0] ?? k;
const hourWib = (ts: string) =>
  Number(
    new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      hourCycle: "h23",
      timeZone: "Asia/Jakarta",
    }).format(new Date(ts)),
  );
const FULL = ["original", "strip", "animation"] as const;
const THUMB: Record<string, string> = { original: "thumb_original", strip: "thumb_strip" };

/**
 * Stok foto asli untuk Studio Konten lewat Tetra Ops (Rama 11 Des 2026): semua foto acara dari satu booking, bingkai
 * cetak (overlay desain), dan angka acara. Bearer `TETRA_OPS_API_TOKEN`, baca saja. Ops yang menyaring izin foto klien
 * (`photo_consent`) dan meneruskan ke Studio Konten; Booth tidak memberi nama tamu/klien maupun nominal.
 *
 * Saringan = galeri PUBLIK (konten IG publik): tanpa sesi tes/disembunyikan/dihapus, tanpa sesi yang disembunyikan
 * tamunya sendiri (`private_at`), tanpa aset tersembunyi, Guest Cam hanya yang disetujui & sudah dibuka, tanpa ucapan
 * suara. Event yang sudah purge → hanya foto pilihan (`kept`, #379). URL presigned 1 hari: ambil ulang, jangan disimpan.
 * Halaman: `?cursor=<offset>&limit=1..500` (bawaan 200) atas daftar foto rata semua event, urut waktu sesi.
 */
export async function GET(req: Request, ctx: { params: Promise<{ projectId: string }> }) {
  const token = process.env.TETRA_OPS_API_TOKEN ?? "";
  const org = opsOrgId();
  if (!token || !org) return new Response("not configured", { status: 503 });
  if (!bearerOk(req.headers.get("authorization"), token))
    return new Response("unauthorized", { status: 401 });
  const projectId = (await ctx.params).projectId;
  if (!/^[\w-]{1,64}$/.test(projectId)) return new Response("bad request", { status: 400 });
  const sp = new URL(req.url).searchParams;
  const cursor = Math.max(0, Number.parseInt(sp.get("cursor") ?? "0", 10) || 0);
  const limit = Math.min(500, Math.max(1, Number.parseInt(sp.get("limit") ?? "200", 10) || 200));

  const db = createServiceClient();
  const { data: events, error } = await db
    .from("events")
    .select(
      "id, name, event_date, purge_at, purged_at, ops_sync, settings, run, guest_revealed_at, bundle",
    )
    .eq("organization_id", org)
    .eq("ops_project_id", projectId)
    .order("event_date")
    .order("created_at");
  if (error) return new Response("server error", { status: 500 });

  try {
    const out = [];
    const flat: {
      event_id: string;
      session_id: string;
      taken_at: string;
      source: string;
      kind: string;
      r2: string;
      thumb: string | null;
      idx: number;
      kept: boolean;
    }[] = [];
    for (const ev of events ?? []) {
      const sessions = await allRows((from, to) =>
        db
          .from("sessions")
          .select("id, started_at, completed_at, print_count, photo_count, source, private_at")
          .eq("organization_id", org)
          .eq("event_id", ev.id)
          .eq("is_test", false)
          .is("hidden_at", null)
          .is("deleted_at", null)
          .order("started_at")
          .order("id")
          .range(from, to),
      );
      // Angka acara (fakta untuk social proof): semua sesi sah, termasuk yang disembunyikan tamunya dari publik.
      const hours = new Map<number, number>();
      for (const s of sessions)
        hours.set(hourWib(s.started_at), (hours.get(hourWib(s.started_at)) ?? 0) + 1);
      const busiest = [...hours].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];
      // ponytail: sesi booth >30 menit dianggap tidak ditutup (laptop ditinggal), tidak ikut rata-rata.
      const durs = sessions
        .filter((s) => s.source === "booth" && s.completed_at)
        .map((s) => (Date.parse(s.completed_at as string) - Date.parse(s.started_at)) / 1000)
        .filter((d) => d > 0 && d <= 1800);
      const sources = ["booth", "mingle", "stage", ...(guestPhotosVisible(ev) ? ["guest"] : [])];
      // Setelah purge hanya baris aset foto pilihan (#379) yang tersisa, jadi query yang sama memberi foto pilihan saja.
      const shown = sessions.filter((s) => !s.private_at && sources.includes(s.source));
      const meta = new Map(shown.map((s) => [s.id, s]));
      const ids = [...meta.keys()];
      const assets: {
        session_id: string;
        kind: string;
        idx: number;
        r2_key: string;
        kept_at: string | null;
      }[] = [];
      for (let i = 0; i < ids.length; i += 200)
        assets.push(
          ...(await allRows((from, to) =>
            db
              .from("assets")
              .select("session_id, kind, idx, r2_key, kept_at")
              .eq("organization_id", org)
              .in("session_id", ids.slice(i, i + 200))
              .in("kind", [...FULL, "thumb_original", "thumb_strip"])
              .is("hidden_at", null)
              .is("review_status", null)
              .order("id")
              .range(from, to),
          )),
        );
      const byKey = new Map(assets.map((a) => [`${a.session_id}:${a.kind}:${a.idx}`, a.r2_key]));
      for (const a of assets) {
        if (!(FULL as readonly string[]).includes(a.kind)) continue;
        const s = meta.get(a.session_id);
        if (!s) continue;
        flat.push({
          event_id: ev.id,
          session_id: a.session_id,
          taken_at: s.started_at,
          source: s.source,
          kind: a.kind,
          r2: a.r2_key,
          thumb: byKey.get(`${a.session_id}:${THUMB[a.kind]}:${a.idx}`) ?? null,
          idx: a.idx,
          kept: !!a.kept_at,
        });
      }
      const bundle = StoredBundle.safeParse(ev.bundle);
      out.push({
        id: ev.id,
        event_date: ev.event_date,
        unit: spotOf(ev),
        purge_at: ev.purge_at,
        purged: !!ev.purged_at,
        stats: {
          sessions: sessions.length,
          photos: sessions.reduce((n, s) => n + (s.photo_count ?? 0), 0),
          prints: sessions.reduce((n, s) => n + (s.print_count ?? 0), 0),
          busiest_hour: busiest ? { hour: busiest[0], sessions: busiest[1] } : null,
          avg_session_sec: durs.length
            ? Math.round(durs.reduce((n, d) => n + d, 0) / durs.length)
            : null,
        },
        // Bingkai cetak = gambar overlay/latar di paket desain booth (ov = bingkai di atas foto, bg = latar).
        frames: bundle.success
          ? await Promise.all(
              bundle.data.files
                .filter((f) => /\.(png|jpe?g|webp)$/i.test(f.file))
                .map(async (f) => ({ file: f.file, url: await presignGet(f.key, DAY) })),
            )
          : [],
      });
    }
    flat.sort(
      (x, y) =>
        x.taken_at.localeCompare(y.taken_at) ||
        x.session_id.localeCompare(y.session_id) ||
        x.kind.localeCompare(y.kind) ||
        x.idx - y.idx,
    );
    const page = flat.slice(cursor, cursor + limit);
    return Response.json({
      ops_project_id: projectId,
      events: out,
      total_photos: flat.length,
      photos: await Promise.all(
        page.map(async (p) => ({
          event_id: p.event_id,
          session_id: p.session_id,
          taken_at: p.taken_at,
          source: p.source,
          kind: p.kind,
          idx: p.idx,
          url: await presignGet(key(p.r2), DAY),
          thumb_url: p.thumb ? await presignGet(key(p.thumb), DAY) : null,
          kept: p.kept,
        })),
      ),
      next_cursor: cursor + limit < flat.length ? String(cursor + limit) : null,
    });
  } catch {
    return new Response("server error", { status: 500 });
  }
}
