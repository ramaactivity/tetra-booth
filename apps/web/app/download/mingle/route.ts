import { mingleRelease, presignGet } from "@/lib/r2";

export const dynamic = "force-dynamic";

/** Link unduh APK Tetra Mingle untuk tablet baru: booth.tetraphoto.com/download/mingle → URL R2 bertanda tangan. */
export async function GET() {
  const r = await mingleRelease();
  if (!r) return new Response("APK belum tersedia", { status: 404 });
  return Response.redirect(await presignGet(r.key, 60 * 60), 302);
}
