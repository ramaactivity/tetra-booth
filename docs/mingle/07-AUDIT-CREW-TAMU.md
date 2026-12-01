# 07 — Audit Tetra Mingle dari kacamata crew dan tamu (1 Des 2026)

Diminta Rama 1 Des: tamu juga boleh memotret sendiri dari tablet (dengan "Ngaca dulu" + hitung mundur), melihat hasil,
scan QR, dan seterusnya, karena tangan operator penuh (kamera + tablet + flash). Audit ini memerankan dua orang:
**crew** yang mengoperasikan, dan **tamu** yang difoto. Dasarnya: aplikasi versi 0.1.1 (semua layar v4), uji alat
30 Nov–1 Des (Pad 6 + Canon 60D, Huawei + Lumix GH5, DNP RX1HS), dan riset pesaing `06-RISET-PESAING.md`.

Arah baru ini mengubah spesifikasi lama (01 butir 5: "Tidak ada hitung mundur"). Kalau disetujui, keputusan dicatat
di DECISIONS dan 01 diperbarui.

## Ringkasan

| | Kondisi sekarang | Yang paling perlu |
|---|---|---|
| Crew | Alur pasang → acara → kamera → live sudah jelas. Kamera asli, meja cetak, update APK, dan mode crew jalan. | Cek siap sebelum acara, layar "Selesai acara", kunci layar supaya tamu tidak keluar app, galeri crew ke 8/10. |
| Tamu | Melihat diri di live view, hasil berbingkai, QR, nomor cetak. Tidak bisa memotret sendiri. Hasil hanya 6 detik. | **Tamu juga bisa memotret dari tablet** (bukan mode terpisah, satu layar dengan operator): tombol besar → Ngaca dulu → 3-2-1 → jepret. Layar hasil yang tamu kendalikan (Ulang, QR, Selesai). |

Rekomendasi urutan kerja: **P0** tamu memotret dari tablet + layar hasil tamu + kunci layar (2 sesi), **P1** cek siap,
layar Selesai acara, galeri "Foto tadi" untuk tamu (1–2 sesi), **P2** label rombongan, stasiun berbagi di TV,
filter, GIF (nanti, setelah P0–P1 dipakai di acara nyata).

## 1. Kacamata crew

### Yang sudah bagus
- **Persiapan sekali jalan**: pairing 6 angka, daftar acara offline, unduhan frame ada progresnya.
- **Kamera**: merek terpilih otomatis dari USB, panduan setelan per merek, live view 17–25 fps (60D), foto dari
  tombol kamera masuk 0,3–0,5 s, cabut-colok pulih sendiri, Canon tidak perlu menyalakan live view kamera manual.
- **Cetak**: meja cetak ketemu otomatis walau router memblok siaran, antrean tahan Wi-Fi putus, tidak dobel.
- **Mode crew**: PIN, riwayat dengan status cetak, Cetak lagi, QR lagi, update APK dari tablet.

