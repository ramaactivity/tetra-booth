import { NextResponse } from "next/server";
import { DRIVE_SCOPE, DriveSpaceError, exchangeCode, readState, startBackup } from "@/lib/drive";
import { eventByClientToken } from "@/lib/gallery";

export const maxDuration = 60;

/**
 * Google mengembalikan klien ke sini sesudah login (#367). Hasil apa pun kembali ke galeri dengan `?drive=<hasil>`
 * supaya halaman bisa menjelaskannya; galat tidak ditelan diam-diam (dicatat di log).
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const token = readState(url.searchParams.get("state") ?? "");
  if (!token) return NextResponse.json({ error: "bad_state" }, { status: 400 });
  const back = (result: string) =>
    NextResponse.redirect(`${url.origin}/g/${encodeURIComponent(token)}?drive=${result}`);
  const code = url.searchParams.get("code");
  if (!code) return back("batal");
  const ev = await eventByClientToken(token);
  if (!ev) return back("gagal");
  try {
    const t = await exchangeCode(url.origin, code);
    // Layar izin Google punya kotak centang: klien bisa login tanpa memberi akses Drive.
    if (!t.scope.split(" ").includes(DRIVE_SCOPE)) return back("izin");
    await startBackup(ev, t);
    return back("mulai");
  } catch (e) {
    if (e instanceof DriveSpaceError) return back(`ruang&butuh=${e.need}&sisa=${e.free}`);
    console.error("drive callback", ev.id, e);
    return back("gagal");
  }
}
