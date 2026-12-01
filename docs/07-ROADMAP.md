# 07 — Roadmap

Prinsip:
1. **Windows dimatangkan dulu.** Fase 1–5 seluruhnya di Windows. macOS, Android, iPad, dan Air Station baru dikerjakan setelah Gerbang Windows Matang tercapai.
2. **Fase 1 harus bisa menggantikan LumaBooth di event nyata tanpa cloud.**
3. Fase berikutnya tidak dimulai sebelum kriteria selesai fase sebelumnya terpenuhi.

## Paralel sejak hari pertama (non-coding)
- [ ] Daftar merchant Xendit (verifikasi butuh waktu).
- [x] Download Canon EDSDK (daftar developer Canon). _(Disetujui 28 Sep 2026, EDSDK 13.20.21; 60D/700D/70D/600D didukung)_
- [ ] Siapkan laptop booth khusus test + 1 kamera + DNP + roll kertas test.
- [ ] Tentukan domain pendek.

---

## Fase 0 — Fondasi
- [x] Monorepo pnpm + Turborepo, lint, format, CI dasar.
- [x] `packages/shared`: tipe, skema zod, protokol Camera Service.
- [x] `packages/ui`: design tokens sesuai `08-DESIGN.md` (tema per event). _(2026-09-24: diganti token desain v2, DECISIONS #45; layar booth Fase 1 sudah v2)_
- [x] `packages/booth-core` + interface `BoothPlatform` + `packages/platform-electron` (hanya adapter Electron).
- [x] `packages/template-engine`: render 4R & 2x6x2 + test snapshot.
- [x] Supabase project dev: migrasi awal (semua tabel + RLS), seed organisasi Tetra. _(2026-09-24: `0001_init.sql` di-push ke project dev, owner tetrabooth.app@gmail.com di-seed, `/api/health` → `db:true`; RLS teruji: `pnpm --filter @tetra/db test`)_
- [x] Bucket R2 dev + custom domain media. _(2026-09-24: bucket `tetra-media-dev` + r2.dev publik, `pnpm --filter web r2:check` OK; custom domain ditunda, lihat DECISIONS #8)_
- [x] Skeleton `apps/booth`, `apps/web`, `services/camera` yang bisa jalan.

**Selesai jika:** template engine merender contoh layout identik di browser & Electron; `dotnet run` Camera Service menerima koneksi WebSocket dari booth. _(Terpenuhi 2026-09-23: hash `ae20f38c…` sama di Vitest, Playwright/Chromium, dan Electron; health check Electron → Camera Service OK.)_

## Fase 1 — Booth offline (mode event)
- [x] Kamera uji: webcam (renderer) + kamera simulasi; hot-folder fallback di Camera Service. _(M1 + M7, 2026-09-24; Canon EDSDK dipindah ke Fase 1b, DECISIONS #26)_
- [x] Camera Service: print lewat `WindowsPrinterAdapter` (4R & 2x6x2), status spooler. _(M4/W-009; cetak fisik DNP di Fase 1b)_
- [x] Supervisor & watchdog di Electron main. _(M3, 2026-09-24; verifikasi Windows W-013)_
- [x] Kiosk: auto-start, fullscreen, anti-sleep. _(M5, 2026-09-24: auto-start lewat toggle mode crew; verifikasi Windows W-016)_
- [x] State machine sesi: attract → countdown → capture → review/retake → compose → print select → printing → QR. _(M1, 2026-09-24)_
- [x] SQLite lokal, struktur folder sesi, output strip/original/thumb. _(M2, 2026-09-24; verifikasi Windows W-012)_
- [x] Mode crew: pilih event (dari file bundle lokal), cek kamera, test print, counter kertas, keluar kiosk. _(M6, 2026-09-24; keluar = tutup app sampai M5; verifikasi Windows W-014)_
- [x] Orientasi landscape & portrait. _(M1; diuji di jendela, uji layar booth asli menyusul)_
- [x] Logging lokal. _(M2: log harian, simpan 14 hari)_

**Selesai jika:**
1. Alur sesi lengkap berjalan di Windows dengan webcam, output tersimpan, print lewat `WindowsPrinterAdapter`.
2. Stress test otomatis 500 sesi (kamera simulasi) tanpa crash atau memory leak. _(Selesai 2026-09-25: W-024 500/500 sesi tanpa crash, tanpa tren memori; dinyatakan cukup oleh Rama, DECISIONS #53)_

## Fase 1b — Kamera DSLR (dipindah dari Fase 1, menunggu EDSDK & kamera)
- [x] Camera Service: Canon EDSDK (connect, reconnect, live view, capture). _(Kode 28 Sep, DECISIONS #111; jadi bawaan #141. 4 Okt 2026: event nyata Employee Day DSO full pakai Tetra Booth dengan 700D lewat EDSDK; 700D & 60D terbukti, QR di cetakan bisa dipindai, cetak ulang dari galeri jalan. digiCamControl dihapus, #168)_
- [x] Cetak fisik DNP RX1HS 4R & 2x6x2. _(W-022/W-023, 2026-09-25: tanpa tepi putih, offset terkalibrasi `7.335,6.70`; potong 2 inci hanya lewat dialog Printing Preferences, DECISIONS #59. 60D lewat digiCamControl + hot folder sebagai pengganti sementara EDSDK)_

**Selesai jika:**
1. Stress test otomatis 500 sesi semalaman tanpa crash, memory leak, atau kamera putus permanen (diuji di 600D dan 70D).
2. Dipakai di 1 event nyata dengan LumaBooth standby sebagai cadangan, tanpa perlu pindah ke cadangan. _(Terpenuhi 4 Okt 2026: event DSO. Kriteria 1 — stress test semalaman di kamera asli — belum dicatat.)_

## Fase 2 — Cloud + halaman tamu
- [x] Pairing device. _(N2, 2026-09-25: API + skrip owner + mode crew; DECISIONS #55–56)_
- [x] Pull event + bundle, cache offline. _(N3, 2026-09-25; DECISIONS #57)_
- [x] Antrean upload + presigned R2 + retry backoff. _(N4, 2026-09-25; DECISIONS #58; uji cabut internet 1 jam = N9 Windows)_
- [x] Heartbeat. _(N2/N5, 2026-09-25: tiap 60 dtk — versi, layar, event aktif, kamera, printer, kertas, antrean, error terakhir)_
- [x] Halaman tamu: state unknown/pending/ready/expired/removed, simpan via share sheet, branding event. _(N6, 2026-09-25: branding = nama & tanggal event; warna/logo menyusul admin Fase 3, DECISIONS #60)_
- [x] Tracking `qr_open`, `save`, `save_all`. _(N7, 2026-09-25: `POST /api/track`, 60/menit per IP)_
- [x] Sentry web + booth. _(N8, 2026-09-25: tanpa data tamu, DECISIONS #68)_

**Selesai jika:** di event nyata, ≥ 95% sesi ter-upload ≤ 5 menit saat online; tes cabut internet 1 jam lalu sambung lagi → semua sesi terkirim tanpa campur tangan.

## Fase 3 — Admin + klien + live
- [x] Auth & role (owner/admin/crew). _(A1, 2026-09-25: login email+sandi, guard anggota, RLS lewat klien user; undangan tim E7 + lupa kata sandi, DECISIONS #69)_
- [x] Daftar event, pengaturan event lengkap, penugasan device. _(A3, 2026-09-25)_
- [x] Editor template (overlay + slot + teks + font) dengan versi. _(A4 2026-09-25: menu Template, versi per simpan, event mengunci versi, DECISIONS #74)_
- [x] Halaman device. _(A2, 2026-09-25)_
- [x] Dashboard event: statistik, share analytics, status booth, grid + aksi massal. _(A5, 2026-09-25)_
- [x] Moderasi: sembunyikan/hapus + audit log. _(A5, 2026-09-25)_
- [x] Galeri klien: hero, timeline per jam, lightbox, favorit, slideshow, toggle galeri publik, hitung mundur. _(A7, 2026-09-25: semua kecuali toggle galeri publik = Fase 5; + download semua ZIP)_
- [x] Worker ZIP. _(A9, 2026-09-25: ZIP dirakit di browser dengan `client-zip`, tanpa worker server)_
- [x] Live slideshow realtime. _(A8, 2026-09-25: polling, bukan websocket)_
- [x] Cron retensi + lifecycle rule bucket. _(A9, 2026-09-25: Vercel Cron + `CRON_SECRET`; lifecycle R2 cuma abort multipart 7 hari, retensi diatur cron)_
- [x] Link klien: salin, buat ulang, cabut. _(A6, 2026-09-25)_

**Selesai jika:** satu event disiapkan 100% dari admin tanpa menyentuh file lokal, dan klien sungguhan menerima & memakai galerinya.

## Fase 4 — Mode photobox
- [x] Layout ganda per event + harga + harga lembar tambahan. _(2026-09-25: admin E3 mode + layout dijual + harga, DECISIONS #70)_
- [x] Flow pilih layout → pilih jumlah → QRIS → sesi dengan timer. _(2026-09-25: ikut desain v2 — paket dulu, tambahan cetak dibayar setelah foto, DECISIONS #70; e2e booth photobox)_
- [x] Xendit: buat QRIS, webhook, cek status cadangan, adapter `PaymentProvider`. _(2026-09-25: Payment Requests API; teruji dengan provider palsu, belum dengan kunci Xendit asli)_
- [x] Halaman transaksi & laporan omzet + export CSV. _(2026-09-25: E6)_
- [ ] Uji di lokasi dengan modem 4G.

**Selesai jika:** 100 transaksi nyata dengan ≥ 98% sukses tanpa bantuan crew dan rekonsiliasi cocok dengan dashboard Xendit.

## Fase 5 — Ekspansi
- [ ] Sony via **Camera Remote Command** (PTP, bukan Camera Remote SDK: SDK tidak mendukung A7 II/A7 III). Command mendukung A7 II, A7 III, A7 IV, A7 V, A7C, A6100/A6400/A6600/A6700; A6300/A6500 tidak didukung Sony (tetap hot folder). _(6 Okt 2026: S1–S5 selesai di Mac dengan kamera palsu, DECISIONS #169/#171, `docs/PLAN-SONY.md`; sisa uji hardware W-037…W-041, menunggu kamera Sony.)_
- [ ] Panasonic Lumix (GH5) via **Lumix Remote Control Library** (`Lmxptpif.dll`), dijalankan `CanonCamera` seperti EDSDK. _(8 Okt 2026: jepret, live view, AF/MF, setelan, unduh DLL dari cloud selesai di Mac dengan kamera palsu, DECISIONS #214; sisa uji GH5 asli W-043.)_
- [ ] Nikon D-series & Z via **Nikon SDK** (MAID3 klasik `Type0001–0031.md3` + Remote SDK v2 untuk Z baru), dijalankan `CanonCamera`. ±46 bodi (lebih lengkap dari LumaBooth). _(8 Okt 2026: selesai di Mac dengan kamera palsu, DECISIONS #216; sisa uji kamera Nikon asli W-044.)_
- [ ] Animasi (GIF/boomerang) di booth, halaman tamu, galeri. _(GIF foto sesi di booth + halaman tamu sudah dimajukan 2026-09-25, DECISIONS #62; galeri L3 2026-09-25, DECISIONS #72; sisa: boomerang/video live view, butuh kamera asli)_
- [x] Lead capture (gate/optional + consent) + export CSV dari admin. _(L1, 2026-09-25, DECISIONS #71)_
- [x] Galeri event publik untuk tamu. _(L2, 2026-09-25: `/s/{id}/galeri`, DECISIONS #72; QR di live slideshow → `/l/{token}`, DECISIONS #75)_
- [ ] Temukan Foto Saya (embedding di booth, pgvector, consent).

## 🚦 Gerbang Windows Matang

Syarat sebelum masuk Fase 6:

**Dinyatakan lulus oleh Rama 30 Nov 2026** (DECISIONS #329): booth Windows sudah berbulan-bulan dipakai di event dan dinilai matang & stabil. Butir di bawah tidak diverifikasi satu per satu; dibiarkan sebagai catatan.

- [ ] 10 event nyata berturut-turut (mode event) tanpa pindah ke LumaBooth.
- [ ] Mode photobox berjalan ≥ 1 bulan di lokasi tetap.
- [ ] Langganan LumaBooth dihentikan.
- [ ] Tidak ada bug kritis terbuka.

## Fase 6 — macOS
- [ ] Electron booth build macOS (signing & notarization).
- [ ] Camera Service di macOS: EDSDK versi macOS, Sony CRSDK macOS.
- [ ] `CupsPrinterAdapter` untuk DNP.
- [ ] Stress test 500 sesi di MacBook.

## Fase 7 — Air Station + Android + iPad
- [ ] Mode Air Station di app desktop (server LAN, mDNS, pairing, antrean print).
- [ ] `apps/booth-mobile` (Capacitor) memakai `booth-core`.
- [ ] `platform-capacitor`: kamera bawaan, SQLite, filesystem, keep-awake, kiosk/guided access.
- [ ] Print via Air Station.
- [ ] Rilis Android (Play Store/APK) & iPad (App Store/TestFlight).

**Selesai jika:** satu event berjalan dengan iPad/tablet Android di depan tamu + laptop Air Station + DNP, tanpa internet.

**Tetra Mingle** (tablet keliling, live view dari kamera, cetak lewat Air Station) direncanakan di `docs/mingle/` (DECISIONS #327), roadmap sendiri di `docs/mingle/04-ROADMAP.md`. Gerbang Windows Matang sudah dinyatakan lulus (DECISIONS #329); Mingle jadi prioritas pertama Fase 7 (DECISIONS #328).

## Fase 8 — Siap SaaS
- [ ] Onboarding organisasi baru (self-serve).
- [ ] Billing langganan & lisensi per device.
- [ ] White-label halaman tamu & galeri (domain & branding vendor).
- [ ] Integrasi Tetra Ops via API (booking → event otomatis).
- [ ] Hardening RLS + audit keamanan multi-tenant.

## Catatan ide (belum dijadwalkan, dari Rama 25 Sep 2026)
- **Kirim lewat AirDrop** (Rama 1 Des) untuk versi iPad (Fase 7) dan Mac (Fase 6): tombol AirDrop di layar hasil,
  tamu pakai iPhone menerima foto langsung tanpa internet. iPad lewat share sheet iOS (`UIActivityViewController`), Mac
  lewat `NSSharingService` AirDrop. Tidak ada di Windows/Android. Pembanding: OurBooth sudah punya tombol AirDrop di
  layar hasil iPad.
Gambaran kasar, disempurnakan saat fase photobox dibuka lagi (setelah Xendit):
- **Alur buka booth:** loading → pilih mode (Event / Photobox) → **login sesuai mode** → layar mode itu. Mode Event: yang masuk selalu crew Tetra (PIN/akun crew). Mode Photobox: bisa **partner** (mis. pemilik coffee shop tempat photobox ditaruh). Sekarang: pilih mode → event, tanpa login (DECISIONS #86).
- **Dashboard photobox per lokasi/partner:** tiap photobox (per lokasi kerja sama) punya halaman sendiri: jumlah sesi, uang masuk (QRIS), per hari/bulan, layout terlaris, lembar tambahan, dan bagi hasil dengan partner. Partner hanya melihat lokasinya (role baru `partner` + RLS per lokasi). Dasar data sudah ada: tabel pembayaran + halaman Transaksi E6 (DECISIONS #70).
- Yang perlu diputuskan nanti: skema bagi hasil, apakah partner bisa mengubah harga/desain, login partner di booth (PIN lokasi atau akun), laporan periodik (email/WA).
- **Diputuskan Rama (26 Sep):** harga paket per lokasi disepakati di awal; perubahan harga harus disetujui Tetra **dan** partner. Desain template di lokasi hanya oleh crew Tetra (partner tidak bisa mengubah). Ada pengecekan, perawatan & maintenance berkala. Dua tipe lokasi: **self-service penuh** (tanpa crew) dan **crew standby dari Tetra**. Skema & sistem sementara: DECISIONS #96 (dikerjakan setelah Midtrans; prioritas mode event). Satu aplikasi untuk kedua mode: #97.

