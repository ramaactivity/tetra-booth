# Desain v4 "Lembut" — patokan semua aplikasi Tetra Booth

Dipilih Rama 30 Nov 2026 (DECISIONS #342) setelah tiga putaran mockup: v3 (keluarga v2) 6/10 → tiga arah premium
(Galeri, Sinematik, **Lembut**) → alur lengkap Lembut 7/10 → dipoles 8/10 ("cukup MVP-nya"). Menggantikan v2
(DECISIONS #45). Sejak #349 token v2 dijembatani ke nilai v4 (semua halaman senada); halaman dirombak satu per satu ke
bentuk v4 (pill, kerangka layar, komponen di dokumen ini). Kode baru memakai nama token v4; tidak ada layar baru gaya v2.

Sumber visual (bandingkan sampai sama):
- Booth, alur tamu event: `docs/design/booth-v4/C-lembut/alur-lengkap.html` + `jpg-alur/` (16 layar 1920×1080).
- Mingle tablet: `docs/design/mingle/v4-lembut/index.html` + `jpg/` (M01–M06, 1280×800).

Kenapa: v2 (pastel jenuh + garis tinta tebal + kartu berlapis) terbaca "aplikasi lucu", bukan booth kelas atas; Rama
menilai "kurang mewah" dan "terlalu ramai". v4 = identitas pastel Tetra versi dewasa: tenang, lapang, foto tamu pusat.

## Token (`packages/ui/src/tokens.css`, kelas Tailwind)

| Peran | Token | Hex |
|---|---|---|
| Kanvas layar | `canvas` | #F2F3EF |
| Permukaan / kartu / tombol kedua | `surface` | #FCFCFA |
| Teks utama, tombol utama | `graphite` | #23272B |
| Teks kedua | `graphite-2` | #5A6166 |
| Garis tipis, track | `hairline` | #E1E4DE |
| Tekan / tombol netral | `press` | #EEF0EB |
| Panel lembut, aksen | `sage` / `sage-2` | #D9E8DF / #C3DACB |
| Status aktif, cincin waktu | `sage-deep` | #3C705B |
| Tanda tangan tiga warna (garis kecil) | `sage-2` · `cream` · `blush` | #C3DACB · #EFE3BF · #F1D6C6 |
| Masalah yang tenang (cetakan tertunda) | `blush-soft` / `blush-deep` | #F7E7DD / #9A5536 |
| Kertas cetak | `print` | #FAFAF7 |

Bayangan: `shadow-soft` (permukaan), `shadow-float` (kertas/strip melayang), `shadow-over` (kendali di atas live view).
Easing: `--ease-soft` = cubic-bezier(.23,1,.32,1).

## Tipografi

Plus Jakarta Sans (variable, dibundel offline). Hanya skala ini: **24 / 32 / 40 / 56 / 84 / 128 / 176 px** (+148 angka
cincin hitung mundur). Display 600, isi 400, label 500. Tracking −0.045em di ≥128, −0.035em di 84, −0.025em di 56,
−0.015em di 40. Angka tabular. Teks yang dibaca tamu dari 2 m selama sesi ≥ 32 px. Nama acara: pecah di "&", maks.
3 baris, mengecil 176 → 104 px.

## Bentuk & komponen

- Radius: **999 untuk semua yang bisa disentuh**, **40 untuk permukaan**. Cetakan: sudut 6 px, foto di dalamnya 14 px.
- Tombol utama: graphite, teks #F6F7F3, tinggi 120, padding 56, teks 40/500. Tombol kedua: surface + garis dalam 2 px
  `hairline`, tinggi 96 (kecil 72), teks 32. Di atas live view: surface + `shadow-over`, tinggi 80. Tekan = scale .97
  (160 ms ease-soft). Tanpa garis tinta tebal, tanpa bayangan keras berlapis (`layered`/`pressable` = v2).
- Lencana hitung mundur ("knob"): lingkaran angka di dalam tombol yang **terjadi kalau waktu habis** (mis. Pilih cetak
  → "Nggak usah cetak 24"), dengan busur tipis yang menyusut.
- Pill info di atas live view: tinggi 72, teks 32/500, surface padat + `shadow-over`. **Tidak ada permukaan tembus
  pandang / blur** di atas video.
- Hitung mundur: cincin putih 216 px di tengah atas (dekat lensa), angka 148, busur 12 px `sage-deep` di track `hairline`,
  diapit pill "Lihat ke kamera" dan "Foto n dari N". Live view penuh layar; area di luar bingkai cetak diredupkan
  graphite 40%.

## Kerangka layar kertas (booth 1920×1080)

Jalan keluar (Batal/Kembali, tombol kedua kecil) di kiri atas kolom isi; **tombol utama selalu kanan bawah**, tepi
bawah di y=1008 (right 40); panel visual menempel margin 40 px (radius 40, `sage`); kolom isi mulai x=720. Satu aksi
utama per layar. Layar live view: kendali di kanan bawah (Tunggu dulu, Batal), info di atas.

## Aturan tetap

Sans-serif saja; tanpa gradasi, emoji, glassmorphism, grid kartu seragam, copy klise. Animasi lembut ≥ 160 ms, hormati
reduced motion, tanpa kilatan warna jenuh. Kontrol buatan sendiri (bukan kontrol bawaan browser). Copy tamu Bahasa
Indonesia santai-sopan, sesuai layout ("strip" untuk 2×6, "kartu/lembar" untuk 4R).

## Urutan migrasi

1. Booth alur tamu mode event (layar yang dinilai Rama). 2. Mingle tablet. 3. Booth photobox & Photo Stage.
4. Halaman tamu `/s`, galeri klien, TV live. 5. Admin & crew (Backstage). Tiap tahap: e2e hijau, screenshot
dibandingkan dengan mockup, Rama menilai.
