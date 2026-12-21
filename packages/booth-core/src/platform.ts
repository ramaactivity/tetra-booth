import type {
  AssetKindName,
  CloudSettings,
  CloudSettingsPatch,
  CommandResult,
  EventBundle,
  EventInfo,
  EventRun,
  EventSettings,
  GuestPrintJob,
  LayoutSpec,
  Paper,
  PaymentCreateRequest,
  PaymentCreateResponse,
  PaymentStatus,
  RunAction,
  RunState,
} from "@tetra/shared";
import type { PrintTone } from "./printTone";
import type { StageTvState } from "./stage";

/**
 * Satu-satunya pintu booth-core ke perangkat. TSD §0.
 * Implementasi: `@tetra/platform-electron` (Fase 0–6), `platform-capacitor` (Fase 7).
 */

/** Satu frame live view: video webcam, ImageBitmap dari JPEG DSLR, atau canvas simulasi. */
export type LiveFrame = { source: CanvasImageSource; width: number; height: number };
export type CaptureRequest = { sessionId: string; index: number };
/** File foto sudah tersimpan di disk lokal. */
export type CaptureResult = CommandResult<"capture">;
export type PrintJob = { jobId: string; path: string; copies: number; paper: Paper };
/**
 * Cetak lagi dari galeri tamu (#145): lembar cetak sesi (out/strip.jpg). `max` = batas lembar per sesi, null = tidak
 * dibatasi; `scope` "total" = cetak sesi + galeri (photobox, #255), "reprint" = hanya cetak ulang galeri (mode event).
 */
export type ReprintRequest = {
  sessionId: string;
  copies: number;
  max: number | null;
  scope: "total" | "reprint";
  paper: Paper;
};
/** `jobId` null = batas tercapai, tidak dicetak. `reprinted` = total lembar cetak ulang galeri sesi ini. */
export type ReprintResult = { jobId: string | null; reprinted: number };

export interface BoothCamera {
  startLiveView(onFrame: (frame: LiveFrame) => void): Promise<void>;
  stopLiveView(): Promise<void>;
  capture(req: CaptureRequest): Promise<CaptureResult>;
  /** Nyalakan live view kamera lebih awal tanpa membaca frame (DSLR butuh ±1,5 s sampai frame pertama). */
  warm?(): void;
  /** Buka ulang koneksi kamera setelah gagal (FSD §1.7). */
  reconnect(): Promise<void>;
}

export interface BoothStorage {
  /** Folder sesi lokal (sudah dibuat, berisi `raw/` dan `out/`), mis. %APPDATA%/TetraBooth/sessions/{id}. */
  sessionDir(sessionId: string): Promise<string>;
  writeFile(path: string, bytes: Uint8Array): Promise<void>;
  readFile(path: string): Promise<Uint8Array<ArrayBuffer>>;
}

export type AssetKind = AssetKindName;
export type SessionAsset = { kind: AssetKind; idx: number; path: string; bytes: number };

/** Repositori SQLite lokal (06-DATA-MODEL §3). Semua idempotent. */
export interface BoothDb {
  sessionStarted(s: {
    id: string;
    eventId: string;
    layoutVersionId: string;
    startedAt: string;
    /** Photobox: pembayaran paket yang lunas. */
    paymentId?: string;
    /** Sesi mode "Tes dulu" crew (#153): tidak dihitung, tidak tampil di galeri. */
    isTest?: boolean;
    /** Photo Stage (#178): sesi = rombongan; nama grup boleh kosong. */
    source?: "stage";
    groupName?: string | null;
  }): Promise<void>;
  /** Sesi + aset + antrean upload dalam satu transaksi (TSD §4.2). */
  sessionCompleted(s: {
    id: string;
    completedAt: string;
    photoCount: number;
    retakeCount: number;
    printCount: number;
    assets: SessionAsset[];
  }): Promise<void>;
}

/** Satu sesi selesai: `sent` dari `files` sudah di cloud; `error` = alasan percobaan terakhir gagal. */
export type UploadSession = {
  id: string;
  completedAt: string;
  files: number;
  sent: number;
  error: string | null;
};
export type UploadEvent = {
  eventId: string;
  name: string;
  sessions: number;
  sentSessions: number;
  files: number;
  sentFiles: number;
  /** Terbaru dulu, maks. 300. */
  list: UploadSession[];
};

