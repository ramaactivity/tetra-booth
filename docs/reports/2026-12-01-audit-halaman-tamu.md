# Audit halaman tamu `/s/{id}` — 1 Des 2026

Nilai Rama saat audit: **6/10**. Diuji di produksi (booth.tetraphoto.com) pada iPhone 14 (390 px) dan Pixel 7 (412 px)
dengan sesi asli:

- **2R strip:** Wedding Muhammed & Sa'adah, `ytDJPELzHz`.
- **4R:** Wedding Arif & Anne, `grYju5csWc`.
- **Polaroid:** Wedding Adel & Alpi, `prfQuHaybL`. Masa simpan event ini habis 8 Nov, jadi aset aslinya dari R2 ditempel ke
  halaman sesi 4R untuk menguji tata letak.

Kunjungan dan simpan saat uji tidak dicatat ke statistik acara (beacon diblok). Screenshot ada di scratchpad sesi
audit; yang penting dirangkum di sini.

## Sudah diperbaiki di audit ini (#356, b1d390d)

| | Temuan | Perbaikan |
|---|---|---|
| ✅ | Tombol **"Klaim Diskon 10% booking"** teks putih di atas putih (sejak jembatan warna #349). Tamu tidak bisa melihat penawaran: lead hilang. | Kembali ke tombol utama gelap. |
| ✅ | Tombol **"Simpan strip/foto/animasi ini"** di penampil foto hanya terlihat sebagai tulisan (graphite di atas latar penampil yang gelap). Juga kena di Guest Cam. | Semua tombol utama di penampil jadi pill terang. |
| ✅ | **Galeri acara dari link** memakai cetakan sebagai thumbnail, dibagi tab Strip/Original/Animasi dan dikelompokkan per jam. | Satu kartu per sesi = foto asli pertama, grid sama besar, saklar jam tanpa pengelompokan (sama dengan galeri booth #355). Galeri klien `/g` tidak berubah. |

## Temuan yang belum diperbaiki

### Sebagai tamu (scan QR di acara, sinyal sering lemah)

1. **2R strip tampil kecil** (±105 px lebar di iPhone) di tengah layar kosong. Wajah baru jelas setelah diketuk. Polaroid
   dan 4R lebih baik karena bentuknya lebar.
2. **Urutan foto membingungkan.** Kotak dua kolom diisi per kolom, jadi terbaca "Foto 1, Foto 4 / Foto 2, Animasi /
   Foto 3".
3. **Label "Foto 1" menutupi foto** (pil di pojok kiri bawah). Di galeri booth label sudah dipindah ke bawah foto.
4. **Polaroid: layar pertama penuh cetakan.** Petunjuk "Ketuk foto…" tertutup bar simpan, dan tidak ada tanda masih ada
   foto lain di bawah.
5. **Teks kecil**: 11 px untuk petunjuk dan tanggal, 13 px untuk penjelasan. Susah dibaca di dalam ruangan acara.
6. Sesudah daftar foto ada empat kotak dengan gaya berbeda bertumpuk: sembunyikan foto (garis putus-putus), lihat galeri,
   tag IG, promo. Terasa ramai dan tidak satu cerita.

### Sebagai owner

1. **Promo tamu tidak terlihat sejak #349** (sudah diperbaiki). Lead dan diskon sejak jembatan warna tayang kemungkinan
   turun; layak dicek di admin Leads.
2. Logo di kiri atas masih "T tetra" sementara, bukan logo Tetra resmi (kecuali event mengisi logo sendiri).
3. Halaman ini satu-satunya titik kontak Tetra dengan tamu sesudah acara. Ajakan ulasan Google dan IG sudah ada, tapi
   tenggelam di bawah.

### Sebagai desainer UI/UX

1. Masih banyak sisa v2: garis putus-putus, `layered` (bayangan geser), border ink, label `font-mono`. Warna sudah v4 lewat
   jembatan, bentuknya belum.
2. Hierarki: layar pertama = cetakan, lalu daftar foto, lalu tombol simpan. Bagus. Di bawahnya empat blok sekelas tanpa
   urutan prioritas.
3. Penampil foto berlatar gelap. Ini wajar untuk penampil layar penuh, tapi Rama pernah minta "jangan ada latar gelap"
   untuk layar hasil Mingle. Perlu keputusan Rama apakah aturan itu juga berlaku di sini.
4. Layar "foto sudah tidak tersedia" (Polaroid Iqbal & Ceca) sudah jelas dan sopan; kotak promo di bawahnya masih gaya v2.

### Sebagai programmer

1. Galeri publik sebelumnya memakai komponen galeri klien dengan mode `readOnly`. Sekarang terpisah (`SessionGallery`),
   jadi perubahan galeri klien tidak bocor ke tamu.
2. Urutan aset di galeri dulu menurut `id` (UUID acak), jadi "foto pertama" tidak pasti. Sekarang memakai `idx`.
3. Kotak animasi di daftar memuat GIF penuh (0,4–0,9 MB), bukan gambar kecil.
4. Sesi uji Mingle (`dwSuU3TJbE`) menampilkan "Foto 1/2/3" tanpa label cetakan "Strip" di daftar. Sesuai desain (strip
   tampil di atas), dicatat saja.

### Sebagai devops

1. **Layar pertama berat untuk data seluler:**
   - strip_web 0,9–1,9 MB (dimuat penuh dengan `fetchPriority=high`, padahal tampil ±400 px);
   - thumbnail foto ±180 KB per foto;
   - GIF penuh 0,4–0,9 MB;
   - video 2,3 MB yang langsung diputar.
2. **iPhone juga mengambil semua file ukuran penuh di latar** 0,6 detik setelah halaman terbuka (supaya share sheet
   tidak ditolak). Itu ±5–8 MB per kunjungan, walau tamu tidak menekan simpan.
3. R2 tidak memungut biaya egress, jadi biaya Tetra kecil. Yang menanggung adalah **kuota data tamu** dan waktu muat di
   venue yang sinyalnya penuh sesak.
4. URL gambar bertanda tangan berlaku 6 jam dan ada `onError → resign`. Halaman yang dibiarkan terbuka lama tetap pulih.

## Usulan langkah berikutnya

Prinsip: poles, bukan rombak. Mockup dulu, dinilai Rama, baru kode.

1. Strip 2R lebih besar di layar pertama, tanpa mengubah alur.
2. Urutan foto berbaris kiri-kanan (Foto 1, 2 / 3, 4 / Animasi), label pindah ke bawah foto seperti galeri booth.
3. Empat blok bawah dirapikan jadi satu kelompok berurutan: simpan & bagikan → sembunyikan → galeri acara → ajakan IG/
   ulasan → promo.
4. Buang sisa v2: garis putus-putus, bayangan geser, teks 11 px.
5. Strip di layar pertama memakai versi kecil, dan GIF di daftar memakai gambar diam (devops 1).
