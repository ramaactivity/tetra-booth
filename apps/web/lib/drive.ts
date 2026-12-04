import "./server-only";
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import { allRows } from "./all-rows";
import { clock } from "./guest";
import { getStream } from "./r2";
import { createServiceClient } from "./supabase/service";
import { clientAssets } from "./zip";

/**
 * Simpan galeri klien ke Google Drive milik klien (DECISIONS #367, tahap 1). Klien login Google (izin `drive.file`:
 * aplikasi hanya bisa mengisi folder yang dibuatnya sendiri), server membuat folder "Tetra – <acara>" lalu mengirim
 * foto sedikit demi sedikit lewat `driveStep`. Tahap 2 (#370): Google memberi refresh token (disimpan terenkripsi), dan
 * hermes memanggil /api/drive/run tiap menit → `driveRunAll`, jadi pengiriman jalan terus walau halaman ditutup.
 * Halaman galeri yang terbuka tetap ikut mengirim (lebih cepat); kunci `locked_until` mencegah dobel.
 */
export const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";
const STATE_TTL_MS = 15 * 60_000;
const PARALLEL = 4;

const env = (k: "GOOGLE_CLIENT_ID" | "GOOGLE_CLIENT_SECRET") => {
  const v = process.env[k];
  if (!v) throw new Error(`${k} belum diisi`);
  return v;
};
export const driveConfigured = () =>
  !!process.env.GOOGLE_CLIENT_ID && !!process.env.GOOGLE_CLIENT_SECRET;

const sign = (s: string) =>
  createHmac("sha256", env("GOOGLE_CLIENT_SECRET")).update(s).digest("base64url");

/** `state` OAuth = token galeri + batas waktu, ditandatangani supaya callback tidak bisa diarahkan ke galeri lain. */
export function signState(token: string, now = Date.now()) {
  const body = Buffer.from(JSON.stringify({ t: token, e: now + STATE_TTL_MS })).toString(
    "base64url",
  );
  return `${body}.${sign(body)}`;
}
export function readState(state: string, now = Date.now()): string | null {
  const [body, mac] = state.split(".");
  if (!body || !mac) return null;
  const want = Buffer.from(sign(body));
  const got = Buffer.from(mac);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  try {
    const { t, e } = JSON.parse(Buffer.from(body, "base64url").toString()) as {
      t?: unknown;
      e?: unknown;
    };
    return typeof t === "string" && typeof e === "number" && e > now ? t : null;
  } catch {
    return null;
  }
}

const redirectUri = (origin: string) => `${origin}/api/drive/callback`;

/** Refresh token disimpan terenkripsi (AES-256-GCM, kunci dari GOOGLE_CLIENT_SECRET) — bocor DB ≠ akses Drive klien. */
const key = () =>
  createHash("sha256")
    .update(`drive-rt:${env("GOOGLE_CLIENT_SECRET")}`)
    .digest();
export function seal(plain: string) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), body].map((b) => b.toString("base64url")).join(".");
}
export function unseal(sealed: string) {
  const [iv, tag, body] = sealed.split(".").map((p) => Buffer.from(p, "base64url"));
  if (!iv || !tag || !body) throw new Error("refresh token rusak");
  const d = createDecipheriv("aes-256-gcm", key(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(body), d.final()]).toString("utf8");
}

export function authUrl(origin: string, token: string) {
  const q = new URLSearchParams({
    client_id: env("GOOGLE_CLIENT_ID"),
    redirect_uri: redirectUri(origin),
    response_type: "code",
    scope: DRIVE_SCOPE,
    // offline + consent = Google selalu memberi refresh token (pengiriman lanjut walau halaman ditutup).
    access_type: "offline",
    include_granted_scopes: "true",
    prompt: "consent select_account",
    state: signState(token),
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
}

export async function exchangeCode(origin: string, code: string) {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: env("GOOGLE_CLIENT_ID"),
      client_secret: env("GOOGLE_CLIENT_SECRET"),
      redirect_uri: redirectUri(origin),
      grant_type: "authorization_code",
    }),
  });
  if (!res.ok) throw new DriveError(res.status, await res.text());
  return (await res.json()) as GoogleToken & { scope: string };
}
type GoogleToken = { access_token: string; expires_in: number; refresh_token?: string };

