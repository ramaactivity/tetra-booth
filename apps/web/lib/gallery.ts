import "./server-only";
import { SESSION_ID_PATTERN } from "@tetra/shared";
import { guestPhotosVisible } from "@/lib/events";
import { presignDownload, presignGet } from "@/lib/r2";
import { createServiceClient } from "@/lib/supabase/service";
import { allRows } from "./all-rows";
import { type DriveArchive, driveArchive } from "./drive-archive";
import { CLIENT_CODE, clientPath, LEGACY_SLUG_BEFORE } from "./guest-link";

/**
 * Galeri klien `/g/{token}` dan galeri publik tamu `/s/{id}/galeri` (FSD §3, DECISIONS #72): data event + foto yang
 * tidak disembunyikan/dihapus, termasuk GIF animasi sesi.
 */
export type GalleryPhoto = {
  id: string;
  /** `audio` = ucapan suara Guest Cam (#197). */
  kind: "strip" | "original" | "animation" | "audio";
  sessionId: string;
  /** Urutan aset dalam sesi (original_1 = 1): foto pertama sesi untuk sampul galeri publik. */
  idx: number;
  hour: number;
  /** Photo Stage (#180): foto fotografer pelaminan, dikelompokkan per rombongan; guest = Guest Cam (#197). */
  source: "booth" | "stage" | "guest";
  /** Nama rombongan (stage): nama grup, atau "Tamu · 19.42"; Guest Cam: nama tamu. */
  group: string | null;
  /** Jam mulai sesi "19.42" (WIB). */
  time: string;
  thumb: string;
  full: string;
  /** URL unduh langsung (attachment). */
  download: string;
  favorite: boolean;
};
/** Foto pilihan yang tetap disimpan setelah galeri berakhir (#379). */
export type KeptPhoto = {
  id: string;
  kind: "strip" | "original" | "animation";
  thumb: string;
  full: string;
};
export type Gallery =
  | {
      state: "gone";
      drive?: DriveArchive | null;
      /** Galeri klien berakhir tanpa folder Drive: nama acara + foto pilihan (kosong = tidak ada). */
      kept?: { name: string; date: string; photos: KeptPhoto[] } | null;
    }
  | {
      state: "ok";
      eventId: string;
      name: string;
      tagline: string | null;
      date: string;
      location: string | null;
      expiresAt: string | null;
      daysTotal: number | null;
      publicGallery: boolean;
      /** Lebar ÷ tinggi gambar strip (desain utama event; dua sisi = lembar 2:3). Kotak galeri mengikuti ini. */
      stripRatio: number;
      photos: GalleryPhoto[];
    };

const hourWib = (ts: string) =>
  Number(
    new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      hourCycle: "h23",
      timeZone: "Asia/Jakarta",
    }).format(new Date(ts)),
  );
const key = (k: string) => k.split("#")[0] ?? k;
const clockWib = (ts: string) =>
  new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  }).format(new Date(ts));

/**
 * Link publik galeri/live (DECISIONS #147): `/g/<slug-event>` atau token acak lama. Link aktif = kolom token terisi
 * ("Cabut" mengosongkannya, jadi slug & token lama ikut mati). Nilai sudah lolos `LINK`, aman untuk filter `or`.
 */
export const LINK = /^[\w-]{1,100}$/;
export const byLink = (col: "client_token" | "live_token", v: string) =>
  `${col}.eq.${v},slug.eq.${v}`;

/**
 * Event dari link klien: token lengkap, `<slug>-<kode>` (clientPath), atau slug saja hanya untuk acara sebelum
 * LEGACY_SLUG_BEFORE. Link dicabut → null; kedaluwarsa/purge tetap ditemukan (lihat `eventByClientToken`).
 */