export type Unsubscribe = () => void;
export type CrewStatus = {
  online: boolean;
  /** Jumlah file di antrean upload. */
  uploadPending: number;
  uploadError: string | null;
  paper: { remaining: number; capacity: number };
  printer: { status: string; message?: string | undefined };
  cameraService: boolean;
  /** Kamera benar-benar tersambung (kamera SDK: dari Camera Service; lainnya = service hidup). Kosong = versi lama. */
  camera?: boolean | undefined;
  /** Booth di cloud (Fase 2), null = belum dipasangkan. */
  device: CloudDevice | null;
  /** Event aktif sudah tidak ada di cloud untuk booth ini: foto tamu tidak akan sampai ke galeri. */
  eventGone?: boolean;
};

/** `revoked` = server menolak token (booth dicabut/dihapus di admin): harus dipasangkan ulang. */
export type CloudDevice = { name: string; shortCode: string; revoked?: boolean };
/** Timer event menurut booth: `waiting` = Mulai acara ditekan, menunggu sesi tamu pertama (#152). */
export type BoothRunState = RunState | "waiting";
/** Rekap booth (#154), dihitung dari data laptop ini (jalan offline). */
export type BoothRecap = {
  /** Sesi asli selesai (tanpa sesi tes). */
  sessions: number;
  /** Lembar dicetak, termasuk cetak lagi dari galeri. */
  prints: number;
  tests: number;
  firstAt: string | null;
  lastAt: string | null;
  /** Sesi asli sebelum timer mulai / setelah acara dihentikan (#170). */
  outside: number;
  /** Timer menurut laptop ini; null = event lokal (bukan cloud). */
  run: EventRun | null;
  /** Jadwal, paket, slug dari bundle cloud. */
  info: EventInfo;
};
/** Ukuran folder event di laptop ini (#166). `drives` = flashdisk terpasang, ruang dalam byte. */
export type EventSize = {
  bytes: number;
  files: number;
  drives: { name: string; free: number; total: number }[];
};
/** Kamera & printer dari mode crew (DECISIONS #85). */
export type DeviceSettings = {
  camera?: "webcam" | "simulated" | "hotfolder" | "canon" | "sony" | "lumix" | "nikon";
  webcamId?: string;
  /** Live view seperti cermin (bawaan nyala, FSD §1.7). */
  mirrorLiveView?: boolean;
  /** Hasil foto ikut dibalik seperti cermin (bawaan mati, DECISIONS #35). */
  mirrorPhoto?: boolean;
  /** DSLR: autofocus di awal tiap countdown (#88). */
  afBeforeCapture?: boolean;
  hotFolder?: string;
  hotFolderTrigger?: string;
  printer?: string;
  /** Kalibrasi posisi DNP kiri–kanan (inci; 6.665 = tengah). */
  printOffsetY?: number;
  /** Peran laptop (#178): `stage` = Photo Stage, `display` = Layar galeri (#281); bawaan booth. */
  role?: "booth" | "stage" | "print" | "display";
  /** Printer bersama lewat WiFi (#261): printer di laptop ini / laptop printer (pusat) / kirim ke laptop printer. */
  printShare?: "local" | "hub" | "remote";
  printHub?: PrintHub;
  /** Layar galeri (#281): laptop Photo Stage yang ditampilkan. */
  stageTarget?: PrintHub;
};
/** Laptop printer tujuan (#261): `id` tetap per laptop, `url` = alamat terakhir (dicari ulang kalau berubah). */
export type PrintHub = { id: string; name: string; key: string; url: string };
/** Laptop printer yang menjawab pencarian di WiFi yang sama. */
export type FoundHub = { id: string; name: string; url: string };
/** Hasil cek kode laptop printer: status pusat, "badkey" = kode salah, null = tidak terjangkau. */
export type HubCheck =
  | {
      id: string;
      name: string;
      printer: { status: string; message?: string };
      paper: { remaining: number; capacity: number };
    }
  | "badkey"
  | null;
