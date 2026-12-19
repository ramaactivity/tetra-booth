import type { Json } from "@tetra/db";
import { HeartbeatRequest, type HeartbeatResponse } from "@tetra/shared";
import { apiError, authDevice, parseBody } from "@/lib/booth";
import { createServiceClient } from "@/lib/supabase/service";

/** Log perangkat disimpan 7 hari (#410): cukup untuk menelusuri masalah acara akhir pekan, ringan untuk kuota. */
const LOG_KEEP_MS = 7 * 86_400_000;

/**
 * Status booth/tablet tiap 60 detik saat online (TSD §10) → devices.status (BoothStatus tervalidasi) & last_seen_at.
 * Laporan jarak jauh (#410) menumpang di sini, tanpa panggilan baru: jawaban `report: true` = admin meminta laporan,
 * perangkat lalu mengirim heartbeat berisi `logs.kind = "report"`; error serius ikut sebagai `logs.kind = "error"`.
 */
export async function POST(req: Request) {
  const device = await authDevice(req);
  if (!device) return apiError("unauthorized", 401);
  const body = await parseBody(req, HeartbeatRequest);
  if (!body) return apiError("bad_request", 400);
  const db = createServiceClient();
  const logs = body.logs;
  // Laporan selalu disimpan (log kosong pun jawaban); error hanya kalau ada isinya.
  let reported = false;
  if (logs && (logs.kind === "report" || logs.lines.length)) {
    const { error } = await db.from("device_logs").insert({
      organization_id: device.organizationId,
      device_id: device.id,
      kind: logs.kind,
      lines: logs.lines,
      app_version: body.appVersion,
    });
    if (error) console.error(`[heartbeat] log ${device.id} gagal disimpan: ${error.message}`);
    else {
      reported = logs.kind === "report";
      await db
        .from("device_logs")
        .delete()
        .eq("device_id", device.id)
        .lt("created_at", new Date(Date.now() - LOG_KEEP_MS).toISOString());
    }
  }
  const { data, error } = await db
    .from("devices")
    .update({
      app_version: body.appVersion,
      screen_width: body.screen?.width ?? null,
      screen_height: body.screen?.height ?? null,
      status: body.status as { [k: string]: Json },
      last_seen_at: new Date().toISOString(),
      // Permintaan dianggap terjawab hanya kalau lognya benar-benar tersimpan; gagal = diminta lagi putaran berikutnya.
      ...(reported ? { report_requested_at: null } : {}),
    })
    .eq("id", device.id)
    .eq("organization_id", device.organizationId)
    .select("report_requested_at")
    .maybeSingle();
  if (error) return apiError("server_error", 500);
  return Response.json({
    ok: true,
    report: !!data?.report_requested_at,
  } satisfies HeartbeatResponse);
}