async function findClientEvent(token: string) {
  if (!LINK.test(token)) return null;
  // Kode selalu CLIENT_CODE huruf (boleh berisi "-"), jadi slug = token tanpa "-kode" di ujung.
  const slug = token.slice(0, -(CLIENT_CODE + 1));
  const { data: rows, error } = await createServiceClient()
    .from("events")
    .select(
      "id, organization_id, name, event_date, location, branding, client_expires_at, purged_at, public_gallery, settings, run, guest_revealed_at, slug, client_token",
    )
    .or(
      `client_token.eq.${token},slug.eq.${token}${slug && LINK.test(slug) ? `,slug.eq.${slug}` : ""}`,
    )
    .not("client_token", "is", null)
    .limit(5);
  if (error) throw error;
  const data =
    rows?.find(
      (e) =>
        e.client_token === token ||
        (e.client_token && clientPath({ slug: e.slug, client_token: e.client_token }) === token) ||
        (e.slug === token && e.event_date < LEGACY_SLUG_BEFORE),
    ) ?? null;
  return data;
}
type ClientEvent = NonNullable<Awaited<ReturnType<typeof findClientEvent>>>;
const live = (e: ClientEvent) =>
  !e.purged_at && !(e.client_expires_at && new Date(e.client_expires_at) <= new Date());

/** Event dari link klien yang masih bisa dibuka. Kedaluwarsa/purge/link dicabut → null. */
export async function eventByClientToken(token: string) {
  const e = await findClientEvent(token);
  return e && live(e) ? e : null;
}

type GalleryEvent = Omit<
  NonNullable<Awaited<ReturnType<typeof eventByClientToken>>>,
  "slug" | "client_token"
>;

export async function loadGallery(token: string): Promise<Gallery> {
  const ev = await findClientEvent(token);
  if (ev && live(ev)) return galleryOf(ev, true);
  return ev ? ended(ev, false) : { state: "gone", drive: null };
}

type EndedEvent = { id: string; organization_id: string; name: string; event_date: string };

/**
 * Galeri berakhir (klien atau publik tamu): klien sudah menyimpannya ke Google Drive (#371) → arahkan ke sana; kalau
 * belum, foto pilihan yang tetap disimpan (#379). Galeri publik tanpa foto yang disembunyikan tamunya sendiri.
 */
async function ended(ev: EndedEvent, pub: boolean): Promise<Gallery> {
  const drive = await driveArchive(ev.id);
  return drive
    ? { state: "gone", drive }
    : {
        state: "gone",
        drive: null,
        kept: { name: ev.name, date: ev.event_date, photos: await keptPhotos(ev, pub) },
      };
}

/** Foto pilihan event (#379); `pub` = untuk galeri tamu (tanpa sesi yang disembunyikan tamunya sendiri). */
export async function keptPhotos(
  ev: { id: string; organization_id: string },
  pub: boolean,
): Promise<KeptPhoto[]> {
  const q = createServiceClient()
    .from("assets")
    .select("id, session_id, kind, idx, r2_key, sessions!inner(started_at)")
    .eq("organization_id", ev.organization_id)
    .eq("sessions.event_id", ev.id)
    .eq("sessions.is_test", false)
    .is("sessions.hidden_at", null)
    .is("sessions.deleted_at", null);
  const { data, error } = await (pub ? q.is("sessions.private_at", null) : q)
    .not("kept_at", "is", null)
    .is("hidden_at", null)
    .in("kind", ["original", "strip", "animation", "thumb_original", "thumb_strip"]);
  if (error) throw error;
  const rows = data ?? [];
  const KIND = { original: "original", strip: "strip", animation: "animation" } as const;
  const THUMB: Record<string, string> = { original: "thumb_original", strip: "thumb_strip" };
  const byKey = new Map(rows.map((a) => [`${a.session_id}:${a.kind}:${a.idx}`, a]));
  return Promise.all(
    rows
      .filter((a): a is typeof a & { kind: keyof typeof KIND } => a.kind in KIND)
      .sort((x, y) => x.sessions.started_at.localeCompare(y.sessions.started_at) || x.idx - y.idx)
      .map(async (a) => {
        const thumb = byKey.get(`${a.session_id}:${THUMB[a.kind]}:${a.idx}`) ?? a;
        return {
          id: a.id,
          kind: KIND[a.kind],
          thumb: await presignGet(key(thumb.r2_key), 6 * 3600),
          full: await presignGet(key(a.r2_key), 6 * 3600),
        };
      }),
  );
}

