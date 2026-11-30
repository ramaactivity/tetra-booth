# 06 — Riset pesaing: OurBooth, Zabooth, LumaBooth (30 Nov 2026)

Bedah aplikasi pesaing untuk Tetra Mingle (permintaan Rama 30 Nov 2026). Tujuannya belajar arsitektur, UX, dan fitur. **Tidak ada kode, aset, atau teks mereka yang disalin ke repo ini.** Kunci/token yang ditemukan di paket mereka hanya dicatat keberadaannya, tidak dipakai, dan nilainya tidak ditulis di sini.

## Cara membongkar

| Aplikasi | Bahan | Cara | Hasil |
|---|---|---|---|
| **OurBooth** (Android 3.0.7, paket `com.thomasalfa.photobooth`) | `ourbooth-huawei.apk` + 25 screenshot Rama + situs/dokumen | unzip, tabel string DEX, **jadx 1.5.7**, `strings` di library native | Lengkap. Kode diacak (R8), sebagian method tidak terbaca; library native hanya dibaca simbol & string. Screenshot menunjukkan versi live 3.3.3 (APK sedikit lebih lama). |
| **Zabooth** (Windows 1.8.11) | `Zabooth-Setup.exe` (Inno Setup 6.7.0) + 15 screenshot tablet + panduan di zabooth.com | Installer dibongkar dengan Python (LZMA) tanpa dijalankan; DLL .NET dibaca string-nya | Windows lengkap. **APK Android tidak didapat** (semua mirror menolak/404); Android dari panduan resmi + screenshot. |
| **LumaBooth** (Lumasoft) | ±35 artikel bantuan, catatan rilis, halaman harga, bundle JS dasbor publik; APK 1.2.1 (XAPK dari Rama) | Baca dokumen + bundle publik; APK dibongkar jadx | Lengkap. APK = Kotlin + Jetpack Compose, kode diacak R8 tapi nama kelas model tetap terbaca. |

**Craft Anything** (github.com/storytold/craft-anything, Apache/MIT, ±46 ribu bintang, rilis Mac ditandatangani & dinotarisasi): CLI 0.6.1 dicoba. Mengenali installer Zabooth (Delphi + Inno Setup) tapi tidak bisa mengeluarkan isinya; untuk APK, jadx setara. Fitur "bikin ulang aplikasi" tidak dipakai (tidak menembus kamera/printer native, dan memakai kuota Claude). Cocok sebagai alat bantu cadangan.

---

## Ringkasan satu tabel

| | **Tetra Mingle** (rencana/terbangun) | **OurBooth** | **Zabooth** | **LumaBooth** |
|---|---|---|---|---|
| Platform mingle | Android dulu, iPad nanti | Android saja | Android saja | **iPad/iPhone/Mac saja** (Android tanpa DSLR) |
| Kamera DSLR di tablet | libgphoto2 2.5.34 via fd USB | **libgphoto2 2.5.34 via fd USB (sama persis)** | PTP lewat OTG (mesin tidak terbukti, APK tidak didapat) | iPad: SDK berbayar Cascable; Android: **tidak ada** |
| Live view mingle ke tamu | Ya (inti produk) | Ya | **Tidak ada** (diakui di panduan) | Ya (iPad) |
| Jepret dari tombol kamera | Ya (`onShutter`) | Ya, tombol kamera "berkuasa", tap layar diabaikan | Ya, satu-satunya cara | Ya |
| Kamera webcam / capture card HDMI | Belum | Ya (UVC) | Ya (UVC, Android Plus) | Kamera bawaan saja di Android |
| Cetak dari tablet | Meja cetak (laptop + DNP) via Wi-Fi lokal, MG5 | SELPHY SDK, Epson, IPP, thermal, **Assistant** (relay desktop, DNP/HiTi) | SELPHY, Epson, IPP/AirPrint, thermal; tanpa relay | IPP; DNP lewat **LumaBooth Assistant** (relay desktop) |
| Antrean cetak bernomor di meja | Ya (`pickup_code` M1-127) | Tidak ada | Tidak ada | Tidak ada |
| Database | Supabase (Postgres + Auth) | **Supabase** + API sendiri `api.ourbooth.app` | PHP sendiri `zabooth.cloud` | **Firebase** (Auth + Realtime DB) |
| Penyimpanan foto | Cloudflare R2 | **R2** (presign lewat Cloudflare Worker) | Server sendiri (14 hari) | Backblaze B2 + Bunny CDN |
| Penyimpanan lokal | Folder sesi + manifest | Room (SQLite) + MMKV + WorkManager | Cache + antrean unggah | Room (SQLite) + DataStore; antrean unggah hanya jalan saat aplikasi terbuka |
| QR sebelum unggah selesai | Ya (ID dibuat di tablet) | Tidak jelas | Tidak ("tersedia setelah diunggah") | **Tidak** (QR muncul ±2 dtk setelah unggah) |
| Pembayaran tamu | Midtrans (sandbox) | QRIS lewat akun **DOKU** milik penyewa | QRIS **DOKU** (halaman bayar DOKU di-scrape) | Stripe (langganan), tanpa QRIS |
| Harga | — (dipakai internal) | Rp99–289 rb/bln | Rp95–450 rb/bln | US$19,99/bln (2 perangkat) |

