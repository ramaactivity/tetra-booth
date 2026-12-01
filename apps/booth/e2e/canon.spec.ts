import { existsSync, mkdtempSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { _electron as electron, expect, type Page, test } from "@playwright/test";

/**
 * Canon EDSDK lewat Camera Service (DECISIONS #111) dengan driver palsu (`--canon fake`): live view dari
 * /liveview.jpg, jepret lewat WebSocket, foto 1200×800 masuk layar cek foto. Butuh `dotnet build services/camera`.
 */

const appDir = join(__dirname, "..");
const electronPath = createRequire(__filename)("electron") as unknown as string;
const typePin = async (w: Page, pin: string) => {
  for (const d of pin) await w.getByRole("button", { name: d, exact: true }).click();
  await w.getByRole("button", { name: "OK" }).click();
};

const serviceBin = join(
  appDir,
  "../../services/camera/TetraCamera.Host/bin/Debug/net10.0",
  process.platform === "win32" ? "TetraCamera.exe" : "TetraCamera",
);

test("canon (EDSDK palsu): live view dari Camera Service, 3 jepretan sampai layar cek foto", async () => {
  test.skip(!existsSync(serviceBin), "Camera Service belum di-build");
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  const app = await electron.launch({
    executablePath: electronPath,
    args: [
      appDir,
      "--camera=canon",
      "--canon=fake",
      `--data=${mkdtempSync(join(tmpdir(), "tb-canon-"))}`,
    ],
    env: env as Record<string, string>,
  });
  try {
    const w = await app.firstWindow();
    const start = w.getByRole("button", { name: /tap untuk mulai/i });
    await expect(start).toBeVisible();
    await w.waitForTimeout(1500); // Camera Service siap + kamera palsu tersambung
    await start.click();
    // Ngaca dulu (#254): live view penuh sebelum foto pertama, tamu tekan Mulai.
    await expect(w.getByText("Ngaca dulu, rapihin gaya!")).toBeVisible();
    await w.screenshot({ path: "test-results/canon-mirror.png" });
    await w.getByRole("button", { name: "Siap, mulai!" }).click();
    await expect(w.getByText("Foto 1 dari 3")).toBeVisible();
    // Frame live view sampai: petunjuk kamera-tanpa-live-view tidak tampil.
    await expect(w.getByTestId("no-live-hint")).toBeHidden({ timeout: 5000 });
    // v4 (#342): cincin hitung mundur di tengah atas dekat lensa, di atas area wajah.
    const num = w.getByTestId("countdown-number");
    await expect(num).toBeVisible({ timeout: 5000 });
    const box = await num.boundingBox();
    const vw = await w.evaluate(() => window.innerWidth);
    expect(box && Math.abs(box.x + box.width / 2 - vw / 2) < 4 && box.y < 60).toBe(true);
    await w.screenshot({ path: "test-results/canon-liveview.png" });
    // #269: live view tetap mengalir di foto 2 & 3 (dulu loop frame berhenti setelah jepret pertama → beku).
    const frames = () => w.getByTestId("liveview").evaluate((c) => Number(c.dataset.frames ?? 0));
    for (const n of [2, 3]) {
      await expect(w.getByText(`Foto ${n} dari 3`)).toBeVisible({ timeout: 30_000 });
      const before = await frames();
      await expect.poll(frames, { timeout: 5000 }).toBeGreaterThan(before + 5);
    }
    await expect(w.getByRole("heading", { name: "Scan untuk simpan semua fotomu" })).toBeVisible({
      timeout: 30_000,
    });
    // Tiga foto di tombol perbesar (strip pratinjau v4 di panel kiri tidak dihitung).
    await expect(w.getByText("dari 3")).toBeVisible();
  } finally {
    await app.close();
  }
});

test("canon (EDSDK palsu): setelan ISO dari kamera tampil & bisa diubah di mode crew", async () => {
  test.skip(!existsSync(serviceBin), "Camera Service belum di-build");
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  const app = await electron.launch({
    executablePath: electronPath,
    args: [
      appDir,
      "--camera=canon",
      "--canon=fake",
      `--data=${mkdtempSync(join(tmpdir(), "tb-canon-"))}`,
    ],
    env: env as Record<string, string>,
  });
  try {
    const w = await app.firstWindow();
    const logs: string[] = [];
    app.process().stdout?.on("data", (d) => logs.push(String(d)));
    await expect(w.getByRole("button", { name: /tap untuk mulai/i })).toBeVisible();
    await w.waitForTimeout(1500);
    for (let i = 0; i < 5; i++) await w.getByTestId("crew-hotspot").click();
    await typePin(w, "2468");
    await typePin(w, "2468");
    // Setelan eksposur langsung di halaman Kamera (menu samping crew).
    await w.getByTestId("crew-nav-camera").click();
    // Pengingat setelan Canon (Rama 16 Okt), sama seperti Sony & Lumix.
    const tips = w.getByTestId("canon-reminder");
    await expect(tips).toContainText("Cek setelan kamera Canon sebelum acara");
    await expect(tips.getByRole("listitem")).toHaveCount(5);
    await expect(tips.getByRole("listitem").nth(1)).toContainText("Auto power off: Disable");
    await w.screenshot({ path: "test-results/canon-reminder.png" });
    // Kecerahan monitor (#233): ISO/shutter live view tidak tampil; stepper menggeser ISO live view di balik layar.
    await expect(w.getByTestId("monitor-brightness")).toBeVisible({ timeout: 10_000 });
    await expect(w.getByTestId("camera-prop-iso")).toHaveCount(0);
    await expect(w.getByTestId("camera-prop-shutterspeed")).toHaveCount(0);
    await expect(w.getByText("ISO jepret (flash) · Sama dengan live view")).toBeVisible();
    await expect(w.getByText("Kualitas · JPEG L Fine")).toBeVisible();
    const level = w.getByTestId("monitor-level");
    const before = (await level.textContent()) ?? "";
    await w.getByRole("button", { name: "Lebih terang" }).click();
    await expect(level).not.toHaveText(before);
    await expect.poll(() => logs.join("")).toMatch(/\[camera\] iso = ISO \d+/);
    await w.screenshot({ path: "test-results/canon-crew.png" });

    // Tap to focus (#114) di Tes Jepret: ketukan diteruskan ke Camera Service.
    await w
      .getByRole("button", { name: /Tes Jepret/ })
      .first()
      .click();
    await expect(w.getByText("Ketuk subjek di live view untuk fokus")).toBeVisible();
    // Garis bantu (sepertiga + margin aman + slot) bawaan nyala, bisa dimatikan (W-034).
    const guides = w.getByTestId("toggle-guides");
    await expect(guides).toHaveAttribute("aria-pressed", "true");
    await guides.click();
    await expect(guides).toHaveAttribute("aria-pressed", "false");
    await guides.click();
    await w.getByTestId("tap-focus").click({ position: { x: 500, y: 400 } });
    await expect.poll(() => logs.join("")).toMatch(/\[camera\] fokus di 0\.\d\d,0\.\d\d/);
    await w.screenshot({ path: "test-results/canon-tapfocus.png" });

    // Setelan kamera di Tes Jepret (W-034): kolom kanan selalu tampil, perubahan langsung ke kamera.
    // Shutter live view dikunci anti kedip (kamera palsu tanpa 1/50: 50 Hz memakai yang terdekat); 60 Hz → 1/60.
    await expect(w.getByTestId("camera-prop-shutter_capture")).toContainText(
      "Sama dengan live view",
    );
    await w.getByRole("button", { name: "60 Hz" }).click();
    await expect.poll(() => logs.join("")).toMatch(/\[camera\] shutterspeed = 1\/60/);
    await w.getByRole("button", { name: "50 Hz" }).click();
    await w.screenshot({ path: "test-results/canon-settings.png" });
  } finally {
    await app.close();
  }
});
