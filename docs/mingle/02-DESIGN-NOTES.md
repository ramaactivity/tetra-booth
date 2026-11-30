# 02 — Catatan Desain Tetra Mingle

Pelengkap `docs/08-DESIGN.md` (desain v2), bukan pengganti. Token hanya dari `packages/ui/src/tokens.css`. Tanpa serif, gradient, emoji, atau shadow blur. Semua teks Bahasa Indonesia, dikumpulkan di satu file copy untuk app Mingle.

**Wajib sebelum menulis UI:** pakai skill desain yang terpasang (trio impeccable + emil-design-eng + taste-skill, ditambah antislop-ui/antislop-layoutmobile untuk tablet) dan sebutkan di laporan. Setiap layar dibuat mockup dulu (pola `docs/design/v2/`), disetujui Rama, baru dikode.

## Konteks layar

- Tablet **menghadap tamu**, dipegang di bawah kamera pada gagang/monopod (foto referensi Rama). Jarak pandang tamu 1–2 m, sering berkelompok, cahaya campur.
- Fotografer melihat layar dari belakang/samping atas. Jadi informasi untuk fotografer harus **kecil dan di tepi**, sedangkan yang untuk tamu **besar di tengah**.
- Orientasi **per acara** (portrait atau landscape), sama seperti `events.orientation`. Foto referensi memakai keduanya.
- Xiaomi Pad 6: 11 inci, 2880×1800. Target sentuh ≥ 64 px (aturan booth), karena operator memakai satu tangan sambil berjalan.

## Layar

| Kode | Layar | Untuk | Isi |
|---|---|---|---|
| M01 | Masuk & pasangkan | Crew | Kode 6 digit, nama tablet. Sekali saja. |
| M02 | Pilih acara | Crew | Kartu acara yang ditugaskan + status unduhan frame. |
| M03 | Sambungkan kamera | Crew | Langkah bergambar per merek: colok kabel, setel mode USB, izinkan akses USB Android. Label "Teruji Tetra" / "Didukung, belum diuji". |
| M04 | **Live view** | Tamu (+ status fotografer di tepi) | Gambar kamera penuh layar, bingkai frame transparan di atasnya, logo/branding acara. Strip status tipis di tepi atas: kamera, baterai, antre unggah, antre cetak, meja cetak. |
| M05 | **Hasil** | Tamu | Foto berbingkai besar, QR besar, nomor pendek ("Ambil cetakan di meja foto: M-127"). Tombol "Cetak" & "Buang" untuk fotografer di tepi bawah. Hilang sendiri setelah N detik atau saat jepret lagi. |
| M06 | Mode crew | Crew | Ganti acara, setelan kamera (ISO/shutter/aperture bila didukung), cetak ulang dari riwayat, status antrean, cek meja cetak. PIN. |
| M07 | Gangguan | Crew | Kamera lepas, baterai < 20%, meja cetak hilang, penyimpanan hampir penuh. Satu kalimat masalah + satu langkah perbaikan. |

## Tata letak tablet (mockup v1, 30 Nov 2026)

Permintaan Rama: tata letak & UI baru yang **tablet first**, bukan layar booth 1920 yang dikecilkan; warna, font, garis tinta, dan kartu berlapis tetap v2 (DECISIONS #331). Mockup: `docs/design/mingle/Tetra Mingle M01-M05.html` + `screenshots/*.png`, kanvas **1280×800** (Pad 6 2880×1800 dalam satuan CSS), dipotret 2x.

- **Layar crew (M01–M03) mengikuti genggaman dua tangan landscape:** bacaan di kiri, kontrol di kanan bawah (jangkauan jempol kanan): keypad M01, tombol "Pakai acara ini" M02. Urutan persiapan Akun → Acara → Kamera tampil di kanan atas di ketiga layar.
- **M02 master-detail:** daftar acara kiri (status unduhan per acara: siap / mengunduh / perlu internet), preview frame cetak besar kanan.
- **M03 tanpa tombol utama:** langkah fisik (colok, setel menu kamera, izinkan USB) jadi daftar centang per merek; live view terbuka sendiri begitu kamera siap. Jalur menu kamera ditulis sebagai "remah" tombol.
- **M04 (v3, 30 Nov):** live view **penuh satu layar** (Rama: versi bingkai putih di atas hitam "kurang wah"). Area cetak 3:2 ditandai sudut putih; nama acara jadi stiker v2 miring di kiri bawah (pill "The Wedding of" + nama, posisi kira-kira pita nama di cetakan); tab butter "Lihat ke kamera, ya" menggantung dari tepi atas menunjuk lensa (tamu cenderung menatap tablet); tumpukan polaroid foto terakhir + jumlah foto di kanan bawah; kontrol fotografer = pill status ringkas + tombol Crew kiri atas, tombol jepret bulat kanan tengah. Bingkai lengkap tampil di M05.
- **M05:** foto berbingkai kiri, QR 260 px (> 30% sisi pendek) + nomor cetak kanan; kontrol fotografer (Buang / Cetak) di baris paling bawah, dijangkau dari samping tablet yang menghadap tamu.

## Aturan khusus Mingle

1. **Foto tamu adalah pahlawan.** Live view & hasil memenuhi layar; kontrol fotografer tidak menutupi wajah.
2. **Tidak ada hitung mundur dan tidak ada tombol untuk tamu** di M04/M05. Tamu hanya melihat dan scan QR.
3. **QR harus terbaca dari 1–1,5 m** dengan HP biasa: sisi QR minimal ±30% lebar layar pendek, kontras penuh (tinta di atas putih).
4. **Status pakai teks + ikon**, bukan warna saja (aturan aksesibilitas booth).
5. **Tidak boleh berkedip/loncat:** pergantian M04 ↔ M05 memakai transisi halus satu warna (≥ 0,8 s total), live view tidak hitam di antaranya.
6. **Bahasa crew:** "Kamera belum tersambung. Colok kabel lalu setel kamera ke mode PC Remote." Bukan "PTP session error".
7. **Layar tetap menyala** selama acara (keep-awake), kecerahan tidak diturunkan otomatis.

## Referensi

- Foto referensi setup dari Rama (30 Nov 2026): Photoplace (tablet landscape di bawah kamera), "POV: Mingle Photobooth at your Wedding" (tablet portrait dipegang), dua setup monopod/tripod (Sony + flash + kabel tether ke tablet). Minta Rama menyimpan fotonya ke `docs/design/mingle/referensi/` saat mulai desain.
- Desain layar booth yang sudah ada: `docs/design/v2/`, Photo Stage `docs/design/photo-stage/`.