/** Satu cetakan di antrean printer bersama; `peer` = booth pengirim (hanya di laptop printer). */
export type PrintQueueJob = {
  id: string;
  peer: string | null;
  copies: number;
  paper: string;
  status: "queued" | "sent" | "done" | "failed" | "reprinted" | "dismissed";
  error: string | null;
  created_at: string;
};
export type FirewallState = "ok" | "blocked";
/** Keadaan printer bersama di laptop ini (halaman Printer mode crew). */
export type PrintShareInfo =
  | { mode: "local" }
  | {
      mode: "hub";
      name: string;
      key: string;
      urls: string[];
      peers: { name: string; secAgo: number }[];
      jobs: PrintQueueJob[];
      /** Folder salinan foto tablet Mingle di laptop ini (Gambar › Tetra Mingle). */
      backup?: string;
      /** Firewall Windows (#412): "blocked" = tertutup untuk WiFi Public (venue, hotspot HP). Kosong = bukan Windows/belum dicek. */
      firewall?: FirewallState;
    }
  | {
      mode: "remote";
      name: string;
      state: "ok" | "unreachable" | "badkey";
      pending: number;
      jobs: PrintQueueJob[];
    };
/** Antrean printer Windows: `offline` = port tidak tersambung (WorkOffline), `port` mis. "USB003". */
export type PrinterQueue = { offline: boolean; port: string };
/**
 * `locked` = flag yang dipaksa baris perintah (tidak bisa diubah dari mode crew). `printerQueues` = status antrean
 * per nama printer (hanya Windows; kosong/tidak ada di OS lain).
 */
export type DeviceInfo = {
  now: DeviceSettings;
  locked: string[];
  printers: string[];
  printerQueues?: Record<string, PrinterQueue>;
};
/** Field pengaturan event yang boleh diubah crew di booth (DECISIONS #100). */
export type EventOverride = Partial<
  Pick<
    EventSettings,
    | "countdownSec"
    | "retakeMax"
    | "maxPrints"
    | "qrScreenSec"
    | "sessionSec"
    | "mirrorSec"
    | "reviewTimeoutSec"
    | "countdownSound"
    | "countdownVideo"
    | "bumper"
    | "pairDifferent"
    | "filters"
    | "promptsBefore"
    | "promptsAfter"
  >
>;
export type EventSettingsInfo = { cloud: EventSettings; override: EventOverride };
/** File aset baru dari editor desain booth (overlay/latar/font); disimpan di folder lokal event. */
export type DesignFile = { assetId: string; ext: string; bytes: Uint8Array<ArrayBuffer> };
/** AF, atau geser fokus manual kecil/sedang/besar ke dekat / jauh. */
export type FocusStep = "af" | "near3" | "near2" | "near1" | "far1" | "far2" | "far3";
/** Setelan eksposur kamera DSLR (Canon EDSDK, #113). */
export type CameraProp = { name: string; label: string; value: string; options: string[] };
/** `ready` = installer versi terbaru sudah terunduh di latar belakang (tinggal dipasang). */
export type UpdateCheck = {
  current: string;
  latest: string | null;
  available: boolean;
  ready?: boolean;
  /** true = tidak bisa cek (offline / belum dipasangkan); `current` tetap terisi. */
  offline?: boolean;
  /** Versi stabil yang installer-nya sudah tersimpan di laptop ini (bisa kembali tanpa internet), atau null. */
  stable?: string | null;
  /** Menit sejak sesi tamu asli terakhir selesai (null = belum ada): < 15 = acara dianggap berjalan. */
  recentMin?: number | null;
};
/** Hasil update terakhir, dibaca sekali setelah booth terbuka lagi. */
export type UpdateResult = { ok: boolean; from: string; to: string; now: string } | null;
export type FailedPrint = { id: string; copies: number; error: string | null; createdAt: string };
/** Peringatan kecil untuk crew di pojok layar (printer error, cetak gagal, kertas menipis). */
/** `ok` = kabar baik (titik mint), mis. "Terhubung ke printer pusat" (#261). */
export type PrinterAlert = { message: string; ok?: true } | null;

/** Sesi lama tanpa potongan web 2× (#140): foto raw urut & potongan 1× tersimpan (null = tidak ada). */
export type OldSession = { id: string; eventId: string; photos: string[]; piece: string | null };

export type PrintUpdate = { jobId: string; ok: boolean; message?: string };

