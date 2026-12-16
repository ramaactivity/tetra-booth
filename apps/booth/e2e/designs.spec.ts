import { createHash, randomUUID } from "node:crypto";
import { existsSync, mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { _electron as electron, expect, type Page, test } from "@playwright/test";

/**
 * Mode event multi desain (DECISIONS #99) terhadap cloud palsu: tamu memilih desain (pratinjau asli dari template
 * engine) → langsung foto tanpa bayar → jumlah foto & cetakan mengikuti desain yang dipilih.
 * Juga layar awal per event (#102): gambar latar, teks tombol sendiri, tanpa strip contoh.
 */

const appDir = join(__dirname, "..");
const electronPath = createRequire(__filename)("electron") as unknown as string;
const EVENT = "7c2e5d3f-0a7b-4f1c-9d4e-2b3c4d5e6f70";
const TOKEN = "d".repeat(54);
const slot = (id: string, x: number, y: number, w: number, h: number) =>
  ({ id, x, y, w, h, fit: "cover", z: "below_overlay" }) as const;
const layout = (id: string, paper: string, w: number, slots: ReturnType<typeof slot>[]) => ({
  id,
  version: 1,
  paper,
  canvas: { width: w, height: 1800, dpi: 300 },
  background: { color: "#ffffff" },
  slots,
  texts: [],
});
const strip = layout(
  "strip-3-e2e",
  "2x6x2",
  600,
  [0, 1, 2].map((i) => slot(`s${i}`, 30, 30 + i * 390, 540, 360)),
);
const grid = layout("4r-grid-e2e", "4R", 1200, [
  slot("a", 40, 40, 540, 720),
  slot("b", 620, 40, 540, 720),
]);
// Latar video loop (#115): pakai bumper.mp4 yang sudah ada di renderer.
const MP4 = readFileSync(join(__dirname, "../src/renderer/public/bumper.mp4"));
/** Overlay 1×1 px untuk editor desain booth. */
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==",
  "base64",
);
const CONFIG = {
  id: EVENT,
  name: "Rina & Dimas",
  date: "12 Oktober 2026",
  layout: strip,
  designs: [
    { id: strip.id, name: "Strip Klasik", info: "2x6", layout: strip },
    { id: grid.id, name: "Bingkai Emas", info: "4R", layout: grid },
  ],
  attract: { cta: "Ayo Foto!", samples: false, imageAssetId: "attract", brand: "@tetraphoto" },
  settings: {
    countdownSec: 1,
    shotDelaySec: 1.2,
    maxPrints: 3,
    countdownSound: true,
    filters: ["bw", "warm"],
    countdownVideo: true,
  },
  assets: { attract: "attract.mp4" },
};

const typePin = async (w: Page, pin: string) => {
  for (const d of pin) await w.getByRole("button", { name: d, exact: true }).click();
  await w.getByRole("button", { name: "OK" }).click();
};

