import "./server-only";
import { createHash } from "node:crypto";
import { type AssetKindName, assetFile, type BoothApiError } from "@tetra/shared";
import type { ZodType } from "zod";
import { createServiceClient } from "@/lib/supabase/service";

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export const apiError = (error: BoothApiError, status: number) =>
  Response.json({ error }, { status });

/** Body JSON tervalidasi, atau `null` kalau bukan JSON / tidak cocok skema. */
export async function parseBody<T>(req: Request, schema: ZodType<T>): Promise<T | null> {
  const body: unknown = await req.json().catch(() => undefined);
  const r = schema.safeParse(body);
  return r.success ? r.data : null;
}

export type Device = { id: string; organizationId: string; name: string };

/** `Authorization: Bearer {deviceToken}` → device yang belum dicabut, atau `null`. */
export async function authDevice(req: Request): Promise<Device | null> {
  const token = /^Bearer (\S{40,})$/.exec(req.headers.get("authorization") ?? "")?.[1];
  if (!token) return null;
  const { data } = await createServiceClient()
    .from("devices")
    .select("id, organization_id, name")
    .eq("token_hash", sha256(token))
    .is("revoked_at", null)
    .maybeSingle();
  return data ? { id: data.id, organizationId: data.organization_id, name: data.name } : null;
}

/**
 * Event yang boleh dipakai device ini (DECISIONS #127): satu organisasi, tidak diarsip, dan `all_devices`
 * (bawaan) atau device ditugaskan di event_devices. `eventId` kosong = semua event yang boleh.
 */
export async function deviceEvents(
  device: Device,
  opts: {
    eventId?: string;
    /** Sesi yang dipotret offline tetap boleh terkirim walau event diarsip setelahnya (sync idempotent). */
    includeArchived?: boolean;
    /** Hanya event yang sudah punya bundle (daftar event booth). */
    bundled?: boolean;
  } = {},
) {
  const db = createServiceClient();
  // Kolom ringan saja (bundle JSON diambil terpisah oleh route bundle), dipakai tiap polling booth.
  let q = db
    .from("events")
    .select(
      "id, name, mode, settings, bundle_version, all_devices, event_devices(device_id), event_date, location, scheduled_start, scheduled_end",
    )
    .eq("organization_id", device.organizationId);
  if (!opts.includeArchived) q = q.neq("status", "archived");
  if (opts.bundled) q = q.not("bundle", "is", null);
  if (opts.eventId) q = q.eq("id", opts.eventId);
  const { data, error } = await q;
  if (error) throw error;
  return data.filter(
    (e) => e.all_devices || e.event_devices.some((d) => d.device_id === device.id),
  );
}

/**
 * Booth boleh melapor timer/ukuran & membagikan galeri event ini (#170): event ditugaskan ke booth ini, atau booth
 * ini sudah mengunggah sesi event tersebut (penugasan dipindah ke booth lain, tapi booth ini yang memotret dan masih
 * menyimpan bundle-nya). Arsip tetap boleh (sesi offline terkirim belakangan).
 */
export async function deviceMayUseEvent(device: Device, eventId: string): Promise<boolean> {
  if ((await deviceEvents(device, { eventId, includeArchived: true }).catch(() => [])).length)
    return true;
  const { count } = await createServiceClient()
    .from("sessions")
    .select("id", { count: "exact", head: true })
    .eq("event_id", eventId)
    .eq("device_id", device.id)
    .eq("organization_id", device.organizationId);
  return !!count;
}

/** IP klien untuk rate limit (Vercel mengisi x-forwarded-for). */
export const clientIp = (req: Request) =>
  req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";

/** true = masih boleh (fungsi Postgres `rate_hit`, jendela tetap). Gagal cek → izinkan, jangan blokir booth. */
export async function rateOk(key: string, windowSec: number, max: number): Promise<boolean> {
  const { data, error } = await createServiceClient().rpc("rate_hit", {
    k: key,
    window_s: windowSec,
    max_hits: max,
  });
  return error ? true : data !== false;
}

/** Sesi milik device ini (dan organisasinya), atau `null`. */
export async function deviceSession(device: Device, id: string) {
  const { data } = await createServiceClient()
    .from("sessions")
    .select("id, event_id, asset_count")
    .eq("id", id)
    .eq("device_id", device.id)
    .eq("organization_id", device.organizationId)
    .maybeSingle();
  return data;
}

/** Key R2 aset sesi (TSD §4.2): `{org}/{event}/sessions/{id}/{kind}_{idx}.jpg`. */
export const sessionAssetKey = (
  device: Device,
  eventId: string,
  sessionId: string,
  kind: AssetKindName,
  idx: number,
) =>
  `${device.organizationId}/${eventId}/sessions/${sessionId}/${kind}_${idx}.${assetFile(kind).ext}`;
