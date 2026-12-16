import { kv } from "@tetra/platform-capacitor";
import { z } from "zod";
import { Look } from "./sticker";

/**
 * Timer acara di tablet (Backstage, DECISIONS #357, pola booth): idle → waiting (crew pilih Mulai acara) → running
 * (tamu pertama berfoto) ⇄ paused → finished (Selesai acara). Disimpan per acara di tablet, jalan tanpa internet.
 */
export const Run = z.object({
  state: z.enum(["idle", "waiting", "running", "paused", "finished"]).default("idle"),
  startedAt: z.string().optional(),
  endedAt: z.string().optional(),
  pausedAt: z.string().optional(),
  pausedMs: z.number().default(0),
  /** Item serah terima yang ditandai crew sendiri di rekap. */
  ticks: z.record(z.string(), z.string()).default({}),
});
export type Run = z.infer<typeof Run>;

const runKey = (eventId: string) => `run:${eventId}`;

export async function loadRun(eventId: string): Promise<Run> {
  const raw = await kv.get(runKey(eventId));
  const r = Run.safeParse(raw ? JSON.parse(raw) : {});
  return r.success ? r.data : Run.parse({});
}

export const saveRun = (eventId: string, r: Run) => kv.set(runKey(eventId), JSON.stringify(r));

/** Lama acara berjalan dalam ms (jeda tidak dihitung); belum mulai = 0. */
export function runMs(r: Run, now = Date.now()): number {
  if (!r.startedAt) return 0;
  const end = r.endedAt ? Date.parse(r.endedAt) : r.pausedAt ? Date.parse(r.pausedAt) : now;
  return Math.max(0, end - Date.parse(r.startedAt) - r.pausedMs);
}

/** Langkah berikut timer saat sesi tamu (bukan tes) tersimpan: menunggu / belum dimulai → berjalan. */
export function onGuestSession(r: Run, at: string): Run | null {
  if (r.state === "waiting" || r.state === "idle") return { ...r, state: "running", startedAt: at };
  return null;
}

export const pause = (r: Run, at: string): Run => ({ ...r, state: "paused", pausedAt: at });

export function resume(r: Run, at: string): Run {
  // Jeda, atau jarak antara Selesai acara dan Lanjutkan acara, tidak dihitung sebagai waktu acara.
  const from = r.pausedAt ?? r.endedAt;
  const extra = from ? Date.parse(at) - Date.parse(from) : 0;
  const { pausedAt: _p, endedAt: _e, ...rest } = r;
  return { ...rest, state: r.startedAt ? "running" : "waiting", pausedMs: r.pausedMs + extra };
}

export function finish(r: Run, at: string): Run {
  const paused = r.pausedAt ? Date.parse(at) - Date.parse(r.pausedAt) : 0;
  const { pausedAt: _p, ...rest } = r;
  return { ...rest, state: "finished", endedAt: at, pausedMs: r.pausedMs + paused };
}

/**
 * Setelan acara yang diubah crew di tablet ini (Backstage → Acara, pola event-override booth). Kosong = ikut dashboard.
 */
export const Overrides = z.object({
  /**
   * Cara pakai tablet di acara ini: `mingle` = fotografer keliling (bawaan), `event` = tablet diam di tiang dan
   * dioperasikan crew, alur sama dengan mode Event Tetra Booth desktop (pilih lembar − n +, Cetak & selesai). Cetak
   * tetap lewat laptop printer: tablet tidak bisa langsung ke DNP.
   */
  mode: z.enum(["mingle", "event"]).optional(),
  /** Mode Event: batas lembar sekali cetak (dashboard `maxPrints`, sama dengan booth). */
  maxPrints: z.number().int().min(1).max(10).optional(),
  resultSec: z.number().int().min(10).max(120).optional(),
  retakeMax: z.number().int().min(0).max(5).optional(),
  print: z.boolean().optional(),
  autoPrint: z.boolean().optional(),
  mirrorSec: z.number().int().min(0).max(30).optional(),
  countdownSec: z.number().int().min(1).max(10).optional(),
  countdownSound: z.boolean().optional(),
  /** Mode portrait (#353, M19): tablet & kamera tegak. */
  orientation: z.enum(["landscape", "portrait"]).optional(),
  /**
   * Putaran gambar kamera di mode portrait (derajat searah jarum jam). Live view dari kamera yang diputar tetap
   * mendatar; arah putarnya tergantung cara crew memasang kamera, jadi dipilih di Backstage → Kamera.
   */
  camRotate: z.union([z.literal(90), z.literal(270)]).optional(),
  /** Teks acara di layar foto (Backstage → Tampilan, M17); tidak ada padanannya di dashboard. */
  look: Look.optional(),
});
export type Overrides = z.infer<typeof Overrides>;

const ovKey = (eventId: string) => `override:${eventId}`;

export async function loadOverrides(eventId: string): Promise<Overrides> {
  const raw = await kv.get(ovKey(eventId));
  const o = Overrides.safeParse(raw ? JSON.parse(raw) : {});
  const out = o.success ? o.data : {};
  // Sakelar cetak versi B1 disimpan terpisah (`print:{id}`): dibaca sekali supaya pilihan crew tidak hilang.
  if (out.print === undefined) {
    const legacy = await kv.get(`print:${eventId}`);
    if (legacy) out.print = legacy === "on";
  }
  return out;
}

export async function saveOverrides(eventId: string, o: Overrides) {
  await kv.set(ovKey(eventId), JSON.stringify(o));
  await kv.remove(`print:${eventId}`);
}
