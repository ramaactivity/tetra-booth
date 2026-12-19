import { expect, test } from "@playwright/test";
import { db, hasDb, login, makeUser } from "./admin-helpers";

/**
 * Laporan jarak jauh (#410, acara Sentul 19 Des): error serius terkirim sendiri lewat heartbeat, admin menekan
 * Minta laporan → perangkat menjawab di heartbeat berikutnya → log tampil di halaman Log. Juga status tablet Mingle
 * (meja cetak tertahan beserta alasannya) di kartu perangkat.
 */
test.skip(!hasDb, "butuh Supabase dev (apps/web/.env.local)");

test("error terkirim sendiri, Minta laporan → log tampil", async ({ page, request }) => {
  test.setTimeout(90_000);
  const owner = await makeUser("owner");
  const code = String(Math.floor(100000 + Math.random() * 900000));
  const name = `e2e laporan ${code}`;
  const { data: dev } = await db
    .from("devices")
    .insert({
      organization_id: owner.org,
      name,
      kind: "mingle",
      short_code: `E2E-${code}`,
      pairing_code: code,
      pairing_expires_at: new Date(Date.now() + 60_000).toISOString(),
    })
    .select("id")
    .single();
  const id = dev?.id ?? "";
  try {
    const pair = await request.post("/api/booth/pair", {
      headers: { "x-forwarded-for": `e2e-${code}` },
      data: { code },
    });
    expect(pair.status()).toBe(200);
    const auth = { Authorization: `Bearer ${(await pair.json()).token}` };
    const status = {
      activeEventName: "Gathering e2e",
      camera: { kind: "lumix", connected: true, model: "DC-GH5" },
      battery: { pct: 15, charging: false },
      desk: {
        name: "Booth Rama",
        url: "http://172.16.1.21:47880",
        state: "unreachable",
        pending: 2,
        reason: "jawaban laptop tidak terbaca (printer.message: Invalid input)",
      },
    };
    const beat = async (logs?: object) => {
      const r = await request.post("/api/booth/heartbeat", {
        headers: auth,
        data: { appVersion: "0.1.30", status, ...(logs ? { logs } : {}) },
      });
      expect(r.status()).toBe(200);
      return (await r.json()) as { ok: boolean; report?: boolean };
    };

    // Heartbeat biasa: tidak ada permintaan laporan, tidak ada baris log.
    expect(await beat()).toEqual({ ok: true, report: false });
    // Error serius terkirim sendiri; token yang tercetak di log disamarkan server.
    await beat({
      kind: "error",
      lines: ["2026-12-19T12:03:00.000Z ERROR [meja cetak] 2 cetakan tertahan Bearer rahasia123"],
    });
    const errRow = await db
      .from("device_logs")
      .select("kind, lines")
      .eq("device_id", id)
      .eq("kind", "error")
      .single();
    expect(errRow.data?.lines[0]).toContain("Bearer ***");
    expect(errRow.data?.lines[0]).not.toContain("rahasia123");

    // Admin: kartu tablet menampilkan meja cetak & baterai + masalahnya, lalu Minta laporan.
    await login(page, owner);
    await page.goto("/admin/devices");
    const card = page.getByTestId("device-card").filter({ hasText: name });
    await expect(card).toContainText("Tidak tersambung");
    await expect(card).toContainText("2 cetakan tertahan · tidak tersambung: jawaban laptop");
    await expect(card).toContainText("Baterai tablet 15%");
    // Versi tablet (APK 0.1.x) dibandingkan dengan rilis Mingle, bukan installer laptop 0.6.x.
    await expect(card).not.toContainText("Versi aplikasi lama");
    await expect(card.getByTestId("device-report")).toContainText("1 error terkirim sendiri");
    await card.getByRole("button", { name: "Minta laporan" }).click();
    await expect(card.getByRole("button", { name: "Menunggu perangkat…" })).toBeDisabled();

    // Perangkat bertanya di heartbeat berikutnya, lalu mengirim log terakhir.
    expect(await beat()).toEqual({ ok: true, report: true });
    expect(
      await beat({
        kind: "report",
        lines: [
          "2026-12-19T12:00:00.000Z INFO [layar] attract",
          "2026-12-19T12:01:00.000Z WARN [meja cetak] http://172.16.1.21:47880: jawaban laptop tidak terbaca",
          "2026-12-19T12:03:00.000Z ERROR [meja cetak] 2 cetakan tertahan",
        ],
      }),
    ).toEqual({ ok: true, report: false });
    const asked = await db.from("devices").select("report_requested_at").eq("id", id).single();
    expect(asked.data?.report_requested_at).toBeNull();

    // Halaman Log: laporan terbaru paling atas, jam WIB, error ditandai.
    await page.goto(`/admin/devices/${id}/log`);
    await expect(page.getByRole("heading", { name: `Log ${name}` })).toBeVisible();
    const report = page.getByTestId("device-log").first();
    await expect(report).toContainText("Laporan diminta");
    await expect(report).toContainText("19.00.00");
    await expect(report).toContainText("jawaban laptop tidak terbaca");
    await expect(page.getByTestId("device-log").nth(1)).toContainText("Error terkirim sendiri");
    await page.setViewportSize({ width: 1230, height: 900 });
    await page.screenshot({ path: "test-results/device-log-desktop.png", fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: "test-results/device-log-mobile.png", fullPage: true });
    await page.goto("/admin/devices");
    await page.screenshot({ path: "test-results/devices-mobile.png", fullPage: true });
    await page.setViewportSize({ width: 1230, height: 900 });
    await page.screenshot({ path: "test-results/devices-desktop.png", fullPage: true });
  } finally {
    await db.from("devices").delete().eq("id", id);
    await owner.cleanup();
  }
});