/** Token akses baru dari refresh token. `invalid_grant` (klien mencabut izin / token kedaluwarsa) → DriveError 400. */
async function refreshAccess(refresh: string) {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      refresh_token: refresh,
      client_id: env("GOOGLE_CLIENT_ID"),
      client_secret: env("GOOGLE_CLIENT_SECRET"),
      grant_type: "refresh_token",
    }),
  });
  if (!res.ok) throw new DriveError(res.status, await res.text());
  return (await res.json()) as GoogleToken;
}

export class DriveError extends Error {
  constructor(
    readonly status: number,
    readonly body: string,
  ) {
    super(`drive ${status}: ${body.slice(0, 300)}`);
  }
}

async function drive(access: string, url: string, init: RequestInit = {}) {
  const res = await fetch(url, {
    ...init,
    headers: { authorization: `Bearer ${access}`, ...init.headers },
  });
  if (!res.ok) throw new DriveError(res.status, await res.text());
  return res;
}

export async function createFolder(access: string, name: string, parent?: string) {
  const res = await drive(
    access,
    "https://www.googleapis.com/drive/v3/files?fields=id,webViewLink",
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name,
        mimeType: "application/vnd.google-apps.folder",
        ...(parent && { parents: [parent] }),
      }),
    },
  );
  return (await res.json()) as { id: string; webViewLink: string };
}

/**
 * Sisa ruang Drive klien dalam byte, atau null kalau tanpa batas / tidak terbaca. Gagal membaca = jangan menghalangi
 * pengiriman (fail-open + log): kalau ternyata penuh, langkah kirim tetap berhenti dengan `drive_full`.
 */
async function driveFree(access: string) {
  try {
    const res = await drive(
      access,
      "https://www.googleapis.com/drive/v3/about?fields=storageQuota",
    );
    const q = ((await res.json()) as { storageQuota?: { limit?: string; usage?: string } })
      .storageQuota;
    return q?.limit ? Number(q.limit) - Number(q.usage ?? 0) : null;
  } catch (e) {
    console.error("drive about", e);
    return null;
  }
}

/** Ruang Drive klien tidak cukup untuk seluruh galeri — dicek sebelum folder dibuat. */
export class DriveSpaceError extends Error {
  constructor(
    readonly need: number,
    readonly free: number,
  ) {
    super(`drive_space need=${need} free=${free}`);
  }
}

/** Cabut izin Drive di Google (refresh/access token); gagal dicabut cukup dicatat. */
const revoke = (token: string) =>
  fetch("https://oauth2.googleapis.com/revoke", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ token }),
  }).catch((e) => console.error("drive revoke", e));

/**
 * Folder "siapa pun dengan link bisa melihat" (#371): QR di cetakan & tombol owner tetap bisa membuka foto setelah
 * galeri berakhir. Subfolder & file mewarisi izin ini. Klien diberi tahu di tombol Simpan ke Drive.
 */
async function share(access: string, folderId: string) {
  await drive(access, `https://www.googleapis.com/drive/v3/files/${folderId}/permissions`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ role: "reader", type: "anyone" }),
  });
}

/** Unggah resumable (aman untuk file > 5 MB): minta alamat unggah, lalu kirim isi file sekali jalan. */
async function upload(
  access: string,
  parent: string,
  name: string,
  mime: string,
  bytes: ArrayBuffer,
) {
  const init = await drive(
    access,
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id",
    {
      method: "POST",
      headers: { "content-type": "application/json; charset=UTF-8", "x-upload-content-type": mime },
      body: JSON.stringify({ name, parents: [parent] }),
    },
  );
  const at = init.headers.get("location");
  if (!at) throw new DriveError(500, "no upload location");
  const res = await drive(access, at, {
    method: "PUT",
    headers: { "content-type": mime },
    body: bytes,
  });
  return ((await res.json()) as { id: string }).id;
}

type Folder = "Foto" | "Cetakan" | "Animasi" | "Photo Stage";
export type DriveItem = {
  r2Key: string;
  folder: Folder;
  name: string;
  mime: string;
  sessionId: string;
  /** Ukuran di R2 (kolom `assets.bytes`), untuk cek sisa ruang Drive sebelum mulai. */
  bytes: number;
};
type AssetRow = {
  kind: string;
  idx: number;
  r2_key: string;
  id: string;
  bytes?: number | null;
  sessions: { id: string; started_at: string; source: string; group_name: string | null };
};

