import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { tailLog } from "./log";

// Laporan jarak jauh (#410): ekor log menyambung kemarin + hari ini, file yang belum ada dilewati.
test("tailLog mengambil baris terakhir dari kemarin + hari ini", () => {
  const dir = mkdtempSync(join(tmpdir(), "tetra-log-"));
  writeFileSync(join(dir, "2026-12-18.log"), "k1\nk2\n");
  writeFileSync(join(dir, "2026-12-19.log"), "h1\nh2\nh3\n");
  const now = new Date("2026-12-19T12:00:00Z");
  expect(tailLog(dir, 4, now)).toEqual(["k2", "h1", "h2", "h3"]);
  expect(tailLog(dir, 400, new Date("2026-12-21T12:00:00Z"))).toEqual([]);
});
