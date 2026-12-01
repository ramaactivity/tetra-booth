import { mkdtempSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { _electron as electron, expect, test } from "@playwright/test";

/**
 * Layar hasil padu (#354, pola Mingle M13): foto utuh dengan panah, chip Foto | Cetakan, ketuk foto di cetakan → foto
 * itu, timer di "Selesai tanpa cetak" dimulai ulang tiap tamu menyentuh layar, lalu cetak → status → layar awal.
 */

const appDir = join(__dirname, "..");
const electronPath = createRequire(__filename)("electron") as unknown as string;

test("layar hasil: geser foto, Foto ⇄ Cetakan, ketuk foto di cetakan, timer mulai ulang, cetak → status", async () => {
  test.setTimeout(120_000);
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  const app = await electron.launch({
    executablePath: electronPath,
    args: [appDir, "--camera=simulated", `--data=${mkdtempSync(join(tmpdir(), "tb-hasil-"))}`],
    env: env as Record<string, string>,
  });
  try {
    const w = await app.firstWindow();
    const b = w.getByRole("button", { name: /tap untuk mulai/i });
    await expect(b).toBeVisible();
    await w.waitForTimeout(1000); // START_GUARD_MS
    await b.click();

    const finish = w.getByRole("button", { name: /Selesai tanpa cetak/ });
    await expect(finish).toBeVisible({ timeout: 60_000 });
    await expect(w.getByText("dari 3")).toBeVisible();
    await expect(w.getByTestId("photo-n")).toHaveText("Foto 1");
    await w.getByRole("button", { name: "Foto berikutnya" }).click();
    await expect(w.getByTestId("photo-n")).toHaveText("Foto 2");
    await w.screenshot({ path: "test-results/hasil-foto.png" });

    // Timer layar hasil dimulai ulang tiap sentuhan (lencana kembali penuh).
    const left = () => finish.getByTestId("knob").textContent();
    await w.waitForTimeout(3000);
    expect(Number(await left())).toBeLessThan(60);
    await w.getByRole("button", { name: "Foto sebelumnya" }).click();
    expect(Number(await left())).toBe(60);

    // Cetakan di kotak yang sama; ketuk foto pertama di cetakan → kembali ke tampilan Foto di foto itu.
    await w.getByRole("button", { name: "Cetakan" }).click();
    const print = w.getByTestId("hasil-print");
    await expect(print).toBeVisible({ timeout: 15_000 });
    await w.screenshot({ path: "test-results/hasil-cetakan.png" });
    const box = await print.boundingBox();
    if (!box) throw new Error("cetakan tidak tampil");
    await print.click({ position: { x: box.width / 2, y: box.height * 0.15 } });
    await expect(w.getByTestId("photo-n")).toHaveText("Foto 1");

    await w.getByRole("button", { name: "Cetak & selesai" }).click();
    const next = w.getByRole("button", { name: /Giliran berikutnya/ });
    await expect(next).toBeVisible({ timeout: 30_000 });
    await expect(w.getByRole("button", { name: /Selesai tanpa cetak/ })).toHaveCount(0);
    await w.screenshot({ path: "test-results/hasil-status.png" });
    await next.click();
    await expect(w.getByRole("button", { name: /tap untuk mulai/i })).toBeVisible();
  } finally {
    await app.close();
  }
});
