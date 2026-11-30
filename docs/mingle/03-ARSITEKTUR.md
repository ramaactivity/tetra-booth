# 03 — Arsitektur Tetra Mingle

Prinsip `docs/05-ARCHITECTURE.md` §5 tetap berlaku: offline-first, satu sumber render (`packages/template-engine`), `organization_id` + RLS di semua tabel, server menentukan izin, sinkron idempotent, native hanya untuk yang wajib native.

## 1. Gambaran sistem

```mermaid
flowchart LR
  subgraph Venue["Venue (boleh tanpa internet)"]
    CAM[Kamera Canon / Sony / Lumix / Nikon / Fuji]
    subgraph Tab["Tablet Android (Xiaomi Pad 6)"]
      NAT[Plugin native kamera<br/>Kotlin + libgphoto2 via NDK]
      WV[WebView Capacitor<br/>React · template-engine · alur Mingle]
      SQL[(SQLite lokal)]
    end
    subgraph Lap["Laptop meja cetak"]
      ST[Tetra Booth mode stasiun<br/>server LAN + mDNS]
      SVC[Camera Service<br/>print.submit]
    end
    PRN[DNP RX1HS]
    RT[Router Wi-Fi lokal]
  end
  subgraph Cloud
    WEB[Next.js · API booth · galeri · TV live]
    DB[(Supabase)]
    R2[(R2)]
  end
  CAM -- USB OTG, PTP --> NAT
  NAT -- MJPEG localhost --> WV
  NAT -- file JPEG --> WV
  WV --> SQL
  WV -- job cetak via Wi-Fi lokal --> ST
  ST --> SVC --> PRN
  WV -- sinkron saat online --> WEB
  WV -- PUT presigned --> R2
  WEB --> DB
```

## 2. Letak di monorepo

```
apps/
  mingle/                     # BARU — app Capacitor (Android dulu, iPad menyusul)
    src/                      # React: layar M01–M07, state machine Mingle, copy.ts
    android/  ios/            # proyek native hasil Capacitor
packages/
  platform-capacitor/         # BARU — adapter BoothPlatform: storage, SQLite, sync, keep-awake, kiosk
  capacitor-ptp-camera/       # BARU — plugin kamera native
    android/                  # Kotlin + libgphoto2 + libusb (NDK, .so terpisah)
    ios/                      # Swift + ImageCaptureCore (tahap iPad)
    src/                      # API TypeScript plugin
  booth-core/                 # dipakai ulang: tipe BoothPlatform/BoothCamera, finalize, event, sync
  template-engine/            # dipakai ulang: satu-satunya renderer frame
  shared/  db/  ui/           # dipakai ulang
apps/booth/                   # ditambah "mode stasiun" (Air Station) untuk menerima cetak
```

Catatan:
- Roadmap Fase 7 menulis `apps/booth-mobile` (booth kiosk di tablet, kamera bawaan). Mingle adalah aplikasi sendiri karena alurnya beda (tanpa hitung mundur, 1 foto per sesi, keliling). Keduanya nanti berbagi `platform-capacitor` dan plugin kamera.
- Aturan #9 tetap: `booth-core` tidak mengimpor Capacitor. Kode Capacitor hanya di `apps/mingle`, `platform-capacitor`, dan plugin.
- Layar Mingle ditulis di `apps/mingle/src`. Bagian `booth-core` yang dipakai ulang hanya yang tidak terikat alur booth (tipe platform, `buildOutputs`/`fit`, `loadEvent`, antrean sinkron). Kalau ada logika yang perlu dipakai dua app, pindahkan ke `booth-core` dengan nama netral, bukan disalin.

## 3. Kamera di tablet