test("mode event multi desain: pilih desain → foto sesuai desain, tanpa bayar", async () => {
  const sessions: Record<string, unknown>[] = [];
  const signed: string[] = [];
  const server = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => {
      body += c;
    });
    req.on("end", () => {
      res.setHeader("content-type", "application/json");
      const url = req.url ?? "";
      if (url === "/api/booth/pair")
        return res.end(
          JSON.stringify({
            token: TOKEN,
            deviceId: randomUUID(),
            name: "Booth Uji",
            shortCode: "B08",
          }),
        );
      if (url === "/api/booth/events")
        return res.end(
          JSON.stringify({ events: [{ id: EVENT, name: "Rina & Dimas", bundleVersion: 1 }] }),
        );
      if (url === `/api/booth/events/${EVENT}/bundle`)
        return res.end(
          JSON.stringify({
            bundleVersion: 1,
            config: CONFIG,
            files: [
              {
                file: "attract.mp4",
                sha256: createHash("sha256").update(MP4).digest("hex"),
                url: `http://127.0.0.1:${port}/m/attract`,
              },
            ],
          }),
        );
      if (url === "/m/attract") {
        res.setHeader("content-type", "video/mp4");
        return res.end(MP4);
      }
      if (url === "/api/booth/sessions") sessions.push(JSON.parse(body));
      if (url === "/api/booth/uploads/sign") {
        const assets: { kind: string; idx: number }[] = JSON.parse(body).assets;
        for (const a of assets) signed.push(a.kind);
        const uploads = assets.map((a) => ({
          ...a,
          key: "k",
          url: `http://127.0.0.1:${port}/put`,
        }));
        return res.end(JSON.stringify({ uploads }));
      }
      res.end(JSON.stringify({ ok: true, uploadStatus: "partial" }));
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const port = (server.address() as { port: number }).port;
  const env: NodeJS.ProcessEnv = { ...process.env, TETRA_GUEST_URL: `http://127.0.0.1:${port}` };
  delete env.ELECTRON_RUN_AS_NODE;
  const data = mkdtempSync(join(tmpdir(), "tb-ds-"));
  const app = await electron.launch({
    executablePath: electronPath,
    args: [appDir, "--camera=simulated", "--no-spawn", `--data=${data}`, "--use-mock-keychain"],
    env: env as Record<string, string>,
  });
  try {
    const w = await app.firstWindow();
    await expect(w.getByRole("button", { name: /tap untuk mulai/i })).toBeVisible();
    for (let i = 0; i < 5; i++) await w.getByTestId("crew-hotspot").click();
    await typePin(w, "2468");
    await typePin(w, "2468");
    await w.getByTestId("step-pair").getByRole("button", { name: "Sambungkan" }).click();
    await typePin(w, "123456");
    await expect(w.getByTestId("pair-device")).toContainText("Booth Uji · B08");
    await w.getByRole("button", { name: "Kembali ke Backstage" }).click();
    await expect(w.getByTestId("cloud-device")).toHaveText("Booth Uji · B08");
    await w.getByTestId("step-event").getByRole("button").click();
    await w.getByRole("button", { name: /Mode Event/ }).click();
    await w.getByRole("button", { name: "Ambil event terbaru" }).click();
    await w.getByRole("button", { name: /Rina & Dimas/ }).click();

    // Editor desain di booth (#131): unggah overlay → simpan lokal → badge. Sesi di bawah memakai layout lokal
    // (overlay dibaca dari folder local/, bukan bundle).
    await w.getByTestId("crew-nav-event").click();
    const row = w.getByTestId("design-row").filter({ hasText: "Bingkai Emas" });
    await expect(row).toContainText("Sama dengan cloud");
    await row.getByRole("button", { name: "Edit desain" }).click();
    const ed = w.getByTestId("design-editor");
    await expect(ed.getByText("Foto 1", { exact: true })).toBeVisible();
    // Cetak desain yang sedang diedit (foto contoh) lewat jalur cetak booth → sessions/<id>/out/test_design.jpg.
    await ed.getByRole("button", { name: "Cetak", exact: true }).click();
    const printed = () => {
      const root = join(data, "sessions");
      return (
        existsSync(root) &&
        readdirSync(root).some((id) => existsSync(join(root, id, "out", "test_design.jpg")))
      );
    };
    await expect.poll(printed, { timeout: 20_000 }).toBe(true);
    // Semua slot boleh dihapus; Simpan menolak desain tanpa slot, urungkan mengembalikannya.
    await ed.getByRole("button", { name: "Hapus semua slot" }).click();
    await expect(ed.getByText("Foto 1", { exact: true })).toHaveCount(0);
    await expect(ed.getByRole("button", { name: "Cetak", exact: true })).toBeDisabled();
    await ed.getByRole("button", { name: "Simpan", exact: true }).click();
    await expect(ed.getByText("Tambahkan minimal 1 slot foto sebelum menyimpan.")).toBeVisible();
    await ed.getByRole("button", { name: "Urungkan" }).click();
    await expect(ed.getByText("Foto 1", { exact: true })).toBeVisible();
    await ed.getByRole("button", { name: "Unggahan" }).click();
    await ed
      .getByLabel("Overlay", { exact: true })
      .setInputFiles({ name: "ov.png", mimeType: "image/png", buffer: PNG });
    await ed.getByRole("button", { name: "Simpan", exact: true }).click();
    await expect(ed.getByText(/Tersimpan di booth ini/)).toBeVisible();
    await w.screenshot({ path: "test-results/designs-editor.png" });
    await ed.getByRole("button").first().click();
    await expect(ed).toHaveCount(0);
    await expect(row).toContainText("Diubah di booth");
    await w.getByTestId("to-guest").click();
    // Event cloud belum mulai: pop-up Mulai acara / Tes dulu (#152).
    await w.getByRole("button", { name: /^Mulai acara/ }).click();
    await w.waitForTimeout(1000);

    // Layar awal per event: gambar latar, teks tombol sendiri, strip contoh disembunyikan.
    const start = w.getByRole("button", { name: /Ayo Foto!/ });
    await expect(start).toBeVisible();
    await expect(w.locator("main video").first()).toHaveAttribute("src", /^blob:/);
    // Video latar benar-benar diputar (CSP media-src mengizinkan blob:, #115).
    await expect
      .poll(() =>
        w.evaluate(() => document.querySelector<HTMLVideoElement>("main video")?.currentTime ?? 0),
      )
      .toBeGreaterThan(0.3);
    await expect(w.getByText("· @tetraphoto")).toBeVisible();
    await expect(w.getByText("Rina & Dimas", { exact: true }).nth(1)).toBeHidden();
    await w.screenshot({ path: "test-results/designs-attract.png" });
    // Sesi dibatalkan di tengah hitung mundur (#279): rekaman video hitung mundurnya dibuang, tidak ikut ke tamu
    // berikutnya.
    const logs: string[] = [];
    w.on("console", (m) => logs.push(m.text()));
    await start.click();
    // v4 (#342): sentuh kartu desain = langsung mulai (tanpa tombol Mulai Foto).
    await w.getByTestId("layout-card").filter({ hasText: "Bingkai Emas" }).click();
    await w.getByRole("button", { name: "Siap, mulai!" }).click();
    await expect(w.getByText("Siap-siap, gaya pertama!")).toBeVisible();
    await w.waitForTimeout(1500);
    await w.getByRole("button", { name: "Batal", exact: true }).click();
    await w.getByRole("button", { name: "Ya, batalkan" }).click();
    await expect(start).toBeVisible();
    await expect
      .poll(() => logs.some((l) => l.includes("video hitung mundur sesi batal dibuang")))
      .toBe(true);
    await w.waitForTimeout(1000); // START_GUARD_MS
    await start.click();
    await expect(w.getByRole("heading", { name: "Pilih desain" })).toBeVisible();
    const cards = w.getByTestId("layout-card");
    await expect(cards).toHaveCount(2);
    // Pratinjau = render template engine (bukan kotak slot), tanpa harga.
    // Satu desain = satu gambar, juga strip 2x6x2 (Rama 16 Des; dulu dua strip berdampingan) → 2 kartu = 2 gambar.
    await expect(cards.locator("img")).toHaveCount(2, { timeout: 10_000 });
    await expect(cards.filter({ hasText: "Rp" })).toHaveCount(0);
    await w.waitForTimeout(500); // animasi masuk layar selesai dulu
    await w.screenshot({ path: "test-results/designs-pick.png" });
    // "Lihat" = pratinjau layar penuh, dipilih dari sana (Rama 16 Des); sentuh kartu sudah diuji di atas.
    const idx = (await cards.allInnerTexts()).findIndex((t) => t.includes("Bingkai Emas"));
    await w.getByTestId("layout-zoom").nth(idx).click();
    await expect(
      w.getByTestId("layout-zoom-view").getByRole("heading", { name: "Bingkai Emas" }),
    ).toBeVisible();
    await w.getByTestId("layout-zoom-pick").click();
    await w.getByRole("button", { name: "Siap, mulai!" }).click();
    // Kalimat sebelum foto (#103): foto 1 dari 2, lalu foto terakhir. Suara ON tanpa file → tetap jalan.
    await expect(w.getByText("Siap-siap, gaya pertama!")).toBeVisible();
    await w.waitForTimeout(1500);
    await w.screenshot({ path: "test-results/designs-guide.png" });
    // Foto jeda layar penuh (Rama 30 Nov: versi berbingkai terlalu kecil).
    await expect(w.getByTestId("photo-preview")).toBeVisible({ timeout: 20_000 });
    await w.waitForTimeout(500);
    await w.screenshot({ path: "test-results/designs-preview.png" });
    await expect(w.getByText("Oke gaya terakhir, cheers!")).toBeVisible({ timeout: 20_000 });

    // Momen strip (v4 #342) lalu cek foto dengan pilihan warna (#116: Normal + warna event).
    await expect(w.getByRole("heading", { name: "Fotomu sudah jadi!" })).toBeVisible({
      timeout: 30_000,
    });
    await w.waitForTimeout(800);
    await w.screenshot({ path: "test-results/designs-reveal.png" });
    // Layar hasil padu (#354, pola Mingle M13): foto utuh + QR + jumlah cetak; warna di tampilan Cetakan.
    await expect(w.getByRole("button", { name: "Cetak & selesai" })).toBeVisible({
      timeout: 10_000,
    });
    await w.waitForTimeout(600);
    await w.screenshot({ path: "test-results/designs-hasil.png" });
    await w.getByRole("button", { name: "Cetakan" }).click();
    await expect(w.getByTestId("filter-card")).toHaveCount(3);
    await w.getByTestId("filter-card").filter({ hasText: "Hitam Putih" }).click();
    await expect(w.getByTestId("filter-card").filter({ hasText: "Hitam Putih" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await w.waitForTimeout(800);
    await w.screenshot({ path: "test-results/designs-review.png" });
    await w.getByRole("button", { name: "Cetak & selesai" }).click();
    await expect(w.getByRole("button", { name: /Giliran berikutnya/ })).toBeVisible({
      timeout: 15_000,
    });
    await w.waitForTimeout(600);
    await w.screenshot({ path: "test-results/designs-qr.png" });
    await expect
      .poll(() => sessions[0], { timeout: 30_000 })
      .toMatchObject({ eventId: EVENT, photoCount: 2 });
    // Video hitung mundur (#117) ikut diunggah sebagai aset "video".
    await expect.poll(() => signed, { timeout: 30_000 }).toContain("video");
  } finally {
    await app.close();
    server.close();
  }
});
