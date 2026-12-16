# 08 — Audit: Mingle + meja cetak dipakai sebagai mode Event (tablet di tiang)

16 Des 2026, sebelum uji di acara asli Sabtu 19 Des. Pertanyaan Rama: tablet Mingle dipasang diam di tiang seperti
booth mode Event (kabel lebih sedikit), tamu foto sendiri, cetak banyak, lanjut foto lagi, semua masuk galeri. Aman
nggak, Wi-Fi-nya aman nggak, soft file disimpan di mana, bisa ikut tersimpan di laptop nggak. Printer: DNP RX1HS.

Dasar audit: kode `apps/mingle/src` (desk.ts, upload.ts, sessions.ts, App.tsx, layar Live/Result), sisi laptop
`apps/booth/src/main/print-share.ts`, roadmap MG5–MG6, laporan uji Pad 6 30 Nov.

## 1. Rangkaian alat

```
Kamera DSLR ──USB──> Tablet di tiang (Mingle) ──Wi-Fi router sendiri──> Laptop (Tetra Booth, "Laptop printer") ──USB──> DNP RX1HS
                                   └──────────── internet (kalau router punya) ──> galeri (R2 + Supabase)
```

Kabel yang tetap ada: kamera ↔ tablet, daya kamera, daya tablet (lihat §3.1), laptop ↔ printer, daya laptop/printer.

## 2. Yang sudah aman ✅

| Hal | Kenapa aman | Bukti |
|---|---|---|
| Tamu foto sendiri dari tablet | Tombol di layar → Ngaca dulu → hitung mundur, slot berikutnya lanjut sendiri | B2 #359, audit live view #386 |
| Foto cepat beruntun | Jepretan diantrekan, tidak pernah ditolak; foto sisa sebelum layar hasil dibuang (bug foto ke-4 sudah ditutup) | #382, uji browser 15 Des |
| Foto tidak menunggu cetak/unggah | Tiga hal terpisah: simpan ke tablet (tanpa jaringan) → antrean cetak (Wi-Fi lokal) → antrean unggah (internet) | desk.ts / upload.ts |
| Wi-Fi putus sebentar | Tablet coba kirim ulang tiap 5 dtk; nomor job = ID sesi, laptop menolak job dobel → tidak pernah cetak dua kali | Uji asli 30 Nov: Wi-Fi laptop putus ±80 dtk, menyusul tercetak, nol lembar dobel |
| IP laptop berubah (router restart) | Tablet mencari laptop lagi lewat ID-nya (siaran + sapa tiap alamat /24) | #343 |
| Internet mati | Cetak tetap jalan (cukup Wi-Fi lokal). Unggah menunggu dan menyusul sendiri, idempotent | MG4/MG5 |
| Aplikasi tertutup di tengah sesi | Sesi baru dianggap ada setelah semua file tersimpan; sesi terbuka > 10 mnt dilepas ke antrean | sessions.ts |
| Laptop tidur | Tetra Booth menahan layar laptop tetap menyala selama app terbuka | kiosk.ts powerSaveBlocker |
| Laptop menerima banyak lembar sekaligus | Laptop menerima sampai 10 lembar per job dan antre di Windows; printer jalan berurutan | print-share.ts |

## 3. Risiko untuk Sabtu (urut paling bahaya)

### 3.1 ❌ Daya tablet & kamera — belum pernah diuji
- Pad 6 cuma punya **satu colokan USB-C** dan dipakai kamera → tablet **tidak ngecas** selama acara.
- Uji baterai 3 jam (live view + layar terang) **belum pernah dilakukan** (roadmap MG6). Hub USB-C yang bisa ngecas
  sambil OTG juga belum diuji di Pad 6.
- Kamera: live view terus-menerus lewat USB menguras baterai kamera jauh lebih cepat dari foto biasa.
- Persen baterai tablet hanya terlihat di Backstage; **layar foto tidak memberi peringatan** saat baterai menipis.

### 3.2 ❌ Cetak banyak belum ada
- Mingle selalu mengirim **1 lembar** per cetak (`x-tetra-copies: 1` dikunci di desk.ts). "Cetak lagi" di galeri
  menambah 1 lembar per ketukan.
- Mode Event booth: tamu memilih jumlah lembar (− n +) sampai batas per acara (`maxPrints`, bawaan 2).
- Laptop printer **sudah** menerima 1–10 lembar per job → yang perlu diubah hanya tablet (APK), tidak perlu rilis booth.

### 3.3 ❌ Soft file belum ada salinan di laptop
Lokasi file sekarang:

