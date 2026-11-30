import type { MingleUpdateResponse } from "@tetra/shared";
import { apiError, authDevice } from "@/lib/booth";
import { mingleRelease, presignGet } from "@/lib/r2";

/** Versi APK Tetra Mingle terbaru + URL unduh bertanda tangan (mode crew "Periksa pembaruan", DECISIONS #348). */
export async function GET(req: Request) {
  if (!(await authDevice(req))) return apiError("unauthorized", 401);
  const r = await mingleRelease();
  if (!r) return apiError("not_found", 404);
  const body: MingleUpdateResponse = { ...r, url: await presignGet(r.key, 2 * 60 * 60) };
  return Response.json(body);
}
