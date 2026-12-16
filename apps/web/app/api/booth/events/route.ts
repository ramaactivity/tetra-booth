import { type BoothEventsResponse, hhmm } from "@tetra/shared";
import { apiError, authDevice, deviceEvents } from "@/lib/booth";

/** Event untuk device ini (semua booth atau ditugaskan, #127) yang sudah punya bundle (TSD §4.1). */
export async function GET(req: Request) {
  const device = await authDevice(req);
  if (!device) return apiError("unauthorized", 401);
  const events = await deviceEvents(device, { bundled: true }).catch(() => null);
  if (!events) return apiError("server_error", 500);
  return Response.json({
    events: events.map((e) => {
      const start = hhmm(e.scheduled_start);
      const end = hhmm(e.scheduled_end);
      return {
        id: e.id,
        name: e.name,
        bundleVersion: e.bundle_version,
        date: e.event_date,
        ...(start && { start }),
        ...(end && { end }),
        ...(e.location && { location: e.location }),
      };
    }),
    device: { name: device.name },
  } satisfies BoothEventsResponse);
}
