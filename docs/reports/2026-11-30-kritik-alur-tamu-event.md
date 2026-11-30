# Kritik alur tamu mode event — Tetra Booth laptop (30 Nov 2026)

Permintaan Rama: "nilai desain alur foto dari awal sampai akhir masih 5/10, tolong di-enhance", dilihat dari sisi tamu, crew, owner, devops, programmer, dan frontend. Cakupan: mode event dulu (Photo Stage menyusul).

Metode: dua penilai terpisah (A = kritik desain dari screenshot asli + desain v2 + kode; B = detektor impeccable) ditambah C = review teknis. Screenshot diambil dari e2e booth 30 Nov (`attract`, `designs`, `canon`, `strip-zoom`, `guest-print`).

## Skor

| Heuristik Nielsen | Skor | Masalah utama |
|---|---|---|
| 1 Status sistem terlihat | 3 | Hitung mundur cuma lencana kecil tembus pandang di pojok; progres cetak palsu (12 dtk/lembar) |
| 2 Bahasa dunia nyata | 3 | Copy hidup, tapi tamu masih lihat "2×6", "4R", "Mode Event" |
| 3 Kendali tamu | 3 | Batal, Tunggu dulu, Ulangi, Kembali lengkap |
| 4 Konsistensi | 2 | Posisi Batal & tombol utama pindah-pindah antar layar; pill tembus vs solid campur |
| 5 Mencegah salah | 2 | Ketuk dobel bisa melompati layar; filter yang dipilih hilang kalau waktu habis |
| 6 Kenali, bukan ingat | 3 | Thumbnail & pratinjau terlihat |
| 7 Efisien | 2 | Pilih desain 2 ketukan; 7–8 layar per rombongan; layar QR menahan sampai 45 dtk |
| 8 Estetika & ringkas | 3 | Bersih, tapi peringatan crew/printer bocor ke layar tamu; ruang kosong di review |
| 9 Pulih dari error | 3 | Layar "Cetakan tertunda" jujur + QR tetap ada |
| 10 Bantuan | 2 | Tidak ada petunjuk di mana lensa, berapa jepretan, jeda antar pose |
| **Total** | **26/40** | Penilai A: **6/10**; Rama: 5/10 |

Detektor (B): 3 temuan (2 easing overshoot di Attract yang disengaja #105, 1 positif palsu di Photo Stage). Detektor hanya membaca kode, bukan layar terender, dan terbukti melewatkan serif/emoji di file uji, jadi "3 temuan" bukan bukti bersih.

## Kesimpulan

Bahasa visual v2 kuat dan khas Tetra (lolos uji "logo ditukar"). Nilai 5–6 datang dari **alur dan momen emosional**, bukan gaya:
1. **Hitung mundur kehilangan puncaknya** — angka ±190 px tembus pandang di pojok (dipindah dari tengah karena menutupi wajah), terlalu kecil untuk rombongan 1,5–2 m.
2. **Tidak ada momen "wah"** — strip berdesain (yang dijual ke klien) pertama kali tampil setengah layar di samping formulir jumlah cetak.
3. **Akhir sesi = formulir** — layar QR dengan progres palsu; aturan puncak-akhir terbalik.
4. **Status crew bocor ke tamu** — pill "Printer bermasalah, hubungi crew" di semua layar tamu, chip "Mode Event".
5. **Throughput** — ±65–130 dtk per rombongan + QR sampai 45 dtk → ±30–40 rombongan/jam.

## Bug nyata (C)

- Ketuk dobel di tombol kanan-bawah bisa melompati layar berikutnya (Review → Filter → Pilih cetak), tidak ada jeda masuk layar.
- Angka hitung mundur "Ngaca dulu" terus turun saat dialog Batal terbuka, lalu tampil angka basi (`Mirror.tsx:21-25`).
- Filter yang dipilih tamu dibuang kalau waktu habis (`SessionRunner.tsx` kasus filter → `"normal"`).
- Zoom di layar cek foto pakai `vw/vh` di dalam Stage yang diskalakan → terlalu kecil di 1366×768 (`Review.tsx:136`).
- Kanvas live view digambar ±56% lebih banyak piksel dari yang perlu di laptop skala 125% (`LiveView.tsx:92-97`).
- Kolom thumbnail hitung mundur menabrak tombol Jeda mulai 5 jepretan, tombol Batal mulai 6 (`Countdown.tsx:33-35`).

## Keputusan lama yang disorot penilai (permintaan Rama, tidak dianggap bug)

- **Cermin hasil foto bawaan nyala** sejak 14 Okt (#270): tulisan di backdrop, logo klien, dan kaos tercetak terbalik. LumaBooth/dslrBooth hanya mencerminkan live view.
- **Diam 30 dtk di Pilih cetak = tidak cetak** di mode event (#84).

## Rencana teknis aman (C, ±12 commit, ±1.000–1.400 baris)

0. Baseline `--shots` 4 mode × 4 ukuran layar (1920×1080, 1366×768, 1280×800, potret).
1. Bug di atas, satu commit masing-masing.
2. Pisahkan render layar tamu dari `SessionRunner.tsx` (800 baris) tanpa ubah perilaku.
3. Komponen bersama: `Button` ukuran md/lg/xl, `Pill`, `ScreenShell`, `OverlayDialog`, satu `Steps`; token warna yang masih hard-code.
4. Pisahkan logika dari tampilan (hitung mundur, timer pilih cetak).
5. Restyle urut risiko naik: Message → Review → Filter → Pilih cetak → QR → Pilih desain → Capturing → Ngaca/Hitung mundur → Attract.
Kontrak yang dijaga: fase `attract`, IPC `phaseChanged`, testid & nama aksesibel e2e, jalur crew/salvage, CSP offline (font & aset dibundel).