/** Mode crew (FSD §1.3). Selain PIN, semua aksi ditolak shell kalau crew belum masuk. */
export interface BoothCrew {
  pinStatus(): Promise<{ hasPin: boolean; lockedUntil: number | null }>;
  /** `reset` = masuk dengan kode darurat admin (lupa PIN): crew langsung diminta membuat PIN baru. */
  verifyPin(pin: string): Promise<{ ok: boolean; lockedUntil: number | null; reset?: boolean }>;
  setPin(pin: string): Promise<void>;
  lock(): Promise<void>;
  status(): Promise<CrewStatus>;
  resetPaper(capacity: number): Promise<void>;
  failedPrints(): Promise<FailedPrint[]>;
  /** Cetak ulang job gagal sebagai job baru; kembalikan id job baru. */
  reprint(jobId: string): Promise<string>;
  /** Hapus semua cetak gagal dari daftar (tidak dicetak ulang); kembalikan jumlahnya. */
  clearFailedPrints(): Promise<number>;
  exit(): Promise<void>;
  /** Buka dialog Printing Preferences printer (potong 2 inci DNP hanya bisa diatur di sana, DECISIONS #59). */
  printerSettings(): Promise<void>;
  /** Jalankan booth saat Windows login (M5). `supported` false di mode dev. */
  autoStart(): Promise<{ enabled: boolean; supported: boolean }>;
  setAutoStart(on: boolean): Promise<{ enabled: boolean; supported: boolean }>;
  /** Pasangkan booth ke cloud dengan kode 6 digit dari owner (FSD §1.2); gagal → Error berpesan untuk crew. */
  pair(code: string): Promise<CloudDevice>;
  /** Tarik bundle event yang ditugaskan dari cloud; kembalikan jumlah event yang diperbarui. */
  syncEvents(): Promise<number>;
  /** Sesi selesai event cloud yang strip_web-nya masih 1× (belum ada out/piece@2x.jpg), urut per event (#140). */
  oldSessions(): Promise<OldSession[]>;
  /** Tandai aset sesi yang ditulis ulang (strip_web/thumb_strip) untuk diunggah lagi lewat antrean upload. */
  reupload(sessionId: string, assets: SessionAsset[]): Promise<void>;
  /** Timer event (#149) menurut booth ini; null = event lokal (bukan dari cloud). */
  runState(eventId: string): Promise<BoothRunState | null>;
  /**
   * Catat aksi timer (jam laptop saat ditekan) dan kirim ke cloud lewat antrean (offline aman).
   * `open` = Buka untuk Tamu: mulai/lanjutkan kalau belum selesai. Balas state baru; null = event lokal.
   */
  eventRun(eventId: string, action: RunAction | "arm"): Promise<BoothRunState | null>;
  /** Rekap acara di booth (#154). */
  recap(eventId: string): Promise<BoothRecap>;
  /**
   * Ukuran isi Buka Folder Event (#166, dihitung dari file sumber) + flashdisk terpasang (Windows; kosong kalau
   * tidak terdeteksi). Online = sekalian dilaporkan ke cloud.
   */
  eventSize(eventId: string): Promise<EventSize>;
  /** Kumpulkan file sesi event ini ke satu folder lalu buka di Explorer (#155). Balas path folder. */
  openEventFolder(eventId: string): Promise<string>;
  /** Laptop printer: buka folder salinan foto tablet Mingle (Gambar › Tetra Mingle). Balas path folder. */
  openBackupFolder(): Promise<string>;
  /** Aktifkan link galeri klien & salin alamatnya ke clipboard (#155). Offline = Error berpesan. */
  galleryLink(eventId: string): Promise<string>;
  /**
   * Setelan cloud event (Backstage tahap 2, #295): link, Guest Cam, lead capture, promo, branding halaman tamu.
   * `patch` null = hanya baca. Setelah berubah, bundle event diunduh ulang. Offline/ditolak = Error berpesan.
   */
  cloudSettings(eventId: string, patch: CloudSettingsPatch | null): Promise<CloudSettings>;
  /** Unggah antrean sekarang juga, lewati jeda backoff (FSD §1.3 "coba sekarang"). */
  retryUploads(): Promise<void>;
  /** Status upload per event cloud + per sesi (#271): mana yang sudah terkirim dan mana yang masih di laptop. */
  uploads(): Promise<UploadEvent[]>;
  device(): Promise<DeviceInfo>;
  /** Simpan pengaturan perangkat; booth dibuka ulang supaya kamera & printer baru dipakai. */
  saveDevice(s: DeviceSettings): Promise<void>;
  /** Setelan eksposur DSLR yang tersedia (kosong = bukan DSLR Canon / kamera belum tersambung). */
  cameraProps(): Promise<CameraProp[]>;
  setCameraProp(name: string, value: string): Promise<void>;
  /** Pengaturan event: nilai cloud + override lokal booth (DECISIONS #100). */
  eventSettings(eventId: string): Promise<EventSettingsInfo>;
  /** Simpan override (hanya field yang beda dari cloud disimpan); null = kembalikan ke cloud. */
  setEventSettings(eventId: string, override: EventOverride | null): Promise<EventSettingsInfo>;
  /** Desain yang diedit di booth (DECISIONS #128/#131): layout.id → ISO waktu simpan. */
  designs(eventId: string): Promise<Record<string, string>>;
  /** Simpan layout hasil editor sebagai override lokal; `files` = aset baru. Balas ISO waktu simpan. */
  saveDesign(eventId: string, layout: LayoutSpec, files: DesignFile[]): Promise<string>;
  /** Kembalikan desain ke versi cloud: satu layout.id, atau semua (null). */
  resetDesign(eventId: string, layoutId: string | null): Promise<void>;
  /** Fokus DSLR lewat live view (#88); tidak ada = kamera tanpa live view (webcam, hot folder). */
  focus?(step: FocusStep): Promise<void>;
  /** Tap to focus (#114, Canon EDSDK, Sony v3): titik 0–1 di frame kamera (tanpa cermin). */
  focusAt?(x: number, y: number): Promise<void>;
  /** Kamera yang tersambung sekarang mendukung tap to focus (Sony A7 II/III tidak, #171). Tidak ada = ikut `focusAt`. */
  canFocusAt?(): Promise<boolean>;
  /** Bandingkan versi terpasang dengan rilis terbaru di cloud (DECISIONS #80). */
  checkUpdate(): Promise<UpdateCheck>;
  /** Unduh & pasang versi terbaru; aplikasi tertutup lalu terbuka lagi. Hanya booth Windows. */
  installUpdate(): Promise<void>;
  /** Pasang lagi versi stabil yang tersimpan di laptop (tanpa internet); aplikasi tertutup lalu terbuka lagi. */
  rollback(): Promise<void>;
  /** Kemajuan unduhan update (byte), untuk ditampilkan ke crew (#89). */
  onUpdateProgress(cb: (p: { received: number; total: number }) => void): Unsubscribe;
  /** Update terakhir berhasil / gagal dipasang (sekali, setelah booth dibuka lagi). */
  updateResult(): Promise<UpdateResult>;
  /** Buka dashboard admin di browser; kiosk dilepas sementara. Hanya saat mode crew terbuka. */
  openAdmin(path?: string): Promise<void>;
  printerAlert(): Promise<PrinterAlert>;
  onPrinterAlert(cb: (a: PrinterAlert) => void): Unsubscribe;
  /** Setiap print selesai/gagal (menyegarkan kertas & daftar gagal, dan hasil test print di menu crew). */
  onPrintUpdated(cb: (u: PrintUpdate) => void): Unsubscribe;
  /** Printer bersama (#261): keadaan di laptop ini, cari laptop printer, cek kode sebelum disimpan. */
  printShare(): Promise<PrintShareInfo>;
  findHubs(): Promise<FoundHub[]>;
  checkHub(url: string, key: string): Promise<HubCheck>;
  /** Buka firewall Windows untuk perangkat di WiFi yang sama (izin admin lewat UAC). Balas keadaan sesudahnya. */
  allowFirewall(): Promise<FirewallState | null>;
}

