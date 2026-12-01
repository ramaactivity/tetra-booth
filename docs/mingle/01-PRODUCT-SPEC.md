# 01 — Spesifikasi Produk Tetra Mingle

## Pengguna

| Peran | Situasi | Butuh |
|---|---|---|
| **Fotografer mingle** | Keliling venue 2–6 jam, satu tangan pegang gagang/monopod, tangan lain di kamera. Ramai, cahaya campur, sering di luar ruangan. | Jepret secepat mungkin, nggak mikirin aplikasi. Tahu kamera & tablet tersambung, baterai cukup, foto terkirim. |
| **Tamu** | Didatangi fotografer, berdiri berkelompok, perhatian beberapa detik. | Lihat dirinya di layar sebelum difoto, lihat hasil berbingkai, scan QR untuk simpan ke HP, tahu di mana ambil cetakan. |
| **Operator meja cetak** | Di dekat printer DNP, laptop dengan Tetra Booth mode stasiun. | Antrean cetak dari semua tablet, nomor pendek di tiap lembar supaya gampang dicari tamu, tombol cetak ulang. |
| **Admin/owner** | Di web admin, H-1 acara. | Pilih frame khusus Mingle per acara, tugaskan tablet ke acara, lihat hasil di galeri yang sama dengan booth. |

## Masalah yang diselesaikan

1. Vendor mingle lokal mengandalkan laptop + operator memasang frame manual + Google Drive. Lambat dan tamu susah menemukan fotonya.
2. Software tablet yang ada terkunci ke satu merek kamera (MingleBooth: Sony saja) atau satu platform (OurBooth: Mingle hanya Android; LumaBooth: kamera luar hanya iPad).
3. Tetra belum punya cara memotret keliling yang nyambung ke galeri & TV live acara.

## Fitur inti (versi 1, Android)

1. **Pasangkan tablet** ke organisasi lewat kode 6 digit (pola pairing booth yang sudah ada). Tablet tercatat sebagai perangkat jenis `mingle`.
2. **Pilih acara** yang ditugaskan ke tablet; unduh frame Mingle & branding sebelum ke venue (offline setelahnya).
3. **Sambungkan kamera lewat kabel USB.** Aplikasi mendeteksi model, menampilkan label "Teruji Tetra" atau "Didukung, belum diuji", dan memberi panduan mode USB kamera (mis. Sony: PC Remote + USB Power Supply mati; GH5: PC (Tether)).
4. **Live view menghadap tamu** dengan bingkai frame tampil di atasnya, supaya tamu tahu posisi dan potongannya.
5. **Jepret** dari tombol shutter kamera (langsung, tanpa hitung mundur) **atau oleh tamu dari tablet**: Ngaca dulu → hitung mundur (suara bawaan mati) → jepret. Ulang maks. 2× per foto, cetak hanya crew, QR galeri acara live + QR per foto, layar dikunci selama acara (DECISIONS #351).
6. **Hasil berbingkai** tampil beberapa detik (atur per acara, default 6 detik) dengan **QR besar** ke halaman tamu `/s/{id}` dan **nomor pendek** (mis. `M-127`) untuk mengambil cetakan. Jepretan berikutnya langsung memotong layar hasil.
7. **Cetak:** fotografer tekan "Cetak" di layar hasil (default) atau mode otomatis per acara. Job dikirim ke meja cetak lewat Wi-Fi lokal; kalau meja cetak belum terlihat, job antre di tablet.
8. **Simpan lokal dulu, unggah belakangan:** semua foto & sesi aman di tablet; unggah ke cloud saat ada internet, pakai API sinkron booth yang sudah ada.
9. **Status ringkas untuk fotografer:** kamera tersambung/tidak, baterai tablet, antrean unggah, antrean cetak, meja cetak terlihat/tidak. Bahasa sehari-hari.
10. **Mode crew** (PIN): ganti acara, setelan kamera, cetak ulang, lihat riwayat jepretan.

## Fitur nanti (bukan versi 1)

- iPad (ImageCaptureCore), mulai dari Sony lalu Canon.
- Tanpa kabel lewat FTP (A7 III, A7 IV, kamera lain yang punya FTP).
- Mode tanpa live view untuk kamera yang belum didukung live view-nya (foto masuk setelah dijepret).
- AI retouch di tablet (haluskan kulit, rapikan cahaya & warna). Diuji berpasangan dengan Piufoto dulu.
- Cari foto pakai wajah di galeri acara (sejalan dengan roadmap "Temukan Foto Saya").
- GIF/boomerang dari burst kamera.
- Multi-fotografer dengan nomor urut per tablet (secara data sudah bisa: tiap tablet = device sendiri).

## Alur utama

### Persiapan (H-1, online)
Admin membuat acara di web → memilih frame Mingle (terpisah dari layout booth) → menugaskan tablet → tablet menarik bundle acara (frame, branding, setelan).

### Di venue (boleh offline)
1. Fotografer membuka Tetra Mingle → pilih acara aktif → colok kamera → aplikasi memandu mode USB → live view muncul.
2. Mendatangi tamu, tamu melihat dirinya di layar dengan bingkai.
3. Jepret → foto penuh diunduh dari kamera → dirender lewat `template-engine` → layar hasil + QR + nomor pendek.
4. Fotografer tekan "Cetak" → job ke meja cetak → operator menyerahkan cetakan ke tamu berdasarkan nomor.
5. Tablet mengunggah sesi saat ada internet → muncul di galeri acara & TV live.

### Selesai acara
Crew memastikan antrean unggah = 0 sebelum mencabut kamera / menutup aplikasi (pola "Wrap up" booth).

## Ukuran keberhasilan

- **Cepat:** jepret → layar hasil berbingkai ≤ 3 detik di Xiaomi Pad 6 (A7 III, JPEG ukuran kecil–sedang).
- **Andal:** satu acara 3 jam tanpa aplikasi tertutup sendiri, tanpa foto hilang (jumlah jepretan = jumlah sesi di galeri).
- **Kamera:** kedelapan kamera Rama berstatus "Teruji Tetra" (live view + jepret + unduh) sebelum dipakai ke klien.
- **Terkirim:** ≥ 95% sesi terunggah ≤ 5 menit saat online (sama dengan target booth Fase 2).