---

## 1. OurBooth — pesaing yang paling mirip arah teknis kita

### Kamera (paling penting)
- **Tiga sumber:** kamera bawaan (CameraX), webcam/capture card HDMI (pustaka AndroidUSBCamera + `libUVCCamera`), dan **DSLR/mirrorless lewat libgphoto2 2.5.34** rakitan sendiri. Jembatan JNI ±40 fungsi.
- **Cara buka USB:** fd dari Android `UsbManager` diteruskan ke libgphoto2 lewat `gp_port_usb_set_sys_device` — **persis jalur DECISIONS #330 kita.** Tanpa root.
- Manifest mendengarkan colokan USB untuk kelas PTP (6), UVC (14), printer (7), dan vendor Canon/Nikon/Sony/Fuji. Izin USB untuk mode mingle dipisah.
- **Cek kemampuan sebelum sambung:** verdict "Didukung / Tanpa live view / Generik / Tidak dikenal" + daftar kamera kompatibel di dalam aplikasi (dari tabel libgphoto2). Mode USB yang salah dijelaskan dalam bahasa Indonesia (Panasonic "PC (Tether)", Sony "PC Remote").
- **Live view native:** thread khusus mengambil JPEG preview → digambar ke `TextureView`. Di sela frame aplikasi mengecek event kamera, begitulah tombol kamera fisik terdeteksi saat live view jalan.
- **Tangga pemulihan:** pasang ulang viewfinder (≤ 4×) → restart pipeline (≤ 2×, sesi PTP dipertahankan) → **"preview menurun" (live view diparkir, foto tetap bisa)** → sambung ulang hanya kalau cek hidup gagal. Sony: live view diparkir saat diam, antrean event dikuras, "aliran senyap" → saran matikan-nyalakan kamera.
- **Flash eksternal (Godox):** pastikan EVF/live view kamera mati sebelum jepret; gagal fokus = flash tidak menyala (diperingatkan).
- **Jepret dari tombol kamera:** hasil FILE_READY / FIRED_NO_FILE / JPEG_NOT_RECEIVED / NEEDS_RECONNECT; RAW dari pasangan RAW+JPEG dilewati. Simpan di memori kamera (SDRAM), kecuali Sony yang memakai kartu+SDRAM supaya kartu tetap punya salinan.
- **Pagar jepret ganda:** kalau hasil jepretan sebelumnya belum pasti, aplikasi tidak pernah memicu jepret kedua (ADOPTED / PROVEN_NONE / RETRY_ERROR).
- Setelan ISO/bukaan/shutter/WB/ukuran lewat widget gphoto2; cek baterai saat sambung; log diagnostik per sesi. DSLR punya saklar mati jarak jauh (`feature_flags`).

### Printer
- Sistem plugin ±236 kelas: **Canon SELPHY** (SDK resmi USB & Wi-Fi, cek kaset kertas), **Epson** (encoder raster sendiri lewat LPD 515 / RAW 9100), **IPP** (AirPrint), **thermal ESC/POS**, Android Print (diblok untuk sesi berbayar).
- **OurBooth Assistant** (Windows/Mac, beta 0.3.5): relay desktop, ditemukan lewat mDNS `_ourbooth-assistant._tcp`, HTTP `/v1/status`, `/v1/devices/register`, `POST /v1/jobs`, `/v1/jobs/{id}`; cetak lewat driver OS (DNP/HiTi); 2 printer bergantian, folder per acara, cetak ulang. Ini **konsep yang sama dengan meja cetak MG5.**
- Antrean cetak berurutan + status **"hasil tidak pasti, kirim ulang diblok"** supaya tidak cetak dobel.