/** Satu sesi selesai: `path` = potongan kecil (layar awal), `full` = potongan paling tajam (galeri). */
export type SessionPiece = {
  sessionId: string;
  path: string;
  full: string;
  /** Foto asli sesi (original_N.jpg) berurutan; kosong = sesi lama tanpa file asli. */
  photos: string[];
  completedAt: string;
  /** layout.id desain yang dipakai sesi ini (kertas cetak ulang). */
  layoutId: string;
  printCount: number;
  reprinted: number;
};
/** `hours` = jam UTC "YYYY-MM-DDTHH" yang punya sesi, terbaru dulu; `total` = semua sesi selesai event. */
export type PiecePage = {
  total: number;
  hours: { hour: string; n: number }[];
  pieces: SessionPiece[];
};

/** Event dari bundle lokal (M6; Fase 2 lewat sync). */
export interface BoothEvents {
  list(): Promise<EventBundle[]>;
  active(): Promise<string | null>;
  setActive(id: string): Promise<void>;
  asset(eventId: string, assetId: string): Promise<Uint8Array<ArrayBuffer>>;
  /**
   * Hasil desain sesi selesai event ini di laptop ini, terbaru dulu (layar awal #143, galeri #145).
   * `before` = `completedAt` kartu terakhir halaman sebelumnya.
   */
  recentPieces(eventId: string, limit: number, before?: string): Promise<PiecePage>;
  /**
   * Event cloud yang sesinya masih di laptop, belum terkirim (#274): untuk pengingat saat aplikasi dibuka. Tanpa PIN,
   * isinya hanya nama event & jumlah sesi.
   */
  unsent(): Promise<{ name: string; sessions: number }[]>;
}

