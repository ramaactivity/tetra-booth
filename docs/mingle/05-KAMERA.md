# 05 — Kamera Tetra Mingle

Target Rama (30 Nov 2026): **semua kamera Rama jalan, plus sebanyak mungkin kamera lain.** Status di aplikasi dibagi dua:
- **Teruji Tetra:** sudah lolos matriks uji di bawah dengan kamera asli.
- **Didukung, belum diuji:** tercantum di daftar libgphoto2, belum dicoba.

## Kenapa tanpa SDK pabrik

Piufoto mendukung banyak kamera karena hanya **menerima file** lewat PTP/FTP. Mingle butuh lebih: **live view** ke tablet yang menghadap tamu, dan foto dari tombol kamera harus terdeteksi. Itu perlu perintah PTP khusus tiap keluarga (Canon EOS, Sony PC Remote, Panasonic Tether, Nikon, Fuji). Perintahnya terbuka (bukan DLL), dan libgphoto2 sudah memuat sebagian besar. Di Windows, Tetra Booth tetap memakai SDK pabrik (EDSDK, Lumix library, Nikon SDK) lewat Camera Service.

## Kamera Rama

| Kamera | Colokan | Setelan USB kamera | Live view lewat | Catatan | Status |
|---|---|---|---|---|---|
| Sony A7 III | USB-C + micro-B | PC Remote; **USB Power Supply: Mati** | libgphoto2 (tercatat 2.5.34, "PC Control" FIXME crosscheck), cadangan protokol Sony Tetra v2 | FTP ada (firmware ≥ 4.01) untuk tahap tanpa kabel | belum diuji |
| Sony A7 IV | USB-C | PC Remote; USB Power Supply: Mati | libgphoto2 (tercatat 2.5.34), cadangan Sony v3 | FTP ada | belum diuji |
| Sony A7 II | micro-B (USB 2.0) | PC Remote | libgphoto2 (tercatat 2.5.34 sebagai ILCE-7M2 Control), cadangan Sony v2 | Gambar live view lebih kecil | belum diuji |
| Canon 750D | mini-B | (otomatis) | libgphoto2 (tercatat: jepret + live view, ≥ 2.5.18) | Fokus hybrid, lumayan cepat | belum diuji |
| Canon 700D | mini-B | (otomatis) | libgphoto2 (tercatat, ≥ 2.5.18) | Fokus hybrid | belum diuji |
| Canon 600D | mini-B | (otomatis) | libgphoto2 (tercatat, ≥ 2.4.14) | Fokus live view lambat → fokus manual dikunci | belum diuji |
| Canon 60D | mini-B | (otomatis; app menyetel live view "TFT + PC") | libgphoto2 (tercatat, ≥ 2.4.11) | Fokus live view lambat → fokus manual dikunci (MF 1,1 s vs AF 3–5 s) | **Teruji Tetra** 30 Nov 2026 (`docs/reports/mingle/2026-11-30-canon-60d.md`) |
| Lumix GH5 | USB-C | **PC (Tether)**; lewat **Q.MENU**: Aspek **3:2**, Ukuran gambar **S**, Kualitas **FINE** (JPEG, bukan RAW) | libgphoto2 (tercatat, ≥ 2.5.19, **firmware kamera ≥ 2.3**) | Firmware sudah terbaru (cek Rama 30 Nov). 30 Nov di tablet Huawei: terbaca "Panasonic DC-GH5", tombol rana → foto masuk Mingle, file .MOV dilewati. 16 Des (Huawei, Mingle 0.1.26): L 3:2 ±4 MB, S 3:2 ±2 MB tetap tajam untuk 4R; jepret dari layar 2,1–3,1 dtk dengan S (10,3 dtk sebelum perbaikan ObjectAdded berulang #406). Prioritas Fokus/Rana AFS = RELEASE disarankan: libgphoto2 menunggu foto sampai 65 dtk kalau kamera menolak menjepret karena fokus gagal | jalan, matriks K1–K8 belum |

Sumber "tercatat": tabel kendali gPhoto https://gphoto.sourceforge.io/doc/remote/ (dibaca 30 Nov 2026; tabel lama 217 model: Canon 106 [96 dengan live view], Nikon 64 [16], Fuji 15 [9], Sony 13 [8], Olympus 8 [3], Panasonic 2 [2]). Daftar lengkap libgphoto2 jauh lebih panjang (`camlibs/ptp2/library.c`); dipakai untuk label "Didukung, belum diuji".

## Urutan uji

A7 III → 60D → A7 IV → A7 II → 750D → 700D → 600D → GH5 (firmware sudah terbaru). Alasan: A7 III paling siap dan jadi kandidat FTP; 60D paling tua, jadi kalau jalan Canon lain kemungkinan ikut.

## Matriks uji per kamera (di Xiaomi Pad 6)

Satu kamera dianggap **Teruji Tetra** kalau semua baris lulus. Hasil (angka, bukan kesan) dicatat di `docs/reports/mingle/<tanggal>-<kamera>.md`.

| # | Uji | Lulus jika |
|---|---|---|
| K1 | Deteksi | Model terbaca benar dalam ≤ 5 detik setelah colok + izin USB |
| K2 | Live view | Gambar tampil, ≥ 15 fps (catat angka), tanpa macet 10 menit |
| K3 | Jepret dari tombol kamera | Foto penuh masuk tablet ≤ 2 detik (JPEG ukuran kecil–sedang) |
| K4 | Jepret dari layar | Sama dengan K3 (kalau kamera mendukung) |
| K5 | Beruntun | 50 jepretan berturut-turut, tidak ada yang hilang/dobel |
| K6 | Cabut-colok | Cabut kabel saat live view → pesan jelas → colok lagi → pulih tanpa buka ulang aplikasi |
| K7 | Baterai | Catat % baterai kamera & tablet setelah 30 menit live view |
| K8 | Fokus | Catat jeda fokus; untuk 60D/600D uji juga fokus manual dikunci ±1,5–2 m |

## Perlengkapan per kit

- Kabel data USB yang kuat sesuai colokan (mini-B / micro-B / USB-C ke USB-C), panjang ±1 m, dengan pengikat supaya tidak lepas (gaya kabel tether oranye di foto referensi).
- Gagang/monopod + L-bracket + dudukan tablet.
- Baterai cadangan atau baterai dummy/power bank untuk kamera (live view menguras baterai).
- Hub USB-C yang bisa ngecas sambil OTG (kalau lolos uji di Pad 6).
- Travel router Wi-Fi untuk meja cetak.