### Database & cloud
- **Supabase** (auth, Postgres, Realtime, Storage) + API sendiri `api.ourbooth.app/v1` (events, sessions/sync, frames, payments/qris, prints, share/email).
- **Foto ke R2**: URL presign dari Cloudflare Worker (subdomain `workers.dev` pribadi, juga jadi proxy AI ke Replicate). Kontrak unggah v2: manifest → presign (+Content-MD5) → PUT langsung → finalize, dengan "rearm/abort"; diluncurkan bertahap per persen perangkat.
- Lokal: Room (migrasi ≥ 74), MMKV, WorkManager (`UploadWorker` sebagai foreground service).
- Antrean aset lokal punya **lease** (attemptId, claimedAt, leaseUntil) + sha256/md5 per file.
- Remote config: feature flag, mode maintenance, versi minimal, persen rollout, `maxOfflineDays`.
- Tanpa Crashlytics/Sentry: log crash sendiri dikirim ke tabel `shared_logs`.
- Ditemukan di APK: kunci anon Supabase dan OAuth client id Google (wajar untuk aplikasi klien; tidak ada service-role key). Tidak dipakai.

### Fitur & tampilan
- Mode: Photo, Pas Photo (hapus latar), **Mingle Booth** ("Photographer Booth"), AI Photocard, AI Frame Studio, Virtual.
- Mingle: pustaka frame sendiri (landscape/portrait, 1800×1200, **slot QR tercetak di foto**), satu jepret per tamu, **label grup per jepretan** (meja/tim), state machine eksplisit yang menolak transisi ilegal, hasil untuk tamu yang sudah lewat dibuang.
- Bagus: **chip kesiapan sebelum mulai** (Penyimpanan / Kamera / Printer / Cloud / Paket + Cek ulang), penjelasan di bawah tiap saklar, checklist onboarding, panduan ukuran gambar, HUD "0/3 Pose · foto dalam 5 dtk", sisa jatah ulang terlihat.
- Kurang: pill TRIAL menutupi tombol, banner update dobel, form buat acara satu halaman panjang, bahasa campur, gaya serif + blob ramai.
- Harga: Starter Rp99 rb, Pro Rp139 rb (DSLR, webcam), Enterprise Rp289 rb (QRIS, 2 perangkat) + PPN.

## 2. Zabooth

### Kamera
- **Windows:** aplikasi **.NET 8 WPF** (Delphi hanya pembungkus installer). **Tanpa SDK pabrik sama sekali**: protokol PTP ditulis sendiri di atas Windows Portable Devices (driver bawaan Windows). Ekstensi per merek ditulis tangan: Canon (termasuk model lama), Sony PC Remote, Nikon, Fuji, Panasonic, OM. Live view Canon/Sony/Nikon dengan pemulihan otomatis; Fuji tanpa live view. Webcam lewat OpenCV.
- **Android Mingle: tanpa live view dan tanpa jepret dari tablet.** Fotografer menekan tombol kamera, aplikasi menarik JPEG, satu frame terkunci per sesi. Wajib JPEG atau RAW+JPEG. Kamera "sibuk" → tunggu; ulang = unduh ulang tanpa memicu rana.

### Printer
- Windows: spooler + driver (profil media Citizen, Fuji ASK, Kodak, Mitsubishi, Sinfonia, Epson, SELPHY). Status kertas habis/macet/tutup terbuka/offline dijelaskan ke tamu dengan bahasa biasa; **cetak tambahan berbayar diblok selama printer bermasalah**; peringatan "status tidak pasti, mungkin dobel".
- Android: cetak langsung tanpa PC (SELPHY, Epson L, IPP/AirPrint, thermal). **Tidak ada meja cetak/relay** di kedua platform.

### Cloud & bayar
- Backend **PHP sendiri** di `zabooth.cloud` (sebagian ditambal manual di server). Tanpa Firebase/Supabase/AWS/R2.
- Login terikat perangkat, kuota perangkat dicek server, **lease lisensi offline** dengan masa kedaluwarsa.
- Unggah lewat antrean latar + layar "Pulihkan unggahan"; galeri 14 hari.
- **QRIS DOKU** lewat halaman checkout DOKU di WebView2 + skrip yang mencari QR di halaman itu (rapuh — jangan ditiru).