/** QRIS photobox lewat cloud (TSD §8). Satu-satunya langkah yang butuh internet; gagal = reject. */
export interface BoothPayments {
  create(req: PaymentCreateRequest): Promise<PaymentCreateResponse>;
  status(paymentId: string): Promise<PaymentStatus>;
}

/** Jepretan fotografer yang sudah tersimpan di laptop (Photo Stage #178). */
export type StageShotEvent = { path: string; width: number; height: number };
/** HP helper crew lewat WiFi (#206): ganti nama rombongan, atau pasang nama dari daftar ke rombongan aktif. */
export type StageRemote =
  | { kind: "rename"; id: string; name: string }
  | { kind: "pick"; name: string }
  /** Cetak dari galeri layar staf `#display=<kode>`: foto rombongan + desain cetak pilihan. */
  | { kind: "print"; id: string; path: string; choice: string };
/** Status bar laptop stage (#186). `camera` null = Camera Service tidak menjawab. */
export type StageStatus = {
  online: boolean;
  camera: { connected: boolean; model: string | null } | null;
  /** Rombongan yang asetnya masih antre upload. */
  pendingGroups: number;
  /** Dari id yang ditanyakan: yang masih antre. */
  pending: string[];
  /** Layar di device kedua lewat WiFi (#205): http://<IP>:<port>; kosong = tidak aktif. */
  lanUrls?: string[];
  /** Kode 4 digit HP helper (#206), dipasang di alamat `#helper=<kode>`. */
  helperKey?: string;
  /** Firewall Windows (#412): "blocked" = HP/laptop lain di WiFi venue tidak bisa membuka alamat di atas. */
  firewall?: FirewallState;
};
/** Mode layar laptop + TV (#274): Perluas / Duplikat / Hanya laptop / Hanya TV, atau buka Pengaturan layar OS. */
export type StageDisplayMode = "extend" | "clone" | "internal" | "external" | "settings";
/** Photo Stage (#178): ada hanya di laptop berperan `stage`. */
export interface BoothStage {
  /** Mulai/berhenti menerima jepretan rana fotografer (Canon, atau folder pantau aplikasi tether). */
  listen(on: boolean): Promise<void>;
  onShot(cb: (s: StageShotEvent) => void): Unsubscribe;
  /** Perintah dari HP helper (#206); tidak ada = platform tanpa layar WiFi. */
  onRemote?(cb: (m: StageRemote) => void): Unsubscribe;
  /** Ganti nama grup rombongan; tersinkron ke cloud walau fotonya sudah terunggah. */
  rename(sessionId: string, name: string | null): Promise<void>;
  status(ids: string[]): Promise<StageStatus>;
  /** Buka firewall Windows untuk WiFi venue (#412, izin admin lewat UAC); tidak ada = platform tanpa firewall. */
  allowFirewall?(): Promise<FirewallState | null>;
  /** Riwayat (#195): sembunyikan foto rombongan per idx (sisanya tampil); tersinkron ke cloud. */
  hide(sessionId: string, idx: number[]): Promise<void>;
  /** Riwayat (#195): tambah foto yang sudah diproses ke rombongan yang sudah selesai (Gabung). */
  append(sessionId: string, photoCount: number, assets: SessionAsset[]): Promise<void>;
  /** Jendela TV di layar kedua (#179). */
  tv: {
    publish(state: StageTvState): void;
    /** Keadaan terakhir (TV yang baru tersambung). */
    last(): Promise<StageTvState | null>;
    onState(cb: (s: StageTvState) => void): Unsubscribe;
    /** TV tersambung (jendela TV terbuka). */
    connected(): Promise<boolean>;
    onConnected(cb: (on: boolean) => void): Unsubscribe;
    /** Ganti mode layar (Windows) atau buka Pengaturan layar OS; "settings" = yang terjadi pengaturan dibuka. */
    displayMode?(mode: StageDisplayMode): Promise<"switched" | "settings">;
  };
}

