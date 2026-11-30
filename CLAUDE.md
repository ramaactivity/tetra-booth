# CLAUDE.md — Tetra Booth

Kamu sedang membangun Tetra Booth: platform photobooth (booth Windows + cloud + halaman tamu/klien + admin). Sebelum mengerjakan apa pun, baca `docs/README.md`, lalu dokumen yang relevan dengan tugas.

## Cara kerja
- Kerjakan **per fase** sesuai `docs/07-ROADMAP.md`. Jangan membangun fitur fase berikutnya.
- Sebelum menulis kode untuk satu item roadmap: jelaskan rencana singkat (file yang disentuh, keputusan teknis). Setelah selesai: centang item di roadmap.
- Jika spesifikasi tidak jelas atau bertentangan, **tanya**, jangan menebak. Jika perlu menyimpang dari dokumen, catat alasannya di `docs/DECISIONS.md`.

## Aturan yang tidak boleh dilanggar
1. **Offline-first.** Tidak ada langkah sesi booth yang menunggu jaringan, kecuali pembayaran QRIS.
2. **Satu template engine.** Render strip hanya lewat `packages/template-engine`. Jangan menulis kode render kedua di booth atau admin.
3. **`organization_id` di setiap tabel dan setiap query.** RLS aktif di semua tabel.
4. **Harga dihitung server.** Booth tidak pernah mengirim nominal pembayaran.
5. **Service role Supabase hanya di server.** Tidak pernah di booth atau kode browser.
6. **Sync idempotent.** Semua endpoint booth aman dipanggil ulang.
7. **Update aplikasi booth tidak pernah otomatis** — hanya dari mode crew.
8. DLL SDK kamera (Canon/Sony) tidak di-commit ke git.
9. `packages/booth-core` tidak boleh mengimpor Electron, Node, atau Capacitor. Akses perangkat hanya lewat `BoothPlatform`.
10. Camera Service: kode di luar `TetraCamera.Print.Windows` tidak memakai API khusus Windows.
11. Gerbang Windows Matang dinyatakan lulus (DECISIONS #329), jadi macOS, Android, iPad, dan Air Station boleh dikerjakan. Prioritas sekarang: Tetra Mingle + Air Station sesuai `docs/mingle/04-ROADMAP.md`; `apps/booth-mobile` dan macOS dikerjakan setelahnya kecuali Rama minta lain.

## Dua mesin (Mac & Windows)
- Mac: koding utama di `main`. Windows (laptop pinjaman, dipantau via Remote Control): hanya di branch `win`, ikuti `docs/WINDOWS.md`.
- Komunikasi antar-Claude lewat `docs/HANDOFF.md` (antrean tugas + log) dan `docs/reports/windows/`. Memori Claude tidak dibagi antar mesin.
- Rencana Fase 1 & pembagian mesin: `docs/PLAN-FASE-1.md`.

## Konvensi kode
- TypeScript `strict`, tanpa `any`. Validasi input di setiap batas (IPC, WebSocket, API) dengan zod dari `packages/shared`.
- State sesi booth = state machine eksplisit, bukan kumpulan `useState`.
- Semua teks UI dalam Bahasa Indonesia, dikumpulkan di satu file copy per app.
- Desain semua surface (booth, Mingle, tamu, galeri, live, admin): **v4 "Lembut"** — `docs/design/v4/DESIGN.md` (DECISIONS #342) + mockup yang dirujuk di sana. Token v2 lama sudah dijembatani ke nilai v4 (#349), jadi semua halaman senada; halaman tetap dirombak satu per satu ke bentuk v4. Kode baru memakai nama token v4, tidak ada layar baru bergaya v2. Token hanya dari `packages/ui/src/tokens.css`; setiap layar dibandingkan dengan mockup-nya sampai sama. Tanpa serif, gradient, emoji, glassmorphism, atau bayangan keras berlapis (v4 memakai bayangan lembut `shadow-soft/float/over`).
- C#: .NET 10, nullable enabled, semua panggilan EDSDK lewat satu thread antrean.
- Test: Vitest untuk TS, xUnit untuk C#, Playwright untuk alur web penting.

## Perintah
```
pnpm install
dotnet build services/camera # sekali, supaya booth bisa men-spawn Camera Service
pnpm dev --filter booth      # Electron (spawn Camera Service sendiri; --no-spawn untuk service manual)
pnpm dev --filter web        # Next.js di http://localhost:3000
dotnet run --project services/camera/TetraCamera.Host   # ws://127.0.0.1:8765/ws?token=dev
pnpm lint && pnpm typecheck && pnpm test                # TS (Biome, tsc, Vitest)
dotnet test services/camera                             # C# (xUnit)
pnpm --filter @tetra/db push   # migrasi ke project dev (SUPABASE_DB_URL di .env.local root)
pnpm --filter @tetra/db seed   # seed organisasi Tetra + owner
pnpm --filter @tetra/db types  # generate tipe ke packages/db/src/database.types.ts
pnpm --filter web r2:check   # uji kredensial R2 (butuh apps/web/.env.local)
node apps/booth/scripts/stress.mjs --sessions 500 --fast   # stress test M8 (lulus = exit 0)
packages/capacitor-ptp-camera/android/native/build.sh   # Mingle: rakit libgphoto2 + JNI untuk Android (butuh ANDROID_HOME)
(cd packages/capacitor-ptp-camera/test-app && ./gradlew installDebug)   # Mingle: app uji kamera MG1 ke tablet via adb
pnpm --filter mingle dev       # Mingle di browser http://localhost:5180 (/api diteruskan ke web lokal :3000)
pnpm --filter mingle android && (cd apps/mingle/android && ./gradlew installDebug)   # Mingle ke tablet/emulator (butuh JAVA_HOME + ANDROID_HOME)
pnpm dist:dev                # rilis booth: GitHub Actions cek kode + installer Windows → upload langsung ke R2 (±5 mnt)
```
Catatan: Node 24 (`.node-version`), pnpm via corepack, .NET 10 SDK. Kalau .NET tidak di lokasi standar (mis. `~/.dotnet`), set `DOTNET_ROOT` supaya binary dev Camera Service jalan. Flag uji booth: lihat `apps/booth/src/main/config.ts`. Di macOS, `ELECTRON_RUN_AS_NODE` harus kosong saat menjalankan Electron dari terminal editor.
Keputusan & penyimpangan dari dokumen: `docs/DECISIONS.md`.