### Fitur & tampilan
- Frame = PNG transparan dengan **slot terdeteksi otomatis** dari area transparan; ±17 frame bawaan (dibuat di Canva).
- Alur photobooth: bayar/voucher → frame → ≤ 10 jepretan → review dengan jatah ulang → pilih foto ke slot → filter LUT dengan pratinjau komposit → hasil Foto/Live/GIF + QR.
- Bagus: stepper onboarding 8 langkah, nomor slot di pratinjau frame, pratinjau komposit langsung, kotak notifikasi kesehatan perangkat yang langsung membuka setelan terkait, copy QR yang jujur.
- Kurang: kartu upsell permanen, saklar tanpa label, watermark TRIAL berat, thumbnail filter pakai foto stok, dialog polos.
- Harga: Android Rp95/130/275 rb, Windows Rp350/450 rb per bulan.

## 3. LumaBooth (Lumasoft)

### Kamera
- **Android: kamera DSLR/mirrorless tidak didukung sama sekali** (artikel bantuan resmi) — hanya kamera bawaan tablet. Mode keliling dengan DSLR hanya di iPad/iPhone/Mac.
- Apple: **SDK komersial Cascable** (v15), USB saja, Wi-Fi kamera wajib mati. Canon ±2015+, Nikon 2012+, Sony ±2019+ (Sony tanpa video/boomerang).
- **Roaming Photographer Mode:** rana kamera memicu sesi, foto turun otomatis; tekan rana saat layar berbagi = sesi baru; hitung mundur boleh 0; waktu layar berbagi 0 = berbagi diserahkan ke stasiun LumaShare; live view otomatis tidak dicerminkan; kamera tanpa live view → live view dimatikan dengan anggun. Tips: JPEG terkecil, burst mati, pakai flash.

### Printer
- Android: klien **IPP** sendiri + mDNS (tanpa layanan print Android).
- DNP/HiTi/Mitsubishi butuh jembatan: **LumaBooth Assistant** (Win/Mac, satu meja melayani banyak perangkat, status hijau di kedua sisi, tanpa internet) atau DNP WCM Plus.
- iPad M1+: cetak USB langsung ke DNP/Citizen/HiTi lewat driver sendiri (sisa media, error bahasa biasa, lanjut otomatis).
- **Kebijakan cetak per acara** (terbukti di bundle dasbor): cetak otomatis (mati), tombol cetak tampil, cetak ke dua printer, batas cetak acara (999), batas salinan per tamu (20). Printer kedua dipilih per layout. Android 1.2.0: **"Cetak tidak lagi menunggu unggahan."**
- Tidak ada nomor antrean atau tampilan antrean.

### Cloud
- **Firebase Auth + Realtime Database**; acara di `user/{uid}/event-setting/{eventId}`; **setiap tulisan dicap `device_id`, `updated_at`, `version` dalam transaksi** (supaya "diubah dari perangkat lain" terdeteksi).
- Foto di **Backblaze B2 + Bunny CDN**, semua domain di belakang Cloudflare; layout dikirim sebagai zip per acara; AI di `ai.fotoshare.co`; galeri `fotoshare.co`; SMS/email lewat relay sendiri; langganan lewat **Stripe** (bukan Play Billing).
- Antrean berbagi offline dengan SMS idempoten; QR baru muncul setelah unggah (±2 dtk); QR offline = 2 kode (gabung Wi-Fi lokal, lalu unduh). **LumaShare** menarik file dari booth lewat jaringan lokal dulu ("50–100× lebih cepat"), cloud sebagai cadangan.
- Bug yang pernah mereka alami: sesi pertama memakai layout bawaan karena layout acara belum terunduh (v1.1.2).

### Hasil bongkar APK Android 1.2.1
- **Kotlin + Jetpack Compose** (Hilt, Room, CameraX, Retrofit, Firebase). LumaBooth Android adalah *flavor* dari kode LumaShare Android.
- **Tidak ada kode kamera luar sama sekali**, termasuk yang disembunyikan: tanpa izin USB host, tanpa libgphoto2/libusb/UVC; sumber media hanya kamera bawaan. Setelan `roaming_photographer_mode` ikut disinkron dari cloud tapi **tidak dipakai** oleh kode mana pun (kemungkinan direncanakan, untuk kamera bawaan).
- **Printer:** klien IPP open source `de.gmuth.ipp` (ipp-client-kotlin) + pencarian mDNS `_ipp._tcp` / `_ipps._tcp`; status sibuk/error/batal dibedakan.
- **Protokol tablet → LumaBooth Assistant:** mDNS `_lumabooth-assistant._tcp`; cek hidup `GET /ping` (status hijau); cetak `POST /print_with_file` (multipart JPEG + jumlah salinan + geser x/y + skala). **Tanpa token, tanpa nomor job, tanpa endpoint status job** — hanya berhasil/gagal.
- **Unggah:** minta URL presign ke `w.fotoshare.co` → PUT langsung ke Backblaze B2 (file + thumbnail) → daftarkan → baru dapat ID → link `fotoshare.co/i/<id>`. Ini sebabnya QR mereka telat. Antrean di Room (`status`, `retry_count`, `retry_at`, `last_error`) tapi **tanpa WorkManager**, jadi berhenti kalau aplikasi ditutup.
- QR offline: server HTTP kecil (NanoHTTPD) di tablet menyajikan halaman unduh lewat Wi-Fi lokal.
- **Celah keamanan mereka:** kunci privat *service account* Google Cloud (untuk kirim log) ikut di dalam APK. Dicatat saja, tidak dipakai.

