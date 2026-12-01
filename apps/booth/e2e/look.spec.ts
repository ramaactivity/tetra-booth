import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { _electron as electron, expect, type Page, test } from "@playwright/test";

/**
 * Tampilan layar awal (DECISIONS #361): Backstage → Tampilan layar awal → nyalakan, pilih jenis & gaya, ubah teks →
 * Buka untuk Tamu → nama acara di layar awal memakai gaya itu; dimatikan = tulisan bawaan lagi.
 */
const appDir = join(__dirname, "..");
const electronPath = createRequire(__filename)("electron") as unknown as string;
const typePin = async (w: Page, pin: string) => {
  for (const d of pin) await w.getByRole("button", { name: d, exact: true }).click();
  await w.getByRole("button", { name: "OK" }).click();
};

test("Tampilan: gaya huruf nama acara di layar awal diatur dari Backstage", async () => {
  const data = mkdtempSync(join(tmpdir(), "tb-look-"));
  const dir = join(data, "events", "arif-anne", "bundle");
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    join(dir, "config.json"),
    JSON.stringify({
      id: "arif-anne",
      name: "Arif & Anne",
      tagline: "The wedding of",
      date: "Sabtu, 28 November 2026",
      layout: {
        id: "l-strip",
        version: 1,
        paper: "2x6x2",
        canvas: { width: 600, height: 1800, dpi: 300 },
        background: { color: "#ffffff" },
        slots: [0, 1, 2].map((i) => ({
          id: `s${i}`,
          x: 30,
          y: 30 + i * 450,
          w: 540,
          h: 420,
          fit: "cover",
          z: "below_overlay",
        })),
        texts: [],
      },
      settings: { countdownSec: 1 },
    }),
  );
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  const app = await electron.launch({
    executablePath: electronPath,
    args: [
      appDir,
      "--camera=simulated",
      "--no-spawn",
      "--start-screen",
      "--size=1920x1080",
      `--data=${data}`,
    ],
    env: env as Record<string, string>,
  });
  try {
    const w = await app.firstWindow();
    await w.getByRole("button", { name: /Mode Event/ }).click();
    await w.getByRole("button", { name: /Arif & Anne/ }).click();
    const start = w.getByRole("button", { name: /tap untuk mulai/i });
    await expect(start).toBeVisible();
    await expect(w.getByTestId("attract-look")).toHaveCount(0);

    const hot = w.getByTestId("crew-hotspot");
    for (let i = 0; i < 5; i++) await hot.click();
    await typePin(w, "2468");
    await typePin(w, "2468");
    await w.getByTestId("crew-nav-event").click();
    const panel = w.getByTestId("look-settings");
    await panel.scrollIntoViewIfNeeded();
    await panel.getByTestId("look-on").click();
    await panel.getByRole("button", { name: "Korporat" }).click();
    await expect(panel.getByTestId("look-style")).toHaveCount(4);
    await panel.getByTestId("look-style").nth(2).click();
    await panel.getByRole("button", { name: "Tanggal", exact: true }).click();
    await panel.getByRole("textbox", { name: "Nama acara" }).fill("Arif & Anne Wedding");
    await w.waitForTimeout(500); // font gaya termuat
    await panel.screenshot({ path: "test-results/look-backstage.png" });

    await w.getByRole("button", { name: "Buka untuk Tamu" }).click();
    await expect(start).toBeVisible();
    const look = w.getByTestId("attract-look");
    await expect(look).toBeVisible();
    await expect(look.getByTestId("look-name")).toHaveText("Arif & Anne Wedding");
    // Baris atas = Tanggal: tanggal di atas nama, tagline tidak tampil.
    await expect(look).not.toContainText("The wedding of");
    await expect(look).toContainText("Sabtu, 28 November 2026");
    expect(
      await look.getByTestId("look-name").evaluate((e) => getComputedStyle(e).fontFamily),
    ).toContain("M-libre-caslon-display");
    await w.waitForTimeout(800);
    await w.screenshot({ path: "test-results/look-attract.png" });

    // Dimatikan lagi → tulisan bawaan v4.
    for (let i = 0; i < 5; i++) await hot.click();
    await typePin(w, "2468");
    await w.getByTestId("crew-nav-event").click();
    await w.getByTestId("look-on").click();
    await w.getByRole("button", { name: "Buka untuk Tamu" }).click();
    await expect(start).toBeVisible();
    await expect(w.getByTestId("attract-look")).toHaveCount(0);
    await expect(w.getByRole("heading", { name: /Arif/ })).toBeVisible();
  } finally {
    await app.close();
  }
});
