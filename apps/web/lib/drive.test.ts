import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("./supabase/service", () => ({ createServiceClient: () => ({}) }));
vi.mock("./r2", () => ({ getStream: async () => null }));
vi.mock("./zip", () => ({ clientAssets: () => null }));
// guest.ts memakai paket server-only (tidak bisa dimuat Vitest); jam WIB sama dengan clock() aslinya.
vi.mock("./guest", () => ({
  clock: (ts: string) =>
    new Intl.DateTimeFormat("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Asia/Jakarta",
    }).format(new Date(ts)),
}));

let drive: typeof import("./drive");
beforeAll(async () => {
  process.env.GOOGLE_CLIENT_ID = "id";
  process.env.GOOGLE_CLIENT_SECRET = "rahasia";
  drive = await import("./drive");
});

describe("state OAuth", () => {
  it("menerima state asli, menolak yang diubah atau kedaluwarsa", () => {
    const s = drive.signState("acara-abc123", 1_000);
    expect(drive.readState(s, 2_000)).toBe("acara-abc123");
    const [body, mac] = s.split(".");
    const forged = `${Buffer.from(JSON.stringify({ t: "galeri-lain", e: 9e15 })).toString("base64url")}.${mac}`;
    expect(drive.readState(forged, 2_000)).toBeNull();
    expect(drive.readState(`${body}.x${mac?.slice(1)}`, 2_000)).toBeNull();
    expect(drive.readState(s, 1_000 + 16 * 60_000)).toBeNull();
  });
});

describe("refresh token terenkripsi", () => {
  it("bisa dibuka lagi, beda tiap kali, dan menolak yang diubah", () => {
    const a = drive.seal("1//refresh-asli");
    expect(drive.unseal(a)).toBe("1//refresh-asli");
    expect(drive.seal("1//refresh-asli")).not.toBe(a);
    expect(a).not.toContain("refresh-asli");
    const [iv, tag, body] = a.split(".");
    const flipped = `${body?.[0] === "A" ? "B" : "A"}${body?.slice(1)}`;
    expect(() => drive.unseal(`${iv}.${tag}.${flipped}`)).toThrow();
  });
});

describe("driveItems", () => {
  const s = (id: string, at: string, source = "booth", group_name: string | null = null) => ({
    id,
    started_at: at,
    source,
    group_name,
  });
  it("urut per sesi lalu jenis, nomor sesi di depan nama, Guest Cam & thumbnail tidak ikut", () => {
    const a = s("s2", "2026-11-28T12:31:00Z");
    const b = s("s1", "2026-11-28T12:30:00Z");
    const st = s("s3", "2026-11-28T12:35:00Z", "stage", "Keluarga Bpk. Hadi");
    const items = drive.driveItems([
      { id: "4", kind: "strip_web", idx: 1, r2_key: "k/strip#x", sessions: a },
      { id: "3", kind: "original", idx: 2, r2_key: "k/o2", sessions: a },
      { id: "2", kind: "original", idx: 1, r2_key: "k/o1", bytes: 2_500_000, sessions: a },
      { id: "1", kind: "animation", idx: 1, r2_key: "k/gif", sessions: b },
      { id: "5", kind: "original", idx: 1, r2_key: "k/st", sessions: st },
      { id: "6", kind: "strip_web", idx: 1, r2_key: "k/st-strip", sessions: st },
      { id: "7", kind: "thumb_original", idx: 1, r2_key: "k/t", sessions: a },
    ]);
    expect(items.map((i) => `${i.folder}/${i.name}`)).toEqual([
      "Animasi/001 - 19.30 - animasi.gif",
      "Foto/002 - 19.31 - foto 1.jpg",
      "Foto/002 - 19.31 - foto 2.jpg",
      "Cetakan/002 - 19.31 - cetakan.jpg",
      "Photo Stage/001 - Keluarga Bpk. Hadi - 1.jpg",
    ]);
    expect(items[3]?.r2Key).toBe("k/strip");
    // Ukuran ikut untuk cek sisa ruang Drive; baris tanpa `bytes` dihitung 0.
    expect(items[1]?.bytes).toBe(2_500_000);
    expect(items[0]?.bytes).toBe(0);
  });
});