### Tampilan & harga
- Bagus: layar berbagi (cetakan besar di kiri, kolom tombol bulat di kanan), editor layar dengan undo/redo + panel layer, pemilih template dengan chip kategori.
- Kurang: editor layout tanpa snapping, dialog tamu hitam polos, QR telat, setelan di tablet lewat WebView yang butuh internet, banyak rilis hanya memperbaiki sinkron.
- Harga: US$19,99/bln (2 perangkat, Apple + Android), Windows US$49,99, LumaShare US$7,99. Bahasa Indonesia ditambahkan Nov 2026 → mereka mulai menyasar Indonesia.

---

## Posisi Tetra Mingle

**Celah yang terkonfirmasi:**
1. **LumaBooth tidak punya DSLR di Android**, Zabooth **tidak punya live view mingle**. Hanya OurBooth yang selevel (Android + libgphoto2 + live view).
2. **Tidak ada satu pun yang punya meja cetak bernomor antrean** (tamu ambil cetakan pakai nomor, kru tahu urutan). OurBooth & LumaBooth punya relay cetak desktop tapi tanpa nomor/antrean terlihat.
3. **QR yang bisa dipindai sebelum unggah selesai** — LumaBooth dan Zabooth menunggu unggahan.
4. **Satu acara, banyak alat**: booth laptop + beberapa tablet mingle + galeri/TV live yang sama. Pesaing lokal menjual per perangkat tanpa ekosistem acara.

**Pembeda teknis yang perlu dijaga:** live view jangan lewat jembatan base64 (OurBooth menggambar di TextureView native dan mencatat FPS-nya — tanda itu titik berat). Rencana kita MJPEG localhost → `<img>` sudah menghindarinya; ukur ≥ 15 fps di Pad 6 (matriks K2).

## Rekomendasi adopsi untuk Mingle (urut prioritas)

