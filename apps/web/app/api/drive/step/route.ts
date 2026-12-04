import { NextResponse } from "next/server";
import { rateOk } from "@/lib/booth";
import { driveStatus, driveStep } from "@/lib/drive";
import { eventByClientToken } from "@/lib/gallery";

export const maxDuration = 60;

/**
 * Dipanggil berulang oleh galeri klien selama pengiriman ke Drive berjalan (#367): kirim file berikutnya ±40 dtk,
 * lalu kembalikan progres. `?peek=1` hanya membaca progres (tab lain sedang mengirim).
 */
export async function POST(req: Request) {
  const url = new URL(req.url);
  const ev = await eventByClientToken(url.searchParams.get("token") ?? "");
  if (!ev) return NextResponse.json({ error: "not_found" }, { status: 404 });
  if (!(await rateOk(`drive:${ev.id}`, 60, 40)))
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  const v = url.searchParams.get("peek") ? await driveStatus(ev.id) : await driveStep(ev);
  return NextResponse.json(v ?? { status: "none" });
}