### Masalah yang ditemukan saat uji (dan statusnya)
| Masalah | Akibat di acara | Status |
|---|---|---|
| Galeri Huawei membuka diri dan merebut kamera | Kamera "tidak bisa dibuka", crew bingung | Petunjuk di M03 + izin ditanya ulang. **Belum**: deteksi "-53" lalu tampilkan kalimat khusus "Tutup Galeri". |
| Canon nyangkut setelah app ditutup paksa | Harus matikan-nyalakan kamera | Petunjuk di M03. **Belum**: tombol "Sudah saya matikan-nyalakan" + hitung ulang. |
| AF lewat tablet 3–5 s di 60D | Tamu menunggu lama, foto bisa blur | Checklist Canon menyarankan MF. Penting saat tamu memotret dari tablet (lihat 3.4). |
| 19–20 acara klien tampil di daftar (acara "semua booth") | Salah pilih acara = foto masuk galeri klien lain | **Belum**. Usul di 1.4. |
| Laptop printer "done" walau DNP error | Tamu menunggu cetakan yang tidak keluar | Diperbaiki di kode (#344), menunggu rilis booth. |
| Tidak ada tanda kalau tablet di-tutup sampul / tidur | App berhenti, upload/cetak berhenti | `KeepAwake` sudah ada; **perlu** dicek di Huawei (layar mati sendiri saat uji). |

### Yang kurang untuk crew
1. **Cek siap sebelum acara** (P1, dari OurBooth): satu layar centang hijau: Kamera (model + jepret uji), Meja cetak
   (+ tombol cetak uji), Penyimpanan (sisa GB ≈ jumlah foto), Baterai tablet, Unggahan (online/offline), Versi app.
   Tombol "Cek ulang". Muncul setelah M03, bisa dilewati.
2. **Layar "Selesai acara"** (P1, sudah ditulis di 01 tapi belum dibuat): jumlah foto, sisa unggah (harus 0 sebelum
   pulang), sisa antre cetak, tombol "Unggah sekarang", peringatan kalau masih ada yang tertinggal.
3. **Kunci layar untuk tamu** (P0, wajib kalau tamu boleh menyentuh tablet): Android "sematkan aplikasi"
   (`startLockTask`) saat acara berjalan, keluar hanya lewat PIN crew. Tanpa ini tamu bisa menggeser ke Beranda.
4. **Daftar acara lebih aman** (P1): acara hari ini paling atas dan diberi label "Hari ini"; acara lain di bawah judul
   "Acara lain"; memilih acara yang bukan hari ini minta konfirmasi berisi nama + tanggal.
5. **Galeri crew ke 8/10** (P1): Rama memberi 7/10. Tanya layar terlemah lalu poles; kandidat: pilih banyak foto untuk
   cetak sekaligus, cari nomor ambil, ukuran ubin bisa diperbesar.
6. **Peringatan yang terdengar** (P2): bunyi pendek saat kamera lepas atau cetak gagal; crew sering tidak menatap
   layar karena layar menghadap tamu.

## 2. Kacamata tamu

### Yang sudah bagus
- Melihat diri sendiri di layar besar (live view penuh, tidak dicermin di hasil), arahan "Lihat ke kamera, ya".
- Hasil berbingkai cepat (± 1–2 s setelah jepret), QR ke halaman tamu, nomor ambil cetakan.

### Yang kurang
1. **Tidak bisa memotret sendiri.** Harus menunggu aba-aba operator; operator yang tangannya penuh susah memberi
   hitungan yang pas. Tamu juga tidak tahu kapan foto diambil (mata tertutup, belum siap).
2. **Hasil hanya 6 detik**, terlalu singkat untuk mengeluarkan HP, membuka kamera, scan QR. Tamu tidak bisa
   memperpanjang atau menutup sendiri.
3. **Tidak bisa ulang.** Kalau ada yang merem, tamu harus minta operator memotret lagi.
4. **Tidak bisa melihat foto tadi** setelah layar hasil hilang (yang bisa hanya crew lewat PIN).
5. **Tidak ada petunjuk untuk tamu** di layar live view (layar crew-centris: status unggah/cetak di atas).

## 3. Fitur baru yang diusulkan

### 3.1 Tamu memotret dari tablet (P0)
Tidak ada mode terpisah: operator dan tamu memakai **satu layar live view yang sama**, dua cara memotret selalu aktif:
- **Tombol rana kamera** (operator): seperti sekarang, langsung jepret, tanpa hitung mundur. Operator bisa memberi
  aba-aba mulut "3-2-1".
- **Tombol di tablet** (tamu): tombol besar "Foto sekarang" di tengah bawah layar (jangkauan tamu yang berdiri di
  depan tablet) → **Ngaca dulu** (opsional, live view + "Mulai" atau mulai sendiri setelah N detik) →
  **hitung mundur 3-2-1** dengan cincin besar + bunyi → **jepret dari tablet** → hasil.
- Tombol rana kamera yang ditekan selama hitung mundur **mengambil alih** (foto langsung, hitung mundur batal), supaya
  operator tetap "berkuasa" (pola OurBooth).
- Setelan per acara di admin (bagian Tetra Mingle): lama Ngaca dulu, Hitung mundur (3 / 5 detik), Suara hitung mundur
  (bawaan mati). Tidak ada pilihan "cara memotret": dua-duanya selalu aktif (keputusan Rama 1 Des).
  Crew bisa mengubah sementara dari mode crew (pola Backstage booth).
- **Pakai ulang komponen booth**: logika "Ngaca dulu" (#254) dan hitung mundur v4 (cincin, suara 3-2-1) sudah ada di
  `packages/booth-core/src/screens/Mirror.tsx` & `Countdown.tsx`. Ukurannya untuk layar booth 1920; ambil logika
  waktunya (jadikan hook bersama di booth-core), tampilan dibuat versi tablet 1280. Satu sumber, tidak disalin.

### 3.2 Layar hasil untuk tamu (P0)
- Kalau dipotret dari tablet: waktu tampil lebih lama (bawaan 60 detik, atur per acara) dan tombol **Selesai**.
  Kalau dari tombol kamera: tetap singkat dan jepretan berikutnya langsung memotong (operator sedang berkeliling).
- Tombol tamu: **Ulang foto** (jatah per acara: 0/1/2, sisa jatah terlihat — pola Zabooth/OurBooth; foto yang diulang
  tidak diunggah), **Cetak** (kalau acara mengizinkan tamu mencetak; batas per sesi), **QR besar** dengan kalimat
  "Scan pakai kamera HP". Buang hanya untuk crew (PIN) supaya tamu tidak menghapus foto orang lain.
- Hitung mundur di tombol Selesai memakai lencana "knob" v4 (pola booth: aksi yang terjadi kalau waktu habis).

### 3.3 "Foto tadi" untuk tamu (P1)
- Ketuk tumpukan foto di live view → galeri tamu (bukan mode crew): foto 20 terakhir acara ini, besar, geser
  kiri-kanan, tombol QR per foto. Tanpa cetak ulang/hapus/status (itu tetap di mode crew dengan PIN).
- Saklar per acara (privasi: di pernikahan biasanya boleh, di acara korporat mungkin tidak). Mode crew pindah ke tombol
  crew saja.

### 3.4 Catatan teknis yang menentukan rasa (P0)
- **Jeda rana**: jepret dari tablet di 60D = ± 1,1 s dengan fokus manual, 3–5 s kalau AF gagal. Hitung mundur harus
  memerintah kamera **sebelum** angka 0 sebesar jeda yang terukur per kamera (dikalibrasi dari uji K4), supaya "jepret"
  terjadi tepat saat angka habis. Untuk jepretan dari tablet, Canon lama disarankan MF.
- **Layar gelap saat jepret**: live view Canon hilang 1–3 s tiap jepret; tutupi dengan layar "Cekrek!" + foto beku
  terakhir, lalu langsung hasil.
- **Flash** tetap dipicu kamera (hotshoe), jadi aman dipotret dari tablet.

## 4. Perubahan tata letak / UI-UX
| Layar | Sekarang | Usul |
|---|---|---|
| M04 Live view | Pil status crew (unggah/cetak) di atas, tombol jepret kecil di kanan, tidak ada petunjuk tamu | Satu layar untuk operator & tamu: tombol besar "Foto sekarang" tengah bawah (tinggi ≥ 96, pill v4), petunjuk singkat di atas ("Ketuk, lalu bergaya — 3 detik"), status crew dikecilkan ke pojok. Tombol jepret kanan tetap untuk operator. |
| M05 Hasil | 6 s, Cetak + Buang | Dua varian: operator (singkat) dan tamu (lama, Ulang/Cetak/Selesai, QR besar). |
| M02 Pilih acara | Semua acara rata | "Hari ini" di atas + konfirmasi acara lain (1.4). |
| Baru: Cek siap | — | Chip hijau per komponen + Cek ulang (1.1). |
| Baru: Selesai acara | — | Ringkasan + sisa unggah/cetak (1.2). |
| Mode crew | Galeri 7/10 | Poles ke 8/10 setelah Rama menunjuk layar terlemah. |

Semua tetap v4 Lembut (`docs/design/v4/DESIGN.md`); mockup dulu, dinilai Rama, baru dikode (pola M07).

## 5. Yang bisa diambil dari pesaing
| Dari | Fitur | Ambil? | Modifikasi untuk Tetra |
|---|---|---|---|
| LumaBooth (Roaming Photographer Mode) | Rana kamera memicu sesi; menekan rana saat layar berbagi = sesi baru; hitung mundur boleh 0 | Sudah sama | Tambah jalur tablet dengan hitung mundur untuk tamu (mereka tidak punya untuk DSLR di Android). |
| LumaBooth (LumaShare) | Berbagi dipindah ke stasiun terpisah | Ya, versi kita | **TV live acara** menampilkan foto terbaru + QR-nya, jadi tamu bisa scan di TV kalau layar tablet sudah lanjut (P2). |
| OurBooth | Chip kesiapan + Cek ulang; HUD "foto dalam 5 dtk"; tombol kamera menang atas tap layar | Ya | Cek siap (1.1); tombol kamera membatalkan hitung mundur tablet (3.1). |
| OurBooth | Label grup per jepretan (meja/rombongan) | Nanti (butuh keputusan Rama) | Crew memilih label cepat sebelum jepret; galeri klien bisa difilter per meja (P2). |
| Zabooth / OurBooth | Jatah ulang terlihat di layar review | Ya | "Ulang foto (sisa 1)" di hasil tamu (3.2). |
| Zabooth | Filter LUT dengan pratinjau | Nanti | Booth sudah punya filter; tamu memilih 1 dari 3 filter di hasil (P2). |
| Simple Booth HALO / Snappic (pengetahuan umum, belum dibongkar) | Layar penarik (attract) berulang, ketuk untuk mulai, isi data tamu sebelum berbagi, GIF/boomerang | Sebagian | Attract tidak perlu (live view sudah menarik); data tamu (WA/email) opsional nanti karena perlu internet & izin; GIF dari burst sudah ada di "Fitur nanti". |

Keunggulan yang dipertahankan (tidak dimiliki pesaing): nomor ambil cetakan + antrean meja cetak, satu acara banyak
alat (booth + beberapa tablet + galeri/TV yang sama), kamera banyak merek di Android.

## 6. Keputusan Rama (1 Des, DECISIONS #351)
- Motret dari **shutter kamera** dan dari **tablet**. Ngaca dulu + hitung mundur **hanya** kalau dari tablet; dari shutter
  langsung jepret.
- Suara hitung mundur bawaan **mati**, bisa dinyalakan.
- Ulang maksimal **2× per foto**.
- Cetak **hanya oleh crew**.
- Galeri acara **live** selama acara; tablet menampilkan **QR galeri keseluruhan** (`/l/<slug>`) selain QR per foto.
- **Kunci layar** selama acara, keluar pakai PIN.

## 6b. Audit ulang: setiap bentuk frame dan jumlah slot (1 Des)

Rama minta tampilan tetap enak di semua ukuran frame. Dasarnya data asli: 52 layout acara di database
(1 Des 2026), dihitung per kertas, orientasi, jumlah slot, dan bentuk slot (L = mendatar, P = tegak, S = hampir kotak).

| Jumlah | Kertas & bentuk | Slot | Contoh |
|---|---|---|---|
| 10 | 2R strip (kertas 2×6 ×2: dua strip kembar) | 3 mendatar | Dinda & Rafi, Muhammed & Sa'adah |
| 7 | 4R portrait | 2 mendatar | Aisy & Bima, Hilmi & Syifa |
| 4 | 4R landscape | 1 mendatar | Outing 2026, Coca-Cola |
| 4+2 | 3×4 (dua 3×4 di satu 4R) | 1 tegak/kotak | 17 Oktober, Adel & Alpi |
| 3 | 4R portrait | 4 tegak (kisi 2×2) | Adit & Amel, Outing Unit 2 |
| 2 | 2R strip | 4 mendatar | Iqbal & Indi |
| 2 | 4R portrait | 1 besar + 2 kecil tegak | Captain Barbershop |
| 1–2 | lain-lain | campuran (mis. 4R landscape 4 slot beda ukuran) | Arif & Anne |

### Temuan
1. **Mingle sekarang mengisi semua slot dengan satu foto** (`bundle.ts`). Frame 2–4 slot (32 dari 52 layout) butuh
   2–4 jepretan per sesi. Keputusan Rama 1 Des: frame 3 slot = 3 jepretan; berlaku umum: jumlah jepretan = jumlah slot.
2. **Slot tegak memotong banyak.** Kamera memotret mendatar (3:2); slot 3:4 hanya memakai ±50% lebar foto, slot kecil
   Captain (317×375) juga. Tamu tidak tahu bagian mana yang hilang → live view wajib menampilkan **kotak potong sesuai
   slot yang sedang diisi** (M09a, M09b). Untuk frame yang mayoritas slotnya tegak, crew sebaiknya memutar kamera
   (catatan di Backstage; rotasi otomatis dari orientasi foto kamera = kerja kode tahap B).
   **Keputusan Rama 1 Des:** orientasi dipilih di awal acara (setelan acara). Bawaan **kamera landscape** (paling mudah
   secara teknis, dipakai sebisa mungkin); kasus khusus = **mode portrait** (tablet dan kamera tegak), layarnya dirancang
   terpisah nanti. Kotak potong di live view tetap dipakai di kedua mode.
3. **Strip & portrait kecil di layar hasil.** Strip 2R setinggi layar hanya ±190 px lebar → wajah kecil. Layar hasil
   jadi adaptif: cetakan + foto-foto sesi utuh di sampingnya, bisa diketuk ke layar penuh (M09c–e). Frame 1 slot cukup
   cetakan saja (M08d, M08k).
4. **Ulang foto di frame multi-slot** harus memilih fotonya; hanya slot itu yang diulang, jatah 2× per foto (M09f).
5. **Layar penuh**: pita atas 72 px disisakan untuk Tutup supaya tidak menutupi cetakan (M08g); cetakan tegak/strip
   ditemani foto asli di sampingnya (M08i, M08l).
6. **Galeri**: ubin seragam 3:2, cetakan utuh di tengah ubin (tidak dipotong), penanda jumlah foto (M09g).
7. **Peta kecil frame** (M09a/b) menggantikan deretan thumbnail generik: bentuk slot persis seperti frame, slot yang
   sudah terisi bergambar, slot berikutnya disorot. Bekerja untuk frame campuran mana pun.
8. 2R dicetak dua strip kembar di satu kertas; layar cukup menampilkan satu strip.
9. Tamu pergi di tengah sesi multi-slot (mis. baru 1 dari 3): setelah 60 detik tanpa aksi, sesi ditahan; crew memilih
   "Selesaikan dengan foto yang ada" (slot kosong diisi ulang foto terakhir) atau "Buang". Belum ada mockup.

**Putaran 2 layar hasil (1 Des):** M08/M09 dinilai Rama 6/10: "ketuk untuk lihat besar" tidak efektif. Foto besar
tidak boleh tersembunyi di balik ketukan. Dua arah di `m10-hasil-putaran2.html`: **A** penampil besar yang berganti
sendiri tiap 4 detik + deretan foto kecil di bawah (tombol ulang menempel di foto yang tampil, tanpa dialog);
**B** semua foto besar sekaligus dalam kisi, tiap foto punya tombol Ulang. Rama menolak keduanya ("gak ada yang
efektif") dan memutuskan: **slot di dalam cetakan langsung bisa diklik**. Putaran 3 = `m11-ketuk-di-frame.html`:
cetakan setinggi layar, tiap slot bernomor + garis tipis = tombol; ketuk → foto utuh terbuka besar dengan
"Ulang foto ini", panah/geser ke foto lain, cetakan kecil penanda posisi, "Kembali ke cetakan". Frame 1 slot:
tombol Ulang langsung di bawah cetakan.
Rama (putaran 3): konsep mulai sesuai tapi nilainya turun 1; angka di slot menutupi wajah. Arahan Rama → putaran 4 =
`m12-galeri-hasil.html`: tampilan utama **galeri foto** (foto utuh 840×560, panah + titik posisi, "Foto 2 dari 3"),
**tombol Ulang foto ini di bawah foto**, dan **chip Foto | Cetakan** di kiri atas untuk pindah ke tampilan cetak
(ketuk foto di cetakan → kembali ke galeri di foto itu). Tanpa angka di atas wajah. Jatah ulang habis = tombol pudar
dengan keterangan "jatah habis".
Putaran 4 naik 1,5 poin; masukan Rama: ruang kosong penting tapi di M12 terasa aneh (tidak padu), dan **jangan ada
latar gelap**. Putaran 5 = `m13-hasil-padu.html`: tiga blok saja — kotak foto tetap 912×608 (latar abu lembut, chip
Foto | Cetakan di dalamnya, ukuran sama di kedua tampilan sehingga tidak bergeser), baris bawah (posisi + Ulang foto
ini), dan satu panel kanan setinggi layar (QR di atas, Selesai di bawah). Ulang dan Selesai sejajar satu garis. Naik 1 poin lagi; chip Foto | Cetakan menutupi foto → dipindah ke baris bawah
(chip + posisi foto + Ulang foto ini), foto kini bersih kecuali panah.

### Aturan tampilan (dipakai kode tahap B)
- Bentuk cetakan ditentukan dari kanvas layout: landscape → cetakan selebar panggung; portrait/strip → cetakan setinggi
  panggung + foto sesi di samping (1 kolom untuk 2–3 foto, kisi 2×2 untuk 4).
- Kotak potong live view = rasio slot yang sedang diisi, dihitung dari `layout.slots[n]` (fit cover).
- Timer layar hasil 60 detik (atur per acara), berhenti saat layar penuh dibuka.

Mockup: `docs/design/mingle/v4-lembut/m08-tamu.html` (M08a–l) dan `m09-variasi-frame.html` (M09a–g); contoh cetakan
dari frame asli di `v4-lembut/contoh/`.

## 6a. Pertanyaan awal (sudah dijawab di atas)
1. Bawaan cara memotret per acara: **Dua-duanya** (tombol kamera + tablet)? Rekomendasi: ya.
2. Ngaca dulu bawaan: **mati** untuk mingle (tamu biasanya sudah siap) atau 3 detik? Rekomendasi: mati, bisa dinyalakan.
3. Hitung mundur bawaan **3 detik** dengan suara? Rekomendasi: ya.
4. Tamu boleh **Ulang**? Rekomendasi: 1 kali per foto.
5. Tamu boleh menekan **Cetak** sendiri? Rekomendasi: ikut setelan acara (cetak otomatis / tamu boleh / hanya crew),
   bawaan "hanya crew" supaya kertas tidak boros.
6. Galeri "Foto tadi" untuk tamu: bawaan **nyala**? Rekomendasi: nyala untuk wedding, bisa dimatikan per acara.
7. Kunci layar (sematkan aplikasi) saat acara berjalan: setuju?

## 7. Rencana kerja usulan
| Tahap | Isi | Perkiraan |
|---|---|---|
| A | Mockup v4: live view (operator + tamu), Ngaca dulu + hitung mundur tablet, hasil tamu (Ulang/Cetak/Selesai) → nilai Rama | 1 sesi |
| B | Kode P0: setelan acara + logika hitung mundur bersama + jepret dari tablet terkalibrasi + hasil tamu + kunci layar; uji di Pad 6 + 60D dan Huawei + GH5 | 1–2 sesi |
| C | P1: cek siap, Selesai acara, daftar acara "Hari ini", galeri "Foto tadi", galeri crew ke 8/10 | 1–2 sesi |
| D | Acara percontohan (MG6), lalu P2 sesuai masukan lapangan | — |