/** Galeri publik dari halaman tamu: hanya kalau klien mengaktifkannya dan halaman tamu masih berlaku. */
export async function loadPublicGallery(sessionId: string): Promise<Gallery> {
  if (!SESSION_ID_PATTERN.test(sessionId)) return { state: "gone" };
  const { data: s, error: sError } = await createServiceClient()
    .from("sessions")
    .select(
      "hidden_at, deleted_at, events!inner(id, organization_id, name, event_date, location, branding, client_expires_at, guest_expires_at, purged_at, public_gallery, settings, run, guest_revealed_at)",
    )
    .eq("id", sessionId)
    .maybeSingle();
  if (sError) throw sError;
  const ev = s?.events;
  const until = ev?.guest_expires_at ?? ev?.client_expires_at;
  if (!s || !ev?.public_gallery || s.hidden_at || s.deleted_at) return { state: "gone" };
  if (ev.purged_at || (until && new Date(until) <= new Date())) return ended(ev, true);
  return galleryOf(ev, false);
}

/** Galeri publik dari QR live slideshow (`/l/{slug atau liveToken}`): syarat sama dengan dari halaman tamu. */
export async function loadPublicGalleryByLive(token: string): Promise<Gallery> {
  if (!LINK.test(token)) return { state: "gone" };
  const { data: ev, error: evError } = await createServiceClient()
    .from("events")
    .select(
      "id, organization_id, name, event_date, location, branding, client_expires_at, guest_expires_at, purged_at, public_gallery, settings, run, guest_revealed_at",
    )
    .or(byLink("live_token", token))
    .not("live_token", "is", null)
    .limit(1)
    .maybeSingle();
  if (evError) throw evError;
  const until = ev?.guest_expires_at ?? ev?.client_expires_at;
  if (!ev?.public_gallery) return { state: "gone" };
  if (ev.purged_at || (until && new Date(until) <= new Date())) return ended(ev, true);
  return galleryOf(ev, false);
}

