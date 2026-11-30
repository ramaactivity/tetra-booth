import { expect, test } from "@playwright/test";
import { isEmergencyPin } from "@tetra/shared";
import { db, hasDb, login, makeUser } from "./admin-helpers";

/**
 * A2: tambah booth lewat panel bertahap (nama → kode → petunjuk booth → tersambung otomatis) → status booth
 * → sambungkan ulang (laptop diganti) → nonaktifkan dengan konfirmasi.
 */
test.skip(!hasDb, "butuh Supabase dev (apps/web/.env.local)");

test("tambah booth bertahap, tersambung, status online, sambung ulang, nonaktifkan", async ({
  page,
  request,
}) => {
  test.setTimeout(120_000);
  const u = await makeUser("owner");
  const name = `e2e booth ${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const pairWith = async (code: string, tag: string) => {
    const r = await request.post("/api/booth/pair", {
      headers: { "x-forwarded-for": `e2e-admin-${tag}-${code}` },
      data: { code },
    });
    expect(r.status()).toBe(200);
    return (await r.json()).token as string;
  };
  try {
    await login(page, u);
    await page.locator(`a[href="/admin/devices"]`).first().click();
    await page.getByRole("button", { name: "Tambah booth" }).click();
    const dialog = page.getByRole("dialog", { name: "Tambah booth" });
    await expect(dialog.getByTestId("pair-step-name")).toHaveAttribute("data-state", "active");
    await page.screenshot({ path: "test-results/admin-pair-1-name.png" });
    await dialog.getByPlaceholder("mis. Booth Iqbal").fill(name);
    await dialog.getByRole("button", { name: "Buat kode" }).click();
    const value = dialog.getByTestId("pair-code-value");
    await expect(value).toHaveText(/^\d{6}$/);
    const code = (await value.textContent()) ?? "";
    await expect(dialog.getByTestId("pair-countdown")).toHaveText(/^Berlaku (10:00|9:\d\d)$/);
    await expect(dialog.getByTestId("pair-step-booth")).toContainText("Ctrl+Shift+M");
    await expect(dialog.getByTestId("pair-step-booth")).toContainText("Sambungkan ke akun Tetra");
    await page.screenshot({ path: "test-results/admin-pair-2-code.png" });

    // Booth memakai kode → panel mendeteksi sendiri (poll) tanpa reload.
    let token = await pairWith(code, "new");
    await expect(dialog.getByTestId("pair-step-done")).toContainText(`${name} tersambung`, {
      timeout: 15_000,
    });
    await expect(dialog.getByRole("link", { name: "Buka daftar event" })).toBeVisible();
    await page.screenshot({ path: "test-results/admin-pair-3-done.png" });
    await dialog.getByRole("button", { name: "Selesai" }).click();
    await expect(dialog).toBeHidden();

    const beat = await request.post("/api/booth/heartbeat", {
      headers: { Authorization: `Bearer ${token}` },
      data: {
        appVersion: "9.9.9",
        status: {
          activeEvent: "andi-sari",
          activeEventName: "Andi & Sari",
          camera: { kind: "canon", connected: false, model: "Canon EOS 1500D" },
          printer: { name: "DNP DS-RX1", status: "error", message: "Paper end" },
          paper: { remaining: 12, capacity: 700 },
          failedPrints: 2,
          uploadPending: 3,
          lastError: "R2 PUT 503",
          diskFreeGb: 3.2,
        },
      },
    });
    expect(beat.status()).toBe(200);
    // Pantauan otomatis (tiap 20 dtk) tanpa reload manual.
    const card = page.getByTestId("device-card").filter({ hasText: name });
    await expect(card).toContainText("Online", { timeout: 30_000 });
    await expect(card).toContainText("v9.9.9");
    await expect(card).toContainText("Andi & Sari");
    await expect(card).toContainText("Canon EOS 1500DTidak terhubung");
    await expect(card).toContainText("DNP DS-RX1Error");
    await expect(card).toContainText("12 / 700 · menipis");
    await expect(card).toContainText("3 file");
    await expect(card).toContainText("3.2 GB");
    const issues = card.getByTestId("device-issues");
    await expect(issues).toContainText("Kamera tidak terhubung");
    await expect(issues).toContainText("Kertas tinggal 12 lembar");
    await expect(issues).toContainText("2 cetak gagal");
    await expect(issues).toContainText("Upload tersendat: R2 PUT 503");
    await expect(issues).toContainText("Disk tinggal 3.2 GB");
    await page.screenshot({ path: "test-results/admin-devices.png", fullPage: true });

    // Sambungkan ulang (laptop diganti / instal ulang): panel yang sama, kode baru, alasan dijelaskan.
    await card.getByRole("button", { name: "Sambungkan ulang" }).click();
    const again = page.getByRole("dialog", { name: `Sambungkan ulang ${name}` });
    await expect(again).toContainText("laptop booth diganti");
    const code2 = (await again.getByTestId("pair-code-value").textContent()) ?? "";
    expect(code2).toMatch(/^\d{6}$/);
    await page.screenshot({ path: "test-results/admin-pair-4-reconnect.png" });
    const old = token;
    token = await pairWith(code2, "again");
    await expect(again.getByTestId("pair-step-done")).toContainText(`${name} tersambung`, {
      timeout: 15_000,
    });
    await again.getByRole("button", { name: "Selesai" }).click();
    const stale = await request.post("/api/booth/heartbeat", {
      headers: { Authorization: `Bearer ${old}` },
      data: { appVersion: "x" },
    });
    expect(stale.status()).toBe(401);

    // Rilis bertahap: sakelar booth pilot tersimpan & tercatat.
    const pilot = card.getByRole("switch", { name: "Booth pilot" });
    await expect(pilot).toHaveAttribute("aria-checked", "false");
    await pilot.click();
    await expect(pilot).toHaveAttribute("aria-checked", "true");
    await expect
      .poll(
        async () =>
          (await db.from("devices").select("pilot").eq("name", name).single()).data?.pilot,
      )
      .toBe(true);

    // Lupa PIN: kode darurat yang tampil = kode yang dihitung booth dari token-nya (tanpa internet).
    await card.getByRole("button", { name: "Lupa PIN" }).click();
    const pin = page.getByRole("dialog", { name: `Kode darurat PIN · ${name}` });
    await expect(pin.getByTestId("emergency-pin")).toHaveText(/^\d{6}$/);
    const shown = (await pin.getByTestId("emergency-pin").textContent()) ?? "";
    expect(await isEmergencyPin(token, shown)).toBe(true);
    expect(await isEmergencyPin(old, shown)).toBe(false);
    await page.screenshot({ path: "test-results/admin-emergency-pin.png" });
    await pin.getByRole("button", { name: "Tutup" }).click();
    const audit = await db
      .from("audit_logs")
      .select("action")
      .eq("action", "device.emergency_pin")
      .eq("organization_id", u.org);
    // ≥1: React dev (StrictMode) memanggil efek dua kali; produksi sekali.
    expect(audit.data?.length).toBeGreaterThanOrEqual(1);

    await card.getByRole("button", { name: "Nonaktifkan" }).click();
    const confirm = page.getByRole("dialog", { name: `Nonaktifkan ${name}?` });
    await expect(confirm).toContainText("Foto dan sesi yang sudah terunggah tetap aman");
    await page.screenshot({ path: "test-results/admin-pair-5-deactivate.png" });
    await confirm.getByRole("button", { name: "Ya, nonaktifkan" }).click();
    await expect(page.getByTestId("device-card").filter({ hasText: name })).toHaveCount(0);
    const hb = await request.post("/api/booth/heartbeat", {
      headers: { Authorization: `Bearer ${token}` },
      data: { appVersion: "x" },
    });
    expect(hb.status()).toBe(401);
  } finally {
    const { data: mine } = await db.from("devices").select("id").eq("name", name);
    await db
      .from("audit_logs")
      .delete()
      .in(
        "target",
        (mine ?? []).map((d) => d.id),
      );
    await db.from("devices").delete().eq("name", name);
    await u.cleanup();
  }
});

// Tetra Mingle MG2: perangkat jenis tablet (DECISIONS #332).
test("tambah tablet Mingle: petunjuk tablet, pairing membawa kind mingle", async ({
  page,
  request,
}) => {
  test.setTimeout(90_000);
  const u = await makeUser("owner");
  const name = `e2e mingle ${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  await login(page, u);
  await page.locator(`a[href="/admin/devices"]`).first().click();
  await page.getByRole("button", { name: "Tambah booth" }).click();
  const dialog = page.getByRole("dialog", { name: "Tambah booth" });
  await expect(dialog.getByTestId("pair-kind-booth")).toHaveAttribute("aria-pressed", "true");
  await dialog.getByTestId("pair-kind-mingle").click();
  await expect(dialog.getByTestId("pair-kind-mingle")).toHaveAttribute("aria-pressed", "true");
  await dialog.getByPlaceholder("mis. Booth Iqbal").fill(name);
  await dialog.getByRole("button", { name: "Buat kode" }).click();
  const value = dialog.getByTestId("pair-code-value");
  await expect(value).toHaveText(/^\d{6}$/);
  await expect(dialog.getByTestId("pair-step-booth")).toContainText("Tetra Mingle di tablet");
  await expect(dialog.getByTestId("pair-step-code")).toContainText("Kode untuk tablet");
  await expect(dialog.getByTestId("pair-step-booth")).not.toContainText("Ctrl+Shift+M");
  await page.screenshot({ path: "test-results/admin-pair-mingle.png" });

  const r = await request.post("/api/booth/pair", {
    headers: { "x-forwarded-for": `e2e-admin-mingle-${Date.now()}` },
    data: { code: (await value.textContent()) ?? "" },
  });
  expect(r.status()).toBe(200);
  const body = await r.json();
  expect(body.kind).toBe("mingle");
  expect(body.shortCode).toMatch(/^M\d{2,}$/);
  const { data } = await db.from("devices").select("kind").eq("id", body.deviceId).single();
  expect(data?.kind).toBe("mingle");
});
