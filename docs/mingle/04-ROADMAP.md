# 04 — Roadmap Tetra Mingle

Milestone kecil, 1–2 per sesi. Tiap milestone ditutup dengan: tsc + lint + test hijau, uji jalur asli (tablet + kamera beneran bila menyentuh kamera), centang di sini, catat keputusan di `docs/DECISIONS.md`, update `docs/HANDOFF.md`, commit + push.

**Gerbang:** dibuka. Rama menyetujui Mingle (DECISIONS #328) dan menyatakan Gerbang Windows Matang lulus (DECISIONS #329), 30 Nov 2026.

## MG0 — Persiapan (tanpa kode fitur)
- [x] Rama menyetujui jalur paralel Mingle (pengecualian aturan #11) → DECISIONS + ubah `CLAUDE.md` #11. _(30 Nov 2026, DECISIONS #328)_
- [x] Rama mengecek versi Android & MIUI/HyperOS di tablet dan firmware GH5. _(30 Nov 2026: tablet ternyata **Xiaomi Pad 6**, Android 13, MIUI Pad Global 14.0.5, update tersedia; GH5 sudah firmware terbaru)_
- [x] Putuskan update tablet ke HyperOS sebelum MG1. _(30 Nov 2026: Rama pilih update dulu)_
- [ ] Rama meng-update Pad 6 ke HyperOS, lalu mematikan update otomatis; catat versi HyperOS & Android barunya di sini sebelum MG1.
- [x] Claude memasang JDK, Android command-line tools, platform-tools (adb), dan NDK di Mac tanpa sudo; catat versinya. _(30 Nov 2026: Temurin JDK 21.0.13 di `~/.local/opt`, cmdline-tools 15641748, platform-tools 37.0.3 / adb 1.0.41, NDK r30 (30.0.16248370), platform android-36, build-tools 36.1.0 di `~/Library/Android/sdk`; PATH di `~/.zshrc`. Cache uv/Spotify/updater dibersihkan dengan izin Rama supaya muat.)_
- [ ] Rama menyalakan USB debugging di Pad 6 (dipandu langkah demi langkah), tablet terdeteksi `adb devices`.

## MG1 — Bukti kamera di Android (risiko terbesar dulu)
App uji minimal (boleh jelek, tidak dirilis) di `packages/capacitor-ptp-camera` + app contoh.
- [x] Bangun libusb + libgphoto2 untuk Android (arm64). _(30 Nov 2026: `packages/capacitor-ptp-camera/android/native/build.sh` → libusb 1.0.30 + libltdl 2.5.4 + libgphoto2 2.5.34 (camlib ptp2), API 33, halaman 16 KB. Tambalan fd **tidak perlu**: libgphoto2 sudah punya `gp_port_usb_set_sys_device(fd)` → `libusb_wrap_sys_device`. DECISIONS #330.)_
- [ ] _(Siap uji 30 Nov 2026: app uji `packages/capacitor-ptp-camera/test-app` + JNI `android/native/ptpcam.c`; lulus uji asap di emulator Android 14 — camlib termuat, kenal 2.467 model. Angka ditulis ke `files/uji.log` di tablet.)_ Colok **Sony A7 III** → deteksi model → live view tampil di layar → jepret dari tombol kamera → JPEG penuh tersimpan di tablet. Catat fps live view dan waktu jepret → file.
- [x] Ulangi dengan **Canon 60D** (kamera tertua, colokan mini-USB). _(30 Nov 2026 di Pad 6 HyperOS 2.0.15: K1–K8 lulus — deteksi 53–70 ms, live view 17–25 fps, 57 foto tombol kamera tanpa hilang/dobel, cabut-colok pulih ±1 s, MF jepret-layar 1,1 s. Syarat Canon: output "TFT + PC" (disetel app). Laporan `docs/reports/mingle/2026-11-30-canon-60d.md`, DECISIONS #341.)_
- [ ] Kalau Sony tidak jalan lewat libgphoto2: putuskan port protokol Sony Tetra ke Kotlin (DECISIONS), lalu ulangi.

**Selesai jika:** Rama sendiri bisa mencolok A7 III dan 60D ke Pad 6 lalu melihat live view dan foto masuk setelah jepret.

## MG2 — Kerangka app & perangkat
- [x] `apps/mingle` (Capacitor + React + token `packages/ui`), `packages/platform-capacitor` (storage, SQLite, keep-awake). _(30 Nov 2026: kerangka + Android (Capacitor 8) jalan di emulator; platform-capacitor baru storage + file, SQLite & keep-awake di MG3 — DECISIONS #333.)_
- [x] Migrasi aditif: `devices.kind`, ~~`event_layouts.surface`~~, `sessions.pickup_code` (+ tipe `packages/db`). _(30 Nov 2026: 0038 diterapkan; `event_layouts` tidak dipakai kode, frame Mingle lewat bundle di MG4 — DECISIONS #332. Admin bisa menambah "Tablet Mingle", pairing mengembalikan `kind`.)_
- [x] Pairing tablet (kode 6 digit) sebagai perangkat `mingle`; tarik acara & bundle frame Mingle; offline setelahnya. _(30 Nov 2026: M01 + M02 sesuai mockup, diuji browser & APK emulator ke produksi. Frame khusus Mingle = MG4; sementara pratinjau memakai desain Photo Stage/layout utama.)_
- [x] Mockup M01–M05 disetujui Rama sebelum dikode (`02-DESIGN-NOTES.md`). _(30 Nov 2026: landscape disetujui sebagai MVP, nilai Rama 8/10 setelah 4 putaran (6,5 → 7 → 7,5 → 8). Sumber: `docs/design/mingle/Tetra Mingle M01-M05.html` + `screenshots/`. Portrait, foto contoh resolusi tinggi, dan pengembangan lanjutan menyusul.)_

## MG3 — Alur Mingle offline
- [x] M03 panduan sambung kamera per merek + label "Teruji Tetra"/"Didukung, belum diuji". _(30 Nov 2026, dengan kamera simulasi — DECISIONS #334)_
- [x] M04 live view + bingkai frame di atasnya + strip status fotografer. _(30 Nov 2026: live view asli Canon 60D di Pad 6 — JPEG per frame lewat `/_ptp/live` same-origin, bukan MJPEG localhost, DECISIONS #341. Stiker nama acara diperkecil atas masukan Rama.)_
- [x] Jepret dari tombol kamera → `template-engine` render (variabel `{pickup_code}`) → M05 hasil + QR + nomor pendek → kembali ke live view. _(30 Nov 2026, rana kamera simulasi; jepretan diantrekan)_
- [x] Simpan sesi & aset ke SQLite dalam satu transaksi; tidak ada langkah yang menunggu jaringan. _(30 Nov 2026: folder sesi + manifest ditulis terakhir, bukan SQLite — DECISIONS #334)_
- [x] **MG3 bagian 2:** plugin kamera native menggantikan kamera simulasi (simulasi tetap untuk browser & `VITE_CAMERA=sim`). _(30 Nov 2026: `PtpCameraPlugin` di apps/mingle + JNI MG1; terbukti di Pad 6 + 60D: tombol rana → hasil → unggah. P1 06-RISET-PESAING yang sudah masuk: pagar jepret ganda, tangga pemulihan live view tanpa menyerah, kemampuan kamera dari libgphoto2, merek terpilih otomatis dari USB + checklist Canon (MF, matikan-nyalakan), RAW dilewati, live view tidak dicermin. Belum: peringatan flash (P1 #7). DECISIONS #341.)_

**Selesai jika:** 100 jepretan beruntun tanpa internet di Pad 6, jumlah sesi = jumlah jepretan, jepret → hasil ≤ 3 detik.

## MG4 — Unggah & galeri
- [x] Antrean unggah memakai API booth (`03-TSD.md` §4.2), idempotent, berhenti saat offline. _(30 Nov 2026, diuji native ke produksi — DECISIONS #335)_
- [x] Sesi Mingle muncul di galeri tamu, galeri acara, galeri klien, dan TV live bersama sesi booth. _(30 Nov 2026: halaman tamu diuji di produksi; galeri/TV/ZIP lewat filter source)_
- [x] Admin: pilih frame Mingle per acara (`surface = 'mingle'`) dan setelan `events.settings.mingle`. _(30 Nov 2026: desain cetak Mingle + lama layar hasil + cetak otomatis, bundle `mingleLayout` — DECISIONS #337)_

## MG5 — Meja cetak (Air Station)
- [x] Mode stasiun di Tetra Booth laptop: server LAN + mDNS + pemasangan tablet. _(30 Nov 2026: memakai printer bersama #261 yang sudah ada — pencarian UDP + kode printer 4 angka, layar Meja cetak di tablet — DECISIONS #339)_
- [x] Tombol "Cetak" di M05 → job ke stasiun → DNP; antrean di tablet kalau stasiun hilang; nomor pendek tercetak. _(30 Nov 2026: diuji emulator → pusat printer asli dengan printer palsu; nomor ambil tampil di antrean meja cetak, tercetak kalau template memuat `{pickup_code}`)_
- [x] Uji cabut Wi-Fi → job menyusul tercetak tanpa dobel. _(30 Nov 2026 malam, Pad 6 + laptop "Booth Rama" + DNP RX1HS asli: 4 cetakan dikirim, Wi-Fi laptop diputus ±80 s (20:51–20:52), jepretan saat putus terkirim 0,8 s setelah laptop kembali, tidak ada lembar dobel, kertas keluar ±15 s setelah Cetak. Versi 10 menit dilewati atas keputusan Rama. Pencarian siaran UDP gagal di router rumah → tablet kini juga menyapa tiap alamat /24 — DECISIONS #343.)_
- [ ] Pusat menandai job "done" saat diserahkan ke antrean Windows, juga saat DNP error (lembar pertama 30 Nov tidak keluar, status tetap done) → tablet tidak tahu cetakan gagal. _(30 Nov 2026: Camera Service kini menunggu job keluar dari antrean Windows; hilang saat error = gagal, error dibereskan lalu tercetak = selesai — DECISIONS #344. Uji xUnit lulus; **menunggu rilis booth + uji di laptop dengan DNP yang dibuat error** sebelum dicentang.)_

- [x] Ketuk tumpukan foto di M04 → riwayat jepretan + cetak ulang (bagian M06 mode crew; masukan Rama 30 Nov). _(30 Nov 2026: mode crew M07 v4 — mockup dinilai Rama 7,5 → 8/10, lalu dikode: PIN 4 angka + kode darurat admin, riwayat dengan status cetak dari laptop printer, cetakan gagal dibuka di atas dengan Cetak lagi, detail foto + QR lagi. Diuji di Pad 6 dengan kamera simulasi; status cetak asli menunggu laptop printer menyala — DECISIONS #345.)_

## MG5b — Tamu & variasi frame (audit 07, DECISIONS #351 + #353)
- [x] **B1:** satu jepretan per slot frame ("Foto n dari N" + Batal), layar hasil M13 (galeri foto + chip Foto | Cetakan + Ulang foto ini per foto + QR + Selesai 60 dtk), unggah/cetak ditahan sampai tamu Selesai, paket dengan cetak (admin + mode crew). _(1 Des 2026, 99ea961: diuji di emulator dengan kamera simulasi + acara uji strip 3 slot; belum di Pad 6 + kamera asli.)_
- [x] **Galeri seragam (#355):** satu galeri untuk tamu & crew dari tumpukan foto di live view: grid 3 kolom foto asli per sesi + saklar jam, detail = layar hasil M13 versi galeri (QR sesi, Cetak / Cetak lagi tanpa batas + status cetak). Galeri di mode crew dibuang; mode crew = setelan + kartu "Buka galeri". _(1 Des 2026: diuji di emulator.)_
- [x] **B2 (#359):** tamu memotret dari tablet (Ngaca dulu + hitung mundur, suara bawaan mati), kotak potong sesuai slot + peta kecil frame di live view (M09a/b). _(1 Des 2026: dikode & diuji di emulator.)_
- [x] **Backstage (#357):** _(1 Des 2026: dikode & diuji di emulator — menu Ringkasan/Kamera/Meja cetak/Acara/Tablet, timer acara, Selesai acara → rekap serah terima, Tes jepret, mode tes, setelan per tablet yang sudah berfungsi (lama layar hasil, jatah ulang, cetak, cetak otomatis). Setelan Ngaca dulu / hitung mundur / suara / orientasi / kunci layar menyusul bersama B2/B3.)_ ganti Mode crew jadi Backstage sesuai mockup M14 + M16c/d: menu Ringkasan/Kamera/Meja cetak/Acara/Tablet, timer acara + Selesai acara → rekap serah terima, cek kamera + Tes jepret, setelan acara per tablet, mode tes.
- [x] **B3:** kunci layar acara ber-PIN (sematan layar Android dari Backstage), isian admin Ngaca dulu / hitung mundur / suara, QR galeri semua foto (tombol "Semua foto acara" di galeri, #355). _(1 Des 2026: diuji di emulator.)_
- [x] **Tampilan M17 (#360):** teks acara di layar foto diatur dari Backstage: 16 gaya font OFL per jenis acara (pernikahan/korporat/ulang tahun/event), teks ketik sendiri + sakelar, baris atas tagline/tanggal, posisi kiri/tengah/geser, ukuran, jarak, warna, gradasi, pratinjau layar penuh; live view tanpa pil antrean. _(1 Des 2026: dikode, diuji emulator, rilis APK 0.1.3 — belum diuji di Pad 6.)_
- [x] **Mode portrait** (tablet & kamera tegak, #353, #362): mockup M19 → dikode; setelan dashboard + Backstage, live view & foto diputar, semua layar acara versi tegak. _(1 Des 2026: diuji emulator; belum dengan kamera asli dipasang tegak.)_
- [x] **Kamera bawaan tablet (#363, M20):** sumber foto DSLR / tablet belakang / depan, pilih di layar sambung kamera & Backstage, tombol tukar kamera di live view. _(1 Des 2026: diuji emulator; belum di Pad 6.)_
- [x] Teks layout lebih lebar dari kotaknya tergambar meleset ke atas di WebView Android. _(1 Des 2026: penyebabnya `fillText(..., maxWidth)` di WebView; template-engine kini mengukur lalu memadatkan mendatar sendiri. Teks yang muat tetap dengan panggilan yang sama. Diuji: tes baru gagal di kode lama dan lulus di kode baru; emulator menampilkan nama acara uji di bawah foto.)_

## MG5c — Mode Event di tiang + salinan ke laptop (audit 08, DECISIONS #395)
- [x] Mode Event per tablet (Backstage → Acara → Cara pakai): layar hasil sama dengan mode Event booth desktop (Mau cetak berapa? − n +, Cetak & selesai, Selesai tanpa cetak), jumlah lembar sampai ke laptop printer. _(16 Des 2026: dikode, uji browser)_
- [x] Peringatan crew di layar foto saat laptop printer hilang dengan cetakan menunggu / baterai tablet < 20%; antrean cetak & unggah tidak lagi membaca ulang semua sesi tiap 5 dtk. _(16 Des 2026)_
- [x] Salinan soft file ke laptop printer: Gambar › Tetra Mingle › acara › nomor ambil (foto asli resolusi penuh, desain, cetakan), jalan setelah cetak. _(16 Des 2026: endpoint laptop diuji otomatis; butuh rilis booth + APK)_
- [ ] Uji jalur asli sebelum Sabtu 19 Des: Pad 6 + 60D + laptop printer + DNP RX1HS — sesi cepat beruntun, cetak 3–4 lembar, cabut Wi-Fi, DNP dibuat error, folder salinan di laptop, baterai 1 jam.
- ~~Jalankan `SessionRunner` booth-core penuh di tablet~~ — dibatalkan 16 Des: Rama "gak harus persis sama 100%, beda device, tentu ada penyesuaian". Mode Event tablet cukup menyamai inti alur (− n +, Cetak & selesai, QR) dengan penyesuaian tablet. _(APK 0.1.16: keterangan QR panel tegak, laptop printer lama tidak ditanya tiap 5 dtk)_

## MG6 — Uji semua kamera Rama & acara percontohan
- [ ] Jalankan matriks `05-KAMERA.md` untuk delapan kamera; ubah statusnya jadi "Teruji Tetra" satu per satu.
- [ ] Uji baterai: acara simulasi 3 jam (layar terang + live view) di Pad 6; uji hub USB-C yang bisa ngecas sambil OTG.
- [ ] Checklist acara Mingle (pola `docs/CHECKLIST-EVENT.md`): setelan MIUI "Tanpa batasan", Sony USB Power Supply mati, mode USB per kamera, router lokal.
- [ ] Satu acara percontohan (internal/teman) sebelum klien.

**Selesai jika:** satu acara nyata berjalan dengan Pad 6 + kamera Rama + meja cetak, tanpa foto hilang, semua sesi masuk galeri.

## Nanti (urut prioritas, dijadwalkan setelah MG6)
1. iPad: ImageCaptureCore, Sony dulu lalu Canon (`03-ARSITEKTUR.md` §3.3).
2. FTP tanpa kabel (A7 III, A7 IV).
3. Mode tanpa live view untuk kamera yang belum didukung live view-nya.
4. AI retouch di tablet (uji berpasangan dengan Piufoto dulu).
5. Rilis Play Store (US$25) / App Store (US$99/tahun).
6. Cari foto pakai wajah (sejalan "Temukan Foto Saya" Fase 5).
7. **Kirim ke WhatsApp dari layar hasil** (Rama 1 Des, khusus Mingle tablet): tombol "Kirim ke WhatsApp" → kartu popup
   isi nomor WA tamu (keypad angka custom, +62 otomatis) → "Kirim" langsung membuka WhatsApp di tablet ke nomor itu
   dengan foto terlampir → tombol kembali Android langsung balik ke Mingle. Catatan teknis: link `wa.me` tidak bisa
   melampirkan file; lampiran lewat Android share intent `ACTION_SEND` + `setPackage("com.whatsapp")` (+ extra `jid`
   nomor tujuan, perilaku tidak resmi, uji di WA & WA Business). Pesan terkirim dari akun WA yang login di tablet.
