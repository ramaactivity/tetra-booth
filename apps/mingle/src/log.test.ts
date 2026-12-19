import { expect, test, vi } from "vitest";

vi.mock("@tetra/platform-capacitor", () => ({ files: {} }));

import { logLine, recentErrors, tailLog } from "./log";

// Laporan jarak jauh (#410): pesan beruntun digabung, error ikut antrean kirim.
test("log tablet: beruntun digabung, error menunggu dikirim", () => {
  logLine("INFO", "[layar] live");
  for (let i = 0; i < 50; i++) logLine("WARN", "frame live view gagal", new Error("timeout"));
  logLine("ERROR", "[meja cetak] 2 cetakan tertahan");
  const t = tailLog();
  expect(t).toHaveLength(3);
  expect(t[1]).toMatch(/WARN frame live view gagal Error: timeout \(×50\)$/);
  expect(recentErrors.peek().lines[0]).toMatch(/ERROR \[meja cetak\] 2 cetakan tertahan$/);
  expect(tailLog(1)).toEqual([t[2]]);
});