/**
 * Urutan file tetap (sesi menurut jam, lalu jenis, lalu nomor foto) — `drive_backups.done` adalah posisi di daftar
 * ini, jadi pengiriman bisa dilanjutkan dari file terakhir. Nama file diawali nomor sesi supaya urut di Drive.
 * Guest Cam & ucapan suara belum ikut (tahap 1).
 */
export function driveItems(rows: AssetRow[]): DriveItem[] {
  const ORDER: Record<string, number> = { original: 0, strip_web: 1, animation: 2 };
  const sorted = rows
    .filter((a) => (a.sessions.source === "stage" ? a.kind === "original" : a.kind in ORDER))
    .sort(
      (a, b) =>
        a.sessions.started_at.localeCompare(b.sessions.started_at) ||
        a.sessions.id.localeCompare(b.sessions.id) ||
        (ORDER[a.kind] ?? 9) - (ORDER[b.kind] ?? 9) ||
        a.idx - b.idx ||
        a.id.localeCompare(b.id),
    );
  const nth = new Map<string, number>();
  const count = { booth: 0, stage: 0 };
  const no = (s: AssetRow["sessions"]) => {
    const lane = s.source === "stage" ? "stage" : "booth";
    if (!nth.has(s.id)) nth.set(s.id, ++count[lane]);
    return String(nth.get(s.id)).padStart(3, "0");
  };
  return sorted.map((a) => {
    const s = a.sessions;
    const r2Key = a.r2_key.split("#")[0] ?? a.r2_key;
    const sessionId = s.id;
    const bytes = a.bytes ?? 0;
    if (s.source === "stage")
      return {
        r2Key,
        sessionId,
        bytes,
        folder: "Photo Stage",
        name: `${no(s)} - ${(s.group_name ?? "Tamu").replace(/[\\/:*?"<>|]+/g, "").slice(0, 60)} - ${a.idx}.jpg`,
        mime: "image/jpeg",
      };
    const head = `${no(s)} - ${clock(s.started_at)}`;
    if (a.kind === "animation")
      return {
        r2Key,
        sessionId,
        bytes,
        folder: "Animasi",
        name: `${head} - animasi.gif`,
        mime: "image/gif",
      };
    if (a.kind === "strip_web")
      return {
        r2Key,
        sessionId,
        bytes,
        folder: "Cetakan",
        name: `${head} - cetakan${a.idx > 1 ? ` ${a.idx}` : ""}.jpg`,
        mime: "image/jpeg",
      };
    return {
      r2Key,
      sessionId,
      bytes,
      folder: "Foto",
      name: `${head} - foto ${a.idx}.jpg`,
      mime: "image/jpeg",
    };
  });
}

type Ev = { id: string; organization_id: string };
export async function loadDriveItems(ev: Ev) {
  const db = createServiceClient();
  const rows = await allRows((from, to) =>
    clientAssets(db, ev, ["original", "strip_web", "animation"])
      .in("sessions.source", ["booth", "mingle", "stage"])
      .order("id")
      .range(from, to),
  );
  return driveItems(rows as AssetRow[]);
}

/** Yang boleh dilihat halaman galeri (tanpa token Google). */
export type DriveView = {
  status: "running" | "done" | "failed";
  done: number;
  total: number;
  folderUrl: string;
  error: string | null;
  /** Jalan terus walau halaman ditutup (ada refresh token). */
  background: boolean;
};
type Job = {
  id: string;
  status: string;
  error: string | null;
  folder_id: string;
  folder_url: string;
  folders: unknown;
  files: unknown;
  access_token: string | null;
  token_expires_at: string | null;
  refresh_token: string | null;
  total: number;
  done: number;
};
const view = (j: Job): DriveView => ({
  status: j.status as DriveView["status"],
  done: j.done,
  total: j.total,
  folderUrl: j.folder_url,
  error: j.error,
  background: !!j.refresh_token,
});

