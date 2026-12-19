"use server";
import { randomInt } from "node:crypto";
import { DeviceKind, emergencyPin, wibDay } from "@tetra/shared";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { promoteBoothRelease } from "@/lib/r2";
import { requireMember } from "@/lib/supabase/server";

const PAIR_MS = 10 * 60_000;
const newCode = () => String(randomInt(0, 1_000_000)).padStart(6, "0");
const DeviceId = z.uuid();
const Name = z.string().trim().min(1).max(60);

/** `ttlMs`: sisa umur kode; panel admin menghitung mundur dari jam browser (bebas selisih jam server). */
export type PairResult =
  | { id: string; name: string; code: string; ttlMs: number }
  | { error: string }
  | null;

/** Daftarkan booth baru → kode sambung 6 digit (FSD §1.2, desain E5). Owner/admin; RLS berlaku. */
export async function addDevice(_prev: PairResult, form: FormData): Promise<PairResult> {
  const { db, orgId } = await requireMember(["owner", "admin"]);
  const name = Name.safeParse(String(form.get("name") ?? "").slice(0, 60));
  if (!name.success) return { error: "Nama booth wajib diisi" };
  const kind = DeviceKind.catch("booth").parse(form.get("kind"));
  const { count } = await db
    .from("devices")
    .select("id", { count: "exact", head: true })
    .eq("organization_id", orgId);
  const code = newCode();
  const { data, error } = await db
    .from("devices")
    .insert({
      organization_id: orgId,
      name: name.data,
      kind,
      short_code: `${kind === "mingle" ? "M" : "B"}${String((count ?? 0) + 1).padStart(2, "0")}`,
      pairing_code: code,
      pairing_expires_at: new Date(Date.now() + PAIR_MS).toISOString(),
    })
    .select("id")
    .single();
  if (error) return { error: "Gagal menambah booth, coba lagi" };
  revalidatePath("/admin/devices");
  return { id: data.id, name: name.data, code, ttlMs: PAIR_MS };
}

/** Kode baru untuk booth yang sudah terdaftar: kode lama kedaluwarsa, ganti laptop, atau instal ulang. */
export async function newPairingCode(deviceId: string): Promise<PairResult> {
  const { db, orgId } = await requireMember(["owner", "admin"]);
  if (!DeviceId.safeParse(deviceId).success) return { error: "Booth tidak ditemukan" };
  const code = newCode();
  const { data, error } = await db
    .from("devices")
    .update({
      pairing_code: code,
      pairing_expires_at: new Date(Date.now() + PAIR_MS).toISOString(),
    })
    .eq("id", deviceId)
    .eq("organization_id", orgId)
    .is("revoked_at", null)
    .select("name")
    .maybeSingle();
  if (error || !data) return { error: "Gagal membuat kode, coba lagi" };
  return { id: deviceId, name: data.name, code, ttlMs: PAIR_MS };
}

/**
 * Sudah tersambung? Endpoint pair menghapus `pairing_code` dan memberi token dalam satu UPDATE,
 * jadi kode kosong + token ada = booth baru saja memakai kode (juga untuk sambung ulang).
 */
export async function pairStatus(deviceId: string): Promise<boolean> {
  const { db, orgId } = await requireMember(["owner", "admin"]);
  if (!DeviceId.safeParse(deviceId).success) return false;
  const { data } = await db
    .from("devices")
    .select("pairing_code, token_hash")
    .eq("id", deviceId)
    .eq("organization_id", orgId)
    .maybeSingle();
  return !!data && !data.pairing_code && !!data.token_hash;
}

/** Nonaktifkan booth: token dicabut, booth ditolak server sampai ditambahkan lagi sebagai booth baru. */
export async function revokeDevice(deviceId: string) {
  const { db, orgId } = await requireMember(["owner", "admin"]);
  if (!DeviceId.safeParse(deviceId).success) return;
  await db
    .from("devices")
    .update({ revoked_at: new Date().toISOString(), token_hash: null, pairing_code: null })
    .eq("id", deviceId)
    .eq("organization_id", orgId);
  revalidatePath("/admin/devices");
}

/**
 * Kode darurat PIN crew hari ini (crew lupa PIN di lokasi). Booth menghitung kode yang sama dari token-nya sendiri,
 * jadi jalan walau booth offline. Owner/admin; tiap kode yang dibuka tercatat di audit log.
 */
export async function emergencyCode(
  deviceId: string,
): Promise<{ code: string } | { error: string }> {
  const { db, orgId, user } = await requireMember(["owner", "admin"]);
  if (!DeviceId.safeParse(deviceId).success) return { error: "Booth tidak ditemukan" };
  const { data } = await db
    .from("devices")
    .select("token_hash")
    .eq("id", deviceId)
    .eq("organization_id", orgId)
    .is("revoked_at", null)
    .maybeSingle();
  if (!data?.token_hash) return { error: "Booth ini belum tersambung ke cloud" };
  await db.from("audit_logs").insert({
    organization_id: orgId,
    actor_user_id: user.id,
    action: "device.emergency_pin",
    target: deviceId,
  });
  return { code: await emergencyPin(data.token_hash, wibDay()) };
}

/** Rilis bertahap: booth pilot menerima rilis terbaru lebih dulu (owner/admin, tercatat di Riwayat). */
export async function setPilot(deviceId: string, on: boolean) {
  const { db, orgId, user } = await requireMember(["owner", "admin"]);
  if (!DeviceId.safeParse(deviceId).success) return;
  await db.from("devices").update({ pilot: on }).eq("id", deviceId).eq("organization_id", orgId);
  await db.from("audit_logs").insert({
    organization_id: orgId,
    actor_user_id: user.id,
    action: "device.pilot",
    target: deviceId,
    meta: { on },
  });
  revalidatePath("/admin/devices");
}

/** Rilis terbaru (sudah lolos di booth pilot) dibuka untuk semua booth. Hanya owner. */
export async function promoteRelease(): Promise<string | null> {
  const { db, orgId, user } = await requireMember(["owner"]);
  const version = await promoteBoothRelease();
  if (!version) return "Rilis terbaru tidak ditemukan";
  await db.from("audit_logs").insert({
    organization_id: orgId,
    actor_user_id: user.id,
    action: "release.general",
    target: version,
    meta: { version },
  });
  revalidatePath("/admin/devices");
  return null;
}

/**
 * Minta laporan dari jauh (#410): perangkat menjawab di heartbeat berikutnya (≤ 60 dtk) dengan status + log terakhir.
 * Tidak ada panggilan ke perangkat: server hanya menandai, perangkat yang bertanya. Owner/admin, sama dengan tombol
 * device lain (RLS devices: crew tidak boleh menulis).
 */
export async function requestReport(deviceId: string): Promise<string | null> {
  const { db, orgId } = await requireMember(["owner", "admin"]);
  if (!DeviceId.safeParse(deviceId).success) return "Perangkat tidak ditemukan";
  const { data, error } = await db
    .from("devices")
    .update({ report_requested_at: new Date().toISOString() })
    .eq("id", deviceId)
    .eq("organization_id", orgId)
    .select("id");
  if (error || !data?.length) return "Gagal meminta laporan, coba lagi";
  revalidatePath("/admin/devices");
  revalidatePath(`/admin/devices/${deviceId}/log`);
  return null;
}