/** Job cetak tamu Guest Cam (#223) + gambar frame yang sudah diunduh proses utama. */
export type LocalGuestPrint = GuestPrintJob & { bytes: Uint8Array<ArrayBuffer> };

export interface BoothPlatform {
  camera: BoothCamera;
  /** Gagal = reject. Sesi tetap selesai walau print gagal (FSD §1.10). */
  printer: {
    submit(job: PrintJob): Promise<void>;
    /** Cetak lagi dari galeri lewat antrean & tabel print_jobs yang sama (#145). */
    reprint(req: ReprintRequest): Promise<ReprintResult>;
  };
  /**
   * Warna cetakan printer bersama (#261): kirim nilai laptop ini, terima nilai laptop printer (null = pakai milik
   * sendiri). Tidak ada = platform tanpa printer bersama.
   */
  printShareTone?(local: PrintTone | null): Promise<PrintTone | null>;
  /** Laptop ini Print Station (#224): hanya mencetak foto tamu Guest Cam, tanpa sesi foto. */
  printStation?: boolean;
  /** Cetak tamu Guest Cam (#223). Tidak ada = platform tanpa cloud (uji/browser). Offline = daftar kosong. */
  guestPrints?: {
    claim(eventId: string, paper: string): Promise<LocalGuestPrint[]>;
    report(id: string, status: "printed" | "failed", error?: string): Promise<void>;
  };
  storage: BoothStorage;
  db: BoothDb;
  crew: BoothCrew;
  events: BoothEvents;
  payments: BoothPayments;
  // ponytail: sync (Fase 2), keepAwake/kiosk (M5) ditambah saat ada pemakainya.
  /** Cek Camera Service hidup. */
  health(): Promise<CommandResult<"system.health">>;
  /** Kabari shell tiap pergantian fase (log, screenshot uji). */
  phaseChanged(phase: string): void;
  /** Live view di-mirror (bawaan true); false = seperti yang dilihat kamera. */
  mirrorLiveView?: boolean;
  /** Laptop Photo Stage (#178); tidak ada = booth biasa. */
  stage?: BoothStage;
  /** Laptop Layar galeri (#281); tidak ada = peran lain. */
  display?: BoothDisplay;
}

/** Laptop Photo Stage yang ditampilkan Layar galeri (#281): `url` = alamat terakhir, dicari ulang lewat `id`. */
export type StageTarget = { id: string; name: string; key: string; url: string };
/**
 * Layar galeri (#281): laptop yang hanya menampilkan galeri tamu laptop Photo Stage lewat WiFi. `check()` = null kalau
 * belum ada laptop tujuan; "badkey" = kode laptop stage berubah; "unreachable" = sedang dicari ulang.
 */
export type BoothDisplay = {
  check(): Promise<{ target: StageTarget; state: "ok" | "badkey" | "unreachable" } | null>;
  find(): Promise<FoundHub[]>;
  connect(url: string, key: string): Promise<StageTarget | "badkey" | null>;
  /** Lupakan laptop tujuan (mode crew) → halaman Hubungkan tampil lagi. */
  forget(): Promise<void>;
};
