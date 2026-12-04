import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { driveRunAll } from "@/lib/drive";

export const maxDuration = 60;

/**
 * Pengirim latar Simpan ke Drive (#370): cron hermes memanggil ini tiap menit dengan `Authorization: Bearer
 * DRIVE_RUN_SECRET`, supaya pengiriman jalan terus walau halaman galeri klien ditutup.
 */
export async function POST(req: Request) {
  const secret = process.env.DRIVE_RUN_SECRET;
  const got = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  if (!secret || got.length !== want.length || !timingSafeEqual(got, want))
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const jobs = await driveRunAll();
  return NextResponse.json({ jobs: jobs.length });
}