Status: **disetujui Rama 30 Nov 2026** ("sesuai rekomendasi", DECISIONS #338). P2 inti sudah jadi di MG5 (#339); P1 menunggu Pad 6 + kamera; item 16–17 tetap butuh keputusan Rama.

### P1 — plugin kamera native (MG3 bagian 2, menunggu Pad 6)
1. **Pagar jepret ganda**: jangan memicu jepretan baru selama hasil jepretan sebelumnya belum pasti (diadopsi dari OurBooth).
2. **Tangga pemulihan live view** sampai mode "preview menurun, tetap bisa jepret", baru sambung ulang kalau kamera benar-benar tidak menjawab. Cocok dengan uji K6 cabut-colok.
3. **Cek kemampuan sebelum sambung** (Didukung / Tanpa live view / Belum dikenal) → mengisi label "Teruji Tetra / Didukung, belum diuji" di M03 dari daftar libgphoto2.
4. **Checklist setelan per model** (tabel JSON kecil): Canon USB "Remote Control" & Exposure Simulation mati saat pakai flash, Sony "PC Remote" + USB Power Supply mati, Panasonic "PC (Tether)", Nikon fokus manual, Wi-Fi kamera mati, JPEG terkecil/sedang, burst mati. Ditampilkan saat gagal sambung (bahasa Indonesia).
5. **Target simpan**: memori kamera, kecuali Sony = kartu + memori supaya kartu tetap menyimpan salinan. Lewati RAW pada RAW+JPEG.
6. **Live view tidak dicerminkan** + matikan otomatis untuk kamera yang tidak bisa streaming (mode tanpa live view, "Nanti" #3 di roadmap).
7. Flash: peringatan kalau live view kamera menyala saat pakai speedlight (Godox) dan saat fokus gagal.

### P2 — meja cetak (MG5, sudah di roadmap)
8. **Status "terhubung" hijau di tablet dan di meja cetak**, mDNS `_tetra-station._tcp` + **cadangan ketik IP**, peringatan kalau Wi-Fi venue memblok antar-perangkat (isolasi AP) → bawa travel router. Bentuk protokolnya mirip LumaBooth Assistant (`GET /ping`, `POST` job multipart) **plus yang mereka tidak punya**: token pemasangan, id job idempoten, nomor ambil, dan endpoint status job.
9. **Status "hasil tidak pasti → jangan kirim ulang otomatis"** (OurBooth & Zabooth) di samping antrean idempoten.
10. **Cetak tidak pernah menunggu unggahan** (LumaBooth 1.2.0).
11. **Kebijakan cetak per acara** di `events.settings.mingle`: cetak otomatis, batas cetak acara, batas salinan per tamu (dari LumaBooth). Dua printer bergantian = nanti.
12. Sisa kertas/ribbon + error DNP dalam bahasa Indonesia di meja cetak (Camera Service sudah punya sebagian).
13. Keunggulan kita yang dipertahankan: **nomor ambil cetakan** + tampilan antrean (cetak ulang/batal) di meja.

### P3 — data & operasional
14. **Blokir mulai acara sampai frame Mingle acara itu terunduh** (bug LumaBooth v1.1.2). Sudah sebagian: M02 mengunduh bundle dulu.
15. **Chip kesiapan sebelum mulai** (Kamera / Penyimpanan / Meja cetak / Cloud) di M03/M04, dengan tombol Cek ulang (OurBooth).
16. **Label grup per jepretan** (meja/rombongan) — opsional, berguna untuk galeri klien wedding (OurBooth). Perlu keputusan Rama.
17. **Slot QR tercetak di foto** (OurBooth) — template-engine sudah bisa menaruh teks `{pickup_code}`; QR di cetakan = tambahan elemen QR. Perlu keputusan Rama.
18. Log diagnostik per sesi dikirim ke server saat online (OurBooth `shared_logs`) — untuk menganalisis gagal kamera di lapangan.
19. Saklar mati jarak jauh untuk fitur kamera + versi minimal aplikasi (remote config).

### Jangan ditiru
- Scraping halaman checkout DOKU (Zabooth), server ditambal manual, kartu upsell permanen, watermark TRIAL, setelan yang hanya bisa diubah online (LumaBooth), proxy AI lewat worker pribadi, gaya visual ramai (OurBooth).

## Untuk Tetra Booth (laptop), dicatat untuk nanti
- Cadangan kamera **PTP generik lewat WPD** untuk merek tanpa SDK (Fuji, Panasonic, OM), seperti Zabooth — Sony kita sudah lewat WPD (#169).
- Error spooler printer dalam bahasa biasa + blokir cetak tambahan berbayar saat printer bermasalah (Zabooth).
- Import frame PNG dengan **deteksi slot otomatis** dari area transparan (Zabooth).
- Pembanding harga B2B: Zabooth Rp95–450 rb, OurBooth Rp99–289 rb per bulan (lebih murah dari Gabooth Rp550 rb).
- Pembayaran: DOKU SNAP QRIS API dicatat sebagai cadangan Midtrans (memori proyek `payment-doku-option`, diparkir Rama).

## Sumber utama
- OurBooth: APK 3.0.7 (jadx), ourbooth.app, halaman Assistant.
- Zabooth: installer 1.8.11, [zabooth.com](https://zabooth.com/), panduan [Mingle](https://zabooth.com/panduan/?slug=mulai-mingle-booth), [kendala kamera Mingle](https://zabooth.com/panduan/?slug=kendala-kamera-mingle), [printer](https://zabooth.com/panduan/?slug=pengaturan-printer), [kamera USB/DSLR](https://zabooth.com/panduan/?slug=kamera-usb-dslr), [offline](https://zabooth.com/panduan/?slug=offline).
- LumaBooth: [Play Store](https://play.google.com/store/apps/details?id=co.lumasoft.lumabooth), [catatan rilis](https://dslrbooth.com/releases/), [pusat bantuan](https://support.lumasoft.co/en/), [roaming](https://www.lumabooth.com/roaming_photography), [harga](https://www.lumabooth.com/pricing), [USB direct printing](https://www.lumabooth.com/blog/usb-direct-printing-ipad).