async function latestJob(eventId: string) {
  const { data, error } = await createServiceClient()
    .from("drive_backups")
    .select(
      "id, status, error, folder_id, folder_url, folders, files, access_token, token_expires_at, refresh_token, total, done",
    )
    .eq("event_id", eventId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data as Job | null;
}

export async function driveStatus(eventId: string): Promise<DriveView | null> {
  const j = await latestJob(eventId);
  return j && view(j);
}

/**
 * Sesudah klien mengizinkan: lanjutkan pengiriman yang terhenti karena token habis (folder sama), atau buat folder
 * baru. Pengiriman yang sudah selesai tidak diulang kecuali klien menekan tombol lagi (folder baru).
 */
export async function startBackup(ev: Ev & { name: string }, t: GoogleToken) {
  const db = createServiceClient();
  const access = t.access_token;
  const expires = new Date(Date.now() + t.expires_in * 1000).toISOString();
  const refresh_token = t.refresh_token ? seal(t.refresh_token) : null;
  const last = await latestJob(ev.id);
  if (last && (last.status === "running" || last.error === "token_expired")) {
    await share(access, last.folder_id);
    const { error } = await db
      .from("drive_backups")
      .update({
        status: "running",
        error: null,
        access_token: access,
        token_expires_at: expires,
        refresh_token,
        shared_at: new Date().toISOString(),
        locked_until: null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", last.id);
    if (error) throw error;
    return;
  }
  // Cek ruang dulu (Rama 4 Des): tidak muat → tanpa folder setengah jadi, izin dicabut, klien bisa pilih akun lain.
  const items = await loadDriveItems(ev);
  const need = items.reduce((sum, i) => sum + i.bytes, 0);
  const free = await driveFree(access);
  if (free !== null && free < need) {
    await revoke(t.refresh_token ?? access);
    throw new DriveSpaceError(need, free);
  }
  const folder = await createFolder(access, `Tetra – ${ev.name}`.slice(0, 200));
  await share(access, folder.id);
  const total = items.length;
  const { error } = await db.from("drive_backups").insert({
    organization_id: ev.organization_id,
    event_id: ev.id,
    folder_id: folder.id,
    folder_url: folder.webViewLink,
    access_token: access,
    token_expires_at: expires,
    refresh_token,
    shared_at: new Date().toISOString(),
    total,
  });
  if (error) throw error;
}

/** Galat Google → status akhir yang dimengerti halaman galeri; galat lain (jaringan, 5xx) dicoba lagi. */
function fatal(e: unknown): string | null {
  if (!(e instanceof DriveError)) return null;
  if (e.status === 401) return "token_expired";
  if (e.status === 403 && /storageQuotaExceeded|quotaExceeded/.test(e.body)) return "drive_full";
  if (e.status === 403 && /insufficient|PERMISSION_DENIED|forbidden/i.test(e.body))
    return "no_permission";
  if (e.status === 404) return "folder_missing";
  return null;
}

/**
 * Kirim file berikutnya selama `budgetMs`, lalu kembalikan progres. Dipanggil berulang oleh halaman galeri; kunci
 * `locked_until` mencegah dua tab mengirim file yang sama. Objek R2 yang hilang dilewati (sama dengan ZIP).
 */
export async function driveStep(ev: Ev, budgetMs = 40_000): Promise<DriveView | null> {
  const db = createServiceClient();
  const job = await latestJob(ev.id);
  if (job?.status !== "running") return job && view(job);
  const now = new Date();
  const { data: claimed, error: claimErr } = await db
    .from("drive_backups")
    .update({ locked_until: new Date(now.getTime() + budgetMs + 20_000).toISOString() })
    .eq("id", job.id)
    .eq("status", "running")
    .or(`locked_until.is.null,locked_until.lt.${now.toISOString()}`)
    .select("id")
    .maybeSingle();
  if (claimErr) throw claimErr;
  if (!claimed) return view(job); // tab/panggilan lain sedang mengirim
  const save = async (patch: Record<string, unknown>) => {
    const { error } = await db
      .from("drive_backups")
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq("id", job.id);
    if (error) throw error;
  };
  const finish = async (status: "done" | "failed", error: string | null) => {
    await save({
      status,
      error,
      access_token: null,
      token_expires_at: null,
      refresh_token: null,
      locked_until: null,
    });
    // Izin Drive tidak dibutuhkan lagi: cabut di Google (gagal dicabut = tidak apa-apa, token tetap dihapus di sini).
    const rt = job.refresh_token;
    if (rt)
      await Promise.resolve()
        .then(() => revoke(unseal(rt)))
        .catch((e) => console.error("drive revoke", job.id, e));
    return view({ ...job, status, error, refresh_token: null });
  };
  let access = job.access_token;
  // Token akses harus masih berlaku sepanjang langkah ini (+ cadangan); kalau tidak, perbarui pakai refresh token.
  if (
    !access ||
    !job.token_expires_at ||
    new Date(job.token_expires_at).getTime() < now.getTime() + budgetMs + 120_000
  ) {
    if (!job.refresh_token) return finish("failed", "token_expired");
    try {
      const t = await refreshAccess(unseal(job.refresh_token));
      access = t.access_token;
      await save({
        access_token: access,
        token_expires_at: new Date(Date.now() + t.expires_in * 1000).toISOString(),
      });
    } catch (e) {
      console.error("drive refresh", job.id, e);
      if (e instanceof DriveError && e.status >= 400 && e.status < 500)
        return finish("failed", "token_expired");
      await save({ locked_until: null });
      return { ...view(job), error: "retry" };
    }
  }
  const token = access;

  const items = await loadDriveItems(ev);
  const folders = { ...(job.folders as Record<string, string>) };
  // Satu file per sesi untuk scan QR setelah galeri berakhir: cetakan, atau foto pertama kalau tanpa cetakan.
  const files = { ...(job.files as Record<string, string>) };
  let done = job.done;
  const t0 = Date.now();
  try {
    const send = async (it: DriveItem) => {
      const stream = await getStream(it.r2Key).catch((e: { name?: string }) => {
        if (e?.name === "NoSuchKey") return null;
        throw e;
      });
      if (!stream) return;
      const id = await upload(
        token,
        folders[it.folder] as string,
        it.name,
        it.mime,
        await new Response(stream).arrayBuffer(),
      );
      if (it.folder === "Cetakan" || !files[it.sessionId]) files[it.sessionId] = id;
    };
    while (done < items.length && Date.now() - t0 < budgetMs) {
      // 4 file sekaligus (±4 dtk per file kalau berurutan, uji 4 Des). Subfolder dibuat dulu, berurutan.
      const batch = items.slice(done, done + PARALLEL);
      for (const it of batch)
        if (!folders[it.folder]) {
          folders[it.folder] = (await createFolder(token, it.folder, job.folder_id)).id;
          await save({ folders });
        }
      const res = await Promise.allSettled(batch.map(send));
      // Maju sejauh file yang berhasil berurutan; file sesudah yang gagal dikirim ulang nanti.
      // ponytail: file yang sukses sesudah yang gagal bisa terkirim dua kali (jarang; hanya saat galat).
      const ok = res.findIndex((r) => r.status === "rejected");
      done += ok === -1 ? batch.length : ok;
      await save({ done, total: items.length, files });
      const failed = res.find((r): r is PromiseRejectedResult => r.status === "rejected");
      if (failed) throw failed.reason;
    }
  } catch (e) {
    const code = fatal(e);
    console.error("drive step", job.id, e);
    // 401 padahal ada refresh token = token akses ditolak lebih awal; langkah berikutnya memperbaruinya.
    if (code === "token_expired" && job.refresh_token) {
      await save({ done, token_expires_at: null, locked_until: null });
      return { ...view(job), done, total: items.length, error: "retry" };
    }
    if (code) return finish("failed", code);
    await save({ locked_until: null });
    return { ...view(job), done, total: items.length, error: "retry" };
  }
  if (done >= items.length)
    return finish("done", null).then((v) => ({ ...v, done, total: items.length }));
  await save({ locked_until: null });
  return { ...view(job), done, total: items.length };
}

/**
 * Pengirim latar (#370): dipanggil hermes tiap menit lewat /api/drive/run. Semua pengiriman yang punya refresh token
 * dan tidak sedang dikunci tab lain dijalankan bersamaan selama `budgetMs`. Satu acara gagal tidak menghentikan lainnya.
 */
export async function driveRunAll(budgetMs = 45_000) {
  const { data, error } = await createServiceClient()
    .from("drive_backups")
    .select("event_id, organization_id")
    .eq("status", "running")
    .not("refresh_token", "is", null)
    .or(`locked_until.is.null,locked_until.lt.${new Date().toISOString()}`)
    .limit(10);
  if (error) throw error;
  const res = await Promise.allSettled(
    (data ?? []).map((j) =>
      driveStep({ id: j.event_id, organization_id: j.organization_id }, budgetMs),
    ),
  );
  for (const r of res) if (r.status === "rejected") console.error("drive run", r.reason);
  return res.map((r) => (r.status === "fulfilled" ? r.value : { error: String(r.reason) }));
}
