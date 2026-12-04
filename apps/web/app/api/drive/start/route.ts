import { NextResponse } from "next/server";
import { authUrl, driveConfigured } from "@/lib/drive";
import { eventByClientToken } from "@/lib/gallery";

/** Tombol "Simpan ke Drive" (#367): arahkan klien ke login Google untuk galeri ini. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const token = url.searchParams.get("token") ?? "";
  const ev = driveConfigured() ? await eventByClientToken(token) : null;
  if (!ev) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return NextResponse.redirect(authUrl(url.origin, token));
}