### 3.1 Kontrak
Plugin memenuhi `BoothCamera` yang sudah ada (`packages/booth-core/src/platform.ts`): `startLiveView(onFrame)`, `stopLiveView()`, `capture(req)`, `warm()`, `reconnect()`. Ditambah tiga hal untuk Mingle:
- `onShutter(cb)`: foto yang dijepret dari **tombol kamera** (bukan dari aplikasi) tetap masuk. Ini cara utama Mingle memotret.
- `info()`: merek, model, status "teruji/belum", kemampuan (live view, setelan, FTP).
- `props()/setProp()`: ISO/shutter/aperture bila didukung (sama dengan `cameraProps()` booth).

### 3.2 Android: libgphoto2
- **Kenapa:** satu pustaka open source untuk ratusan kamera. Tabel kendali gPhoto (217 baris, versi lama) mencatat 60D, 600D, 700D, 750D, dan GH5 (firmware ≥ 2.3) bisa jepret + live view. Sony A7 II/III/IV belum tercantum di tabel lama itu, tetapi **tercantum dengan `PTP_CAP|PTP_CAP_PREVIEW` di `camlibs/ptp2/library.c` libgphoto2 2.5.34** (A7 III "PC Control" masih bertanda FIXME crosscheck); dibuktikan dengan kamera asli di MG1.
- **Cara jalan tanpa root:** Android memberi file descriptor USB lewat `UsbManager` + `UsbDeviceConnection.getFileDescriptor()`. libusb (≥ 1.0.23) menerima fd itu lewat `libusb_wrap_sys_device`. libgphoto2 ≥ 2.5.33 sudah menyediakan `gp_port_usb_set_sys_device(fd)` yang membungkus fd itu (plus `LIBUSB_OPTION_NO_DEVICE_DISCOVERY`), jadi **tidak perlu tambalan** (DECISIONS #330). Camlib/iolib dimuat dari `nativeLibraryDir` dengan `CAMLIBS`/`IOLIBS` + `CAMLIBS_PREFIX`/`IOLIBS_PREFIX`. Ini **risiko teknis terbesar** dan dibuktikan pertama di M1. Contoh awal: `thebino/libgphoto2android` (masih awal) dan port WebAssembly gPhoto2 di web.dev (pola libusb yang ditambal).
- **Lisensi LGPL:** libgphoto2 & libusb dikirim sebagai `.so` terpisah (dynamic link), teks lisensi + tautan sumber + tambalan kita dipublikasikan di halaman "Lisensi" aplikasi. Kode Tetra tetap tertutup.
- **Sony cadangan:** kalau libgphoto2 tidak memberi live view Sony, port protokol Sony dari `services/camera/TetraCamera.Sony` (`docs/PLAN-SONY.md`) ke Kotlin di atas USB host Android. Opcode & alurnya sudah diuji dengan kamera palsu di C#.
- **Jalur pengiriman gambar:**
  - Live view: plugin menyajikan MJPEG di `http://127.0.0.1:<port>/live?token=…` (port acak, token per sesi) dan WebView menampilkannya di `<img>`. Tidak lewat jembatan base64 (terlalu berat untuk 15–30 fps).
  - Foto penuh: plugin menyimpan JPEG ke folder sesi lalu mengembalikan path. WebView membacanya lewat `BoothStorage`.

### 3.3 iPad (tahap berikutnya)
ImageCaptureCore (iPadOS 13+): `ICDeviceBrowser` → `ICCameraDevice` → `requestSendPTPCommand` untuk perintah vendor. Protokol per keluarga ditulis sendiri di Swift (Sony dulu dari `PLAN-SONY.md`, lalu Canon dengan libgphoto2 sebagai referensi protokol, bukan salin kode). Laporan forum Apple menyebut kamera USB kadang tidak terdeteksi di iPhone; dibuktikan dengan satu kamera sebelum membangun apa pun.

### 3.4 Uji tanpa kamera
Plugin punya implementasi palsu (frame live view dari gambar contoh, jepret = file contoh, cabut kabel) supaya alur Mingle bisa diuji di CI dan emulator. Parser PTP (Sony cadangan) diuji unit di Kotlin dengan responder palsu, meniru `FakeSonyTransport`.

## 4. Data (aditif, tidak ada migrasi destruktif)

| Perubahan | Isi | Alasan |
|---|---|---|
| `devices.kind` | `text default 'booth' check (kind in ('booth','mingle','station'))`, NULL = booth (migrasi 0038, DECISIONS #332) | Admin & API membedakan booth laptop, tablet Mingle, meja cetak |
| ~~`event_layouts.surface`~~ | Tidak dibuat: tabel `event_layouts` tidak dipakai kode, layout hidup di `events.bundle` (DECISIONS #332) | Frame Mingle dipilih terpisah lewat bundle/`events.settings.mingle` di MG4 |
| `sessions.pickup_code` | `text` nullable, mis. `M-127` (prefix per tablet + nomor urut) | Nomor pendek di cetakan & layar hasil untuk ambil cetakan |
| `events.settings.mingle` | `{ resultSec, autoPrint }` di JSON yang sudah ada (`copies` menyusul di MG5); desain cetak di `template.mingle` → bundle `mingleLayout` (DECISIONS #337) | Setelan per acara tanpa kolom baru |

Sesi Mingle = satu jepretan = satu baris `sessions` (`photo_count = 1`) dengan aset yang sama seperti booth (`strip` = foto berbingkai siap cetak, `strip_web`, `original`, thumbnail). Halaman tamu `/s/{id}`, galeri acara, galeri klien, TV live, ZIP tidak perlu diubah.

Template engine: tambah variabel `{pickup_code}` (sejenis `{date}`), tetap di `packages/template-engine`.

## 5. API

Memakai API booth yang ada (`docs/03-TSD.md` §4) dengan token perangkat: `GET /api/booth/events`, bundle, `POST /api/booth/sessions`, `uploads/sign`, `sessions/{id}/assets`. Perubahan kecil:
- Pairing menyimpan `kind` perangkat.
- Bundle untuk perangkat `mingle` hanya berisi layout `surface = 'mingle'`.
- Semua tetap idempotent dan memakai `organization_id` dari token perangkat.

## 6. Meja cetak (Air Station, dimajukan dari Fase 7)

Dibangun di MG5 di atas **printer bersama #261** yang sudah ada (DECISIONS #339), bukan mode stasiun baru:

- Laptop meja cetak = Tetra Booth dengan Backstage → Printer → **Laptop printer (pusat)**. Tablet menemukannya lewat siaran UDP (`@tetra/shared` print-hub, plugin native `PrintFinder`) atau alamat yang diketik, lalu kode printer 4 angka.
- Job = JPEG hasil `template-engine` + kertas + 1 lembar + id job (= id sesi, idempotent) + label nomor ambil. Laptop mencatat di `print_jobs` dan mencetak lewat Camera Service seperti cetakan sendiri.
- Tanpa internet: cukup router Wi-Fi lokal (bawa travel router; Wi-Fi gedung sering memblokir antar-perangkat).
- Tablet mengirim ulang tiap 5 dtk sampai laptop menjawab; status "terkirim" per sesi di kv. Antrean cetak terpisah dari antrean unggah.

## 7. Lingkungan kerja

- Mac belum punya Android SDK (dicek 30 Nov 2026: tidak ada `adb`, tidak ada `~/Library/Android/sdk`). M1 memasang JDK + Android command-line tools + NDK tanpa sudo (ke `~/Library/Android/sdk` dan `~/.local`).
- Xiaomi Pad 6: Rama menyalakan **Opsi pengembang → USB debugging** (langkah manual, dipandu di M1), lalu tablet dicolok ke Mac.
- Xcode sudah ada (untuk tahap iPad).
- Perintah dan cara menjalankan app Mingle ditulis ke `CLAUDE.md` bagian Perintah saat kerangka dibuat.
