import { describe, expect, it } from "vitest";
import {
  createErrorBuffer,
  HeartbeatRequest,
  LOG_MAX_ERRORS,
  newerVersion,
  redactLog,
} from "./booth-api";

describe("newerVersion", () => {
  it("membandingkan per angka, bukan per teks", () => {
    expect(newerVersion("0.10.0", "0.9.9")).toBe(true);
    expect(newerVersion("0.5.1", "0.5.0")).toBe(true);
    expect(newerVersion("0.5.0", "0.5.0")).toBe(false);
    expect(newerVersion("0.4.9", "0.5.0")).toBe(false);
    expect(newerVersion("1.0.0", "0.99.99")).toBe(true);
  });
});

describe("HeartbeatRequest.status", () => {
  it("menerima snapshot lengkap dan membuang field asing", () => {
    const status = {
      activeEvent: "7c9e6679-7425-40de-944b-e07fc1f90ae8",
      activeEventName: "Andi & Sari",
      camera: { kind: "canon", connected: true, model: "Canon EOS 1500D" },
      printer: { name: "DNP DS-RX1", status: "ready", message: null },
      paper: { remaining: 25, capacity: 700 },
      failedPrints: 1,
      uploadPending: 4,
      lastError: "R2 PUT 503",
      diskFreeGb: 12.5,
    };
    const r = HeartbeatRequest.parse({ appVersion: "0.6.0", status: { ...status, x: 1 } });
    expect(r.status).toEqual(status);
  });
  it("status lama/rusak tidak menolak heartbeat, hanya field itu yang dibuang", () => {
    const r = HeartbeatRequest.parse({
      appVersion: "0.5.39",
      status: {
        activeEvent: "local",
        printer: "ready",
        camera: { uptime: 3, camera: "connected", printer: "ready" },
        paper: { remaining: 12, capacity: 700 },
        uploadPending: -1,
      },
    });
    expect(r.status).toEqual({ activeEvent: "local", paper: { remaining: 12, capacity: 700 } });
    expect(HeartbeatRequest.parse({ appVersion: "x" }).status).toEqual({});
    expect(HeartbeatRequest.parse({ appVersion: "x", status: "rusak" }).status).toEqual({});
    expect(HeartbeatRequest.safeParse({ status: {} }).success).toBe(false);
  });
});

describe("HeartbeatRequest.logs (#410)", () => {
  it("log rusak dibuang, heartbeat tetap diterima", () => {
    const r = HeartbeatRequest.safeParse({
      appVersion: "0.1.30",
      logs: { kind: "apa", lines: "bukan array" },
    });
    expect(r.success).toBe(true);
    expect(r.data?.logs).toBeUndefined();
  });

  it("baris kepanjangan dipotong, baris kosong dibuang", () => {
    const r = HeartbeatRequest.parse({
      appVersion: "0.6.62",
      logs: { kind: "error", lines: ["x".repeat(1000), "", "ok"] },
    });
    expect(r.logs?.lines.map((l) => l.length)).toEqual([400, 2]);
  });

  it("status tablet: baterai, meja cetak dengan alasan, kamera tablet", () => {
    const r = HeartbeatRequest.parse({
      appVersion: "0.1.30",
      status: {
        battery: { pct: 75, charging: false },
        desk: {
          name: "Booth Rama",
          url: "http://172.16.1.21:47880",
          state: "unreachable",
          pending: 2,
          reason: "jawaban laptop tidak terbaca: printer.message null",
        },
        camera: { kind: "tablet", connected: true, model: null },
      },
    });
    expect(r.status.battery?.pct).toBe(75);
    expect(r.status.desk?.pending).toBe(2);
    expect(r.status.camera?.kind).toBe("tablet");
  });
});

describe("redactLog (#410)", () => {
  it("menyamarkan token dan tanda tangan URL", () => {
    expect(redactLog("fetch Authorization: Bearer abc123xyz gagal")).toBe(
      "fetch Authorization: Bearer *** gagal",
    );
    expect(redactLog("PUT https://r2/x.jpg?X-Amz-Signature=deadbeef&a=1")).toBe(
      "PUT https://r2/x.jpg?X-Amz-Signature=***&a=1",
    );
    expect(redactLog("kamera canon terhubung")).toBe("kamera canon terhubung");
  });
});

describe("createErrorBuffer (#410)", () => {
  const at = new Date("2026-12-19T12:00:00Z");
  it("menggabung pesan sama, membuang hanya setelah ack", () => {
    const b = createErrorBuffer();
    b.add("[desk] laptop tidak terjangkau", at);
    b.add("[desk] laptop tidak terjangkau", at);
    b.add("[upload] gagal 500", at);
    const p = b.peek();
    expect(p.lines).toEqual([
      "2026-12-19T12:00:00.000Z [desk] laptop tidak terjangkau (×2)",
      "2026-12-19T12:00:00.000Z [upload] gagal 500",
    ]);
    expect(b.peek().lines).toHaveLength(2);
    p.ack();
    expect(b.peek().lines).toEqual([]);
  });
  it("dibatasi: kelebihan dihitung, dikabarkan sekali", () => {
    const b = createErrorBuffer(2);
    for (const m of ["a", "b", "c", "d"]) b.add(m, at);
    const p = b.peek();
    expect(p.lines.at(-1)).toBe("2 error lain tidak dicatat (terlalu banyak)");
    p.ack();
    expect(b.peek().lines).toEqual([]);
  });
  it("satu kiriman maks LOG_MAX_ERRORS", () => {
    const b = createErrorBuffer();
    for (let i = 0; i < 30; i++) b.add(`e${i}`, at);
    const p = b.peek();
    expect(p.lines).toHaveLength(LOG_MAX_ERRORS);
    p.ack();
    expect(b.peek().lines).toHaveLength(10);
  });
});