| Tempat | Isi | Catatan |
|---|---|---|
| Tablet, penyimpanan internal app (`files/sessions/{id}/`) | Foto asli resolusi penuh kamera + desain + lembar cetak | **Satu-satunya salinan resolusi penuh.** Hilang kalau app di-uninstall atau "Hapus data". Tidak terlihat di Galeri/File Manager Android |
| Cloud (R2) → galeri tamu/klien, Google Drive klien | Foto 2400 px, desain, thumbnail | Hanya setelah terunggah (butuh internet) |
| Laptop printer, `%APPDATA%\TetraBooth\sessions\lan-prints\` | **Hanya lembar cetak** sesi yang dicetak | Bukan foto asli, folder tersembunyi |

Bandingkan mode Event booth: foto asli resolusi penuh tersimpan di laptop booth. Mingle belum setara.

### 3.4 ⏳ Banyak versi belum diuji di Pad 6 + kamera asli
APK 0.1.5–0.1.14 (jeda antar slot, Backstage, layar hasil, live view, galeri, rana di semua layar, pilih acara, meja
cetak, sambung kamera) baru diuji di browser/emulator. Deteksi "DNP error = gagal" (#344) sudah dirilis di booth tapi
**belum pernah diuji dengan DNP yang dibuat error**. Mingle belum pernah dipakai di acara asli (MG6).

### 3.5 ⏳ Layar foto tidak memberi tahu kalau meja cetak hilang
Sejak #360 layar foto bersih tanpa status antrean. Kalau laptop tak terjangkau, tamu menekan Cetak, cetakan diam-diam
menunggu, dan crew di meja cetak tidak melihat apa pun (job belum sampai ke laptop). Masalah baru terlihat kalau crew
membuka Backstage di tablet.

### 3.6 ⏳ Antrean makin berat seiring jumlah sesi
Tiap 5 dtk antrean cetak **dan** antrean unggah membaca ulang `session.json` **semua sesi di tablet (semua acara, tidak
pernah dibersihkan)**, plus satu baca penyimpanan per job cetak. 300 sesi = ±1.200 panggilan ke sistem tablet tiap 5
dtk: memakan baterai & CPU yang sama dengan live view, dan makin parah tiap acara. Belum ada pembersihan sesi lama yang
sudah terunggah, belum ada peringatan penyimpanan hampir penuh.

### 3.7 ⏳ Hal teknis jaringan & printer (bukan kode)
- **Wi-Fi gedung sering memblokir antar-perangkat** → pakai router sendiri. Kalau router tanpa internet: cetak jalan,
  galeri menyusul setelah tablet dapat internet (app harus tetap dibuka sampai antre unggah 0).
- Wi-Fi 2,4 GHz di resepsi ramai (HP tamu) → pakai 5 GHz, router dekat meja cetak & tiang.
- **Kecepatan DNP RX1HS** jadi batas, bukan software: uji 30 Nov ±15 dtk dari Cetak sampai kertas keluar; tiap lembar
  berikutnya ±8–9 dtk (spek pabrik 4R). 4 lembar per sesi ≈ 35–40 dtk printer. Kalau tamu datang tiap 30 dtk dan
  tiap sesi cetak 4, antrean printer menumpuk (foto tetap jalan, cetakan keluar telat).
- Cetak mulai **setelah tamu menekan Selesai** (atau layar hasil habis waktu, bawaan 60 dtk dan diulang tiap tamu
  menyentuh layar). Tamu yang tidak menekan Selesai menunda cetakannya; tamu berikutnya yang memotret langsung
  melepasnya. Untuk tiang, layar hasil 20–30 dtk lebih pas.

## 4. Audit 6 hukum desain (alur tiang)

| Hukum | Temuan | Tindakan |
|---|---|---|
| **Jakob** | Tamu & crew sudah hafal pilih jumlah lembar − n + dari mode Event. Mingle tidak punya | Pakai Stepper yang sama dengan mode Event, batas dari setelan acara |
| **Hick** | Layar hasil sudah satu ajakan utama (Selesai) + Cetak bergaris. Menambah pilihan jumlah lembar menambah keputusan | Stepper hanya muncul kalau batas per acara > 1; nilai awal 1 (atau sesuai setelan), tidak memaksa memilih |
| **Miller** | Layar hasil: foto/cetakan, ulang, QR, cetak, selesai = 4 kelompok. Masih aman | Jumlah lembar ditaruh menempel tombol Cetak (satu kelompok), bukan baris baru |
| **Postel** | Wi-Fi putus, IP berubah, kiriman dobel: sudah toleran. Tapi masalah meja cetak & baterai diam-diam | Tampilkan satu baris masalah di layar foto hanya saat ada masalah (fakta + akibat) |
| **Fitts** | Tombol foto besar di tengah bawah, cocok untuk tiang. Crew tidak di dekat tablet → peringatan harus kebaca dari jauh | Peringatan di tepi atas, cukup besar, warna lembut (bukan kedip) |
| **Peak-End** | Puncak = foto jadi; akhir = "ambil di meja cetak". Akhir negatif terbesar: tamu ke meja cetak, cetakan tidak ada (meja cetak hilang / DNP error) | §3.5 + uji DNP error sebelum Sabtu |

## 5. Rencana perbaikan sebelum Sabtu

| # | Perbaikan | Butuh rilis | Status |
|---|---|---|---|
| P1 | Mode Event per tablet (crew di tiang) + jumlah lembar − n + seperti booth desktop | APK | ✅ dikode 16 Des (#395) |
| P2 | Peringatan di layar foto hanya saat masalah: baterai tablet < 20 %, meja cetak tak terjangkau dengan cetakan menunggu | APK | ✅ dikode 16 Des |
| P3 | Antrean ringan: daftar sesi disimpan di memori, file hanya dibaca saat berubah | APK | ✅ dikode 16 Des |
| P4 | Salinan soft file ke laptop lewat Wi-Fi (foto asli resolusi penuh + desain, folder per acara), antre setelah cetak | APK + rilis booth | ✅ dikode 16 Des (Gambar › Tetra Mingle) |
| P4b | Sisa memori + tombol buka folder foto di Backstage, salinan sesi ke Documents tablet, hapus foto acara lama yang sudah aman, Cetak lagi − n + di galeri | APK | ✅ 0.1.18 (#396) |
| P5 | Uji jalur asli: Pad 6 + 60D + laptop + DNP RX1HS, sesi cepat beruntun, cetak 3–4 lembar, cabut Wi-Fi, DNP dibuat error, baterai 1 jam | Rama + Claude | — |

Bawa ke acara (Rama): router sendiri (5 GHz), daya kamera tanpa baterai (dummy battery + adaptor, mis. Canon ACK-E6
untuk 60D) atau baterai cadangan, power bank / hub USB-C PD untuk tablet (diuji dulu di P5), kabel USB kamera cadangan.
