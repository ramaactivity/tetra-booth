# 00 — Brief Tetra Mingle

Disusun 30 Nov 2026 dari riset bareng Rama (Piufoto, OurBooth, LumaBooth, MingleBooth, foto referensi setup di lapangan). Paket ini mengikuti format dokumen Markas (00–05) tapi tinggal **di dalam repo Tetra Booth**: Mingle adalah aplikasi baru di monorepo yang sama, bukan proyek terpisah (DECISIONS #327).

## Ringkasan

**Tetra Mingle** = aplikasi tablet (Android dulu, iPad menyusul) untuk **mingle photobooth**: fotografer keliling acara membawa kamera DSLR/mirrorless dengan tablet terpasang di bawahnya, **layar tablet menghadap tamu** dan menampilkan live view dari kamera. Tamu melihat dirinya di layar, fotografer menjepret, foto langsung berbingkai, muncul QR untuk diunduh, dan dikirim ke meja cetak.

Hubungannya dengan Tetra Booth mengikuti pola LumaBooth (dslrBooth di PC + LumaBooth di tablet + satu cloud):

| Alat | Untuk | Posisi |
|---|---|---|
| Tetra Booth (laptop Windows) | Booth yang diam di satu tempat | sudah jalan |
| **Tetra Mingle (tablet)** | Booth yang keliling | baru |
| Meja cetak / Air Station (laptop + DNP) | Menerima antrean cetak dari tablet lewat Wi-Fi lokal | Fase 7, dimajukan untuk Mingle |
| Web Tetra (admin, galeri tamu, galeri klien, TV live) | Sama untuk semua alat | sudah jalan |

Satu akun, satu acara: acara yang sama bisa punya booth laptop dan beberapa tablet Mingle sekaligus, dan semua fotonya masuk ke galeri & TV live yang sama.

## Keputusan hasil diskusi (30 Nov 2026)

1. **Letak:** aplikasi `apps/mingle` di monorepo Tetra Booth, memakai `booth-core`, `template-engine`, `shared`, `db`, API & database yang sudah ada (pilihan Rama).
2. **Setup lapangan:** tablet di bawah kamera, layar menghadap tamu, live view wajib (foto referensi Rama: Photoplace, POV wedding, monopod dengan Sony + flash).
3. **Kamera:** **semua kamera Rama wajib jalan** (Canon 60D, 600D, 700D, 750D, Lumix GH5, Sony A7 II, A7 III, A7 IV), plus sebanyak mungkin kamera lain. Detail di `05-KAMERA.md`.
4. **Platform:** Android dulu; tablet uji = **Xiaomi Pad 6** milik Rama (Android 13, MIUI Pad Global 14.0.5, dicek 30 Nov 2026; awalnya tertulis Pad 6). iPad menyusul setelah Android lolos event nyata.
5. **Label jujur di aplikasi:** "Teruji Tetra" (sudah dicoba di kamera asli) vs "Didukung, belum diuji" (dari daftar pustaka).
6. **Tanpa SDK pabrik di tablet:** kamera diajak bicara lewat protokol PTP lewat kabel USB (pustaka open source libgphoto2 di Android), bukan DLL vendor.

## Kenapa ini layak dibangun

- **Pasar:** harga sewa mingle di Jakarta ±Rp1,9–2,5 juta per 2–3 jam (halaman vendor, sebagian promo). Vendor lokal masih kirim softcopy lewat Google Drive; galeri Tetra (QR per foto, TV live, ZIP) sudah lebih unggul.
- **Celah pesaing:**
  - LumaBooth: roaming dengan kamera luar hanya di iPad; di Android cuma kamera bawaan tablet.
  - OurBooth: Mingle hanya di Android; di iPad belum ada. Windows lemah.
  - MingleBooth: hanya kamera Sony. Canon & Panasonic tidak didukung. Masih rilis kandidat (v1.0.0-rc.4, 15 Nov 2026).
  - Tetra bisa menutup ketiganya: Android + iPad + semua merek kamera + nyambung ke booth laptop.
- **Aset yang sudah ada:** mesin frame, alur sesi, sinkron offline, galeri, TV live, dan protokol Sony (`docs/PLAN-SONY.md`) tinggal dipakai ulang.

## Batas platform (ditulis terang)

- **Live view butuh "bahasa" tiap merek.** Tanpa SDK pabrik tetap bisa, tapi tiap keluarga kamera (Canon, Sony, Panasonic, Nikon, Fuji) punya perintah PTP sendiri. libgphoto2 sudah memuat sebagian besar; sisanya ditulis sendiri.
- **iPad:** libgphoto2 berlisensi LGPL dan sulit dipakai di App Store. Di iPad, protokol ditulis sendiri di atas ImageCaptureCore (jalur kamera bawaan Apple, iPadOS 13+), memakai libgphoto2 sebagai referensi protokol, **bukan salin kode**. Akibatnya daftar kamera iPad selalu tertinggal dari Android. OurBooth pun belum membuka Mingle di iPad.
- **Xiaomi Pad 6 cuma punya satu colokan USB-C** (USB 3.2 Gen 1, cukup cepat untuk live view): selama kamera dicolok, tablet tidak bisa dicas kecuali hub USB-C yang bisa ngecas sambil OTG ternyata didukung (wajib dites).
- **HyperOS di beberapa HP Xiaomi punya saklar OTG yang mati sendiri setelah 10 menit tidak dipakai** (FAQ Xiaomi untuk Redmi Note 14 Pro+). Belum tentu ada di Pad 6; kalau ada, kamera bisa "lepas" saat fotografer jeda. Dicek di MG1.
- **Fokus Canon 60D/600D lambat saat live view** (±1 detik). Akalnya: fokus manual dikunci di ±1,5–2 m, bukaan f/5.6–8 (wajib dites).
- **Sony bisa menyedot listrik tablet** lewat kabel. Matikan "USB Power Supply" di menu kamera.
- **MIUI suka mematikan aplikasi** di latar. Aplikasi wajib diatur "Tanpa batasan" di setelan baterai.
- **Play Store** US$25 sekali (APK langsung juga bisa). **App Store** wajib Apple Developer US$99/tahun.

## Yang perlu diputuskan Rama sebelum kode ditulis

1. **Izin melompati gerbang.** `CLAUDE.md` aturan #11 dan Roadmap "🚦 Gerbang Windows Matang" melarang Android/iPad/Air Station sebelum Windows matang (10 event berturut-turut tanpa LumaBooth, photobox ≥ 1 bulan, dsb.). Mingle butuh jalur paralel yang tidak menunggu gerbang itu. **Disetujui Rama 30 Nov 2026** (DECISIONS #328); aturan #11 kini punya pengecualian khusus Mingle + Air Station.
2. **Cetakan sampai ke tamu lewat apa:** tamu ambil di meja cetak (nomor pendek di cetakan), atau kru mengantar? Default rancangan: ambil di meja, nomor pendek tercetak.
3. **Siapa yang memutuskan dicetak:** semua jepretan otomatis dikirim ke meja cetak, atau fotografer pilih dulu? Default rancangan: fotografer tekan "Cetak" (hemat kertas, buang foto mata tertutup). **Diputuskan Rama 30 Nov 2026: fotografer tekan Cetak** (DECISIONS #331).

## Pertanyaan yang belum terjawab (dicek saat eksekusi)

- ~~Versi Android tablet~~ → Xiaomi Pad 6, Android 13, MIUI 14.0.5; ada update tersedia (kemungkinan HyperOS/Android 14). Versi Android minimal app: ~~13~~ 12 sejak 30 Nov (tablet Huawei HarmonyOS 4.3 = Android 12, DECISIONS #347).
- ~~Firmware GH5~~ → sudah versi terbaru kata Rama (≥ 2.3, syarat libgphoto2 terpenuhi).
- ~~Apakah libgphoto2 terbaru mendukung live view A7 II/A7 III/A7 IV~~ → tercantum (jepret + live view) di libgphoto2 2.5.34 `library.c`; tinggal dibuktikan dengan kamera asli di MG1. Pertanyaan awal: apakah libgphoto2 terbaru mendukung live view A7 II/A7 III/A7 IV dalam mode PC Remote (tabel lama gPhoto belum mencantumkan). Kalau tidak, pakai protokol Sony milik Tetra (`PLAN-SONY.md`) yang di-port ke Kotlin.
- Hub USB-C yang bisa ngecas sambil OTG di Pad 6. _(Riset 30 Nov 2026: tidak ada laporan uji Pad 6 + hub; FAQ Xiaomi hanya menyarankan hub dengan input daya sendiri dan menyebut pengisian lewat hub lebih lambat. Uji dulu hub USB-C ber-PD-in yang sudah ada; beli hanya kalau gagal. Ukur juga apakah baterai Pad 6 cukup untuk acara 2–3 jam tanpa hub — mungkin hub tidak perlu.)_
- Kualitas AI retouch di tablet vs Piufoto (uji berpasangan dengan 100 koin gratis Piufoto). Bukan milestone awal.

## Sumber riset

- OurBooth: https://ourbooth.app, https://ourbooth.app/feed/doc/mingle?lang=en
- LumaBooth roaming: https://support.lumasoft.co/hc/en-us/articles/32613988406683-Roaming-Photographer-Mode
- MingleBooth: https://minglebooth.id, https://minglebooth.id/billing
- Piufoto: https://www.piufoto.com/features, https://www.piufoto.com/pricing
- Tabel kamera gPhoto: https://gphoto.sourceforge.io/doc/remote/
- Riset pesaing sebelumnya: `../riset-bisnis-2026-10/competitors-saas.md` (di luar repo, folder `TETRA BOOTH APP`)