async function galleryOf(ev: GalleryEvent, withFavorites: boolean): Promise<Gallery> {
  const db = createServiceClient();
  const sessions = await allRows((from, to) => {
    const q = db
      .from("sessions")
      .select("id, started_at, source, group_name")
      .eq("event_id", ev.id)
      .eq("organization_id", ev.organization_id)
      .eq("is_test", false)
      .is("hidden_at", null)
      .is("deleted_at", null)
      // Guest Cam (#197): mode "setelah acara" tertutup sampai acara selesai / dibuka owner.
      .in(
        "source",
        guestPhotosVisible(ev)
          ? ["booth", "mingle", "stage", "guest"]
          : ["booth", "mingle", "stage"],
      );
    // Galeri publik: tanpa foto yang disembunyikan tamunya sendiri (klien tetap melihat semua, audit 27 Nov).
    return (withFavorites ? q : q.is("private_at", null))
      .order("started_at")
      .order("id")
      .range(from, to);
  });
  const started = new Map((sessions ?? []).map((s) => [s.id, s.started_at]));
  const meta = new Map((sessions ?? []).map((s) => [s.id, s]));
  const ids = [...started.keys()];
  const assets: { id: string; session_id: string; kind: string; idx: number; r2_key: string }[] =
    [];
  // 200 sesi per query (panjang URL `in`), tiap query diambil per halaman: 200 sesi × ±11 aset > 1000 baris.
  for (let i = 0; i < ids.length; i += 200)
    assets.push(
      ...(await allRows((from, to) =>
        db
          .from("assets")
          .select("id, session_id, kind, idx, r2_key")
          .eq("organization_id", ev.organization_id)
          .in("session_id", ids.slice(i, i + 200))
          .in("kind", [
            "strip_web",
            "thumb_strip",
            "original",
            "thumb_original",
            "animation",
            // Ucapan suara tamu hanya untuk klien, bukan galeri publik (audit 27 Nov: pesan pribadi ke pengantin).
            ...(withFavorites ? ["audio"] : []),
          ])
          .is("hidden_at", null)
          // Moderasi Guest Cam: hanya yang disetujui (booth/stage selalu null).
          .is("review_status", null)
          .order("id")
          .range(from, to),
      )),
    );
  const favs = withFavorites
    ? await allRows((from, to) =>
        db
          .from("favorites")
          .select("asset_id")
          .eq("event_id", ev.id)
          .order("asset_id")
          .range(from, to),
      )
    : [];
  const fav = new Set((favs ?? []).map((f) => f.asset_id));
  const byKey = new Map(assets.map((a) => [`${a.session_id}:${a.kind}:${a.idx}`, a]));
  const KIND = {
    strip_web: "strip",
    original: "original",
    animation: "animation",
    audio: "audio",
  } as const;
  const THUMB: Record<string, string> = { strip_web: "thumb_strip", original: "thumb_original" };
  const EXT: Record<string, string> = { animation: "gif", strip_web: "jpg", original: "jpg" };
  const SOURCE: Record<string, GalleryPhoto["source"]> = { stage: "stage", guest: "guest" };
  const photos = await Promise.all(
    assets
      .filter((a): a is typeof a & { kind: keyof typeof KIND } => a.kind in KIND)
      .map(async (a): Promise<GalleryPhoto> => {
        const thumb = byKey.get(`${a.session_id}:${THUMB[a.kind]}:${a.idx}`) ?? a;
        return {
          id: a.id,
          kind: KIND[a.kind],
          sessionId: a.session_id,
          idx: a.idx,
          hour: hourWib(started.get(a.session_id) ?? ev.event_date),
          source: SOURCE[meta.get(a.session_id)?.source ?? ""] ?? "booth",
          group:
            // Booth & Tetra Mingle: tanpa label rombongan.
            ["booth", "mingle"].includes(meta.get(a.session_id)?.source ?? "")
              ? null
              : (meta.get(a.session_id)?.group_name ??
                `Tamu · ${clockWib(started.get(a.session_id) ?? ev.event_date)}`),
          time: clockWib(started.get(a.session_id) ?? ev.event_date),
          thumb: await presignGet(key(thumb.r2_key), 6 * 3600),
          full: await presignGet(key(a.r2_key), 6 * 3600),
          download: await presignDownload(
            key(a.r2_key),
            `tetra-${a.session_id}-${KIND[a.kind]}-${a.idx}.${EXT[a.kind] ?? a.r2_key.split(".").pop()}`,
            6 * 3600,
          ),
          favorite: fav.has(a.id),
        };
      }),
  );
  photos.sort(
    (x, y) =>
      (started.get(x.sessionId) ?? "").localeCompare(started.get(y.sessionId) ?? "") ||
      x.id.localeCompare(y.id),
  );
  const branding = (ev.branding ?? {}) as { tagline?: string };
  const start = new Date(`${ev.event_date}T00:00:00+07:00`).getTime();
  // Kotak strip di galeri mengikuti bentuk desain (polaroid 3:4, strip 1:3), bukan selalu strip panjang.
  const { data: lay } = await db
    .from("events")
    .select("canvas:bundle->config->layout->canvas")
    .eq("id", ev.id)
    .maybeSingle();
  const canvas = (lay as { canvas?: { width?: number; height?: number } } | null)?.canvas;
  const pair = !!(ev.settings as { pairDifferent?: boolean } | null)?.pairDifferent;
  const stripRatio = pair
    ? 2 / 3
    : canvas?.width && canvas.height
      ? canvas.width / canvas.height
      : 1 / 3;
  return {
    state: "ok",
    eventId: ev.id,
    name: ev.name,
    tagline: branding.tagline ?? null,
    date: ev.event_date,
    location: ev.location,
    expiresAt: ev.client_expires_at,
    daysTotal: ev.client_expires_at
      ? Math.round((new Date(ev.client_expires_at).getTime() - start) / 86_400_000)
      : null,
    publicGallery: ev.public_gallery,
    stripRatio,
    photos,
  };
}
