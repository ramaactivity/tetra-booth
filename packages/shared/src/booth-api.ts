import { z } from "zod";
import { InstagramSchema } from "./guest-cam";
import { SESSION_ID_PATTERN } from "./ids";

/** Kontrak API booth ↔ cloud (TSD §7). Endpoint lain ditambah di milestone Fase 2 masing-masing. */

export const PairRequest = z.object({ code: z.string().regex(/^\d{6}$/) });
export type PairRequest = z.infer<typeof PairRequest>;

/** Jenis perangkat (devices.kind): laptop booth, tablet Tetra Mingle, meja cetak Air Station. */
export const DeviceKind = z.enum(["booth", "mingle", "station"]);
export type DeviceKind = z.infer<typeof DeviceKind>;

export const PairResponse = z.object({
  token: z.string().min(40),
  deviceId: z.uuid(),
  name: z.string(),
  shortCode: z.string(),
  /** Kosong dari server lama = booth. */
  kind: DeviceKind.optional(),
});
export type PairResponse = z.infer<typeof PairResponse>;

/**
 * Ringkasan kondisi booth di heartbeat, disimpan di devices.status untuk pemantauan dari admin.
 * Setiap field opsional dan ditoleransi (`catch`): field lama/rusak (mis. booth ≤ 0.5.39 mengirim printer
 * sebagai teks) dibuang saja, heartbeat tetap diterima supaya booth tidak tampak offline.
 */
const tolerant = <T extends z.ZodType>(s: T) => s.optional().catch(undefined);
const count = z.number().int().nonnegative();
export const BoothStatus = z.object({
  /** Id event aktif (UUID cloud atau id bundle lokal). */
  activeEvent: tolerant(z.string().max(64)),
  activeEventName: tolerant(z.string().max(120)),
  camera: tolerant(
    z.object({
      // fuji & tablet: tablet Tetra Mingle (DSLR Fujifilm lewat PTP, atau kamera tablet sendiri).
      kind: z.enum([
        "webcam",
        "simulated",
        "hotfolder",
        "canon",
        "sony",
        "lumix",
        "nikon",
        "fuji",
        "tablet",
      ]),
      /** null = tidak dipantau main (webcam dikelola renderer). */
      connected: z.boolean().nullable(),
      model: z.string().max(80).nullable(),
    }),
  ),
  printer: tolerant(
    z.object({
      name: z.string().max(120).nullable(),
      status: z.string().max(40),
      message: z.string().max(200).nullable(),
    }),
  ),
  paper: tolerant(z.object({ remaining: count, capacity: count })),
  failedPrints: tolerant(count),
  uploadPending: tolerant(count),
  /**
   * Sesi & file yang masih di laptop per event cloud (#271, offline-first): admin tahu event mana yang belum
   * terkirim lengkap walau sesinya belum pernah sampai ke cloud. Hanya event yang masih punya antrean.
   */
  uploadsByEvent: tolerant(
    z.array(z.object({ eventId: z.string().max(40), sessions: count, files: count })).max(50),
  ),
  lastError: tolerant(z.string().max(300).nullable()),
  diskFreeGb: tolerant(z.number().nonnegative()),
  /** Tablet Mingle: baterai tablet. */
  battery: tolerant(z.object({ pct: z.number().int().min(0).max(100), charging: z.boolean() })),
  /**
   * Tablet Mingle: meja cetak (laptop printer lewat WiFi). `reason` = sebab terakhir tidak tersambung, apa adanya
   * (mis. jawaban laptop tidak terbaca), supaya error tidak lagi ditelan jadi "tidak menjawab" (#410).
   */
  desk: tolerant(
    z.object({
      name: z.string().max(80).nullable(),
      url: z.string().max(120).nullable(),
      state: z.enum(["ok", "badkey", "unreachable", "none"]),
      pending: count,
      reason: z.string().max(300).nullable(),
    }),
  ),
});
export type BoothStatus = z.infer<typeof BoothStatus>;

/** Batas satu kiriman log perangkat (#410): cukup untuk menelusuri ±1 jam terakhir, tetap ringan. */
export const LOG_MAX_LINES = 400;
export const LOG_MAX_CHARS = 400;
/** Error yang dikirim sendiri tanpa diminta, per heartbeat (sisanya digabung "×n" di perangkat). */
export const LOG_MAX_ERRORS = 20;

/** Rahasia yang mungkin tercetak di log (token device, kunci URL bertanda tangan) disamarkan sebelum disimpan. */
export const redactLog = (s: string) =>
  s
    .replace(/Bearer\s+\S+/gi, "Bearer ***")
    .replace(/\b(token|key|secret|password|signature|x-amz-[a-z-]+)=[^&\s"']+/gi, "$1=***");

/**
 * Log perangkat menumpang heartbeat (#410): `report` = jawaban atas "Minta laporan" admin (log terakhir lengkap),
 * `error` = error serius yang dikirim sendiri. Baris kepanjangan dipotong, bukan ditolak (Postel).
 */
export const DeviceLog = z.object({
  kind: z.enum(["report", "error"]),
  lines: z
    .array(z.string().transform((s) => redactLog(s).slice(0, LOG_MAX_CHARS)))
    .max(LOG_MAX_LINES)
    .transform((a) => a.filter(Boolean)),
});
export type DeviceLog = z.infer<typeof DeviceLog>;

/**
 * Error serius yang menunggu dikirim (#410), dipakai laptop booth & tablet Mingle. Pesan yang sama digabung ("×n"),
 * jumlah pesan berbeda dibatasi supaya error beruntun tidak membanjiri server. `peek()` mengambil yang tertua;
 * `ack()` baru membuangnya setelah server menerima (offline = tetap menunggu).
 */
export function createErrorBuffer(max = 100) {
  const pending = new Map<string, { at: string; n: number }>();
  let dropped = 0;
  return {
    add(msg: string, at = new Date()) {
      const p = pending.get(msg);
      if (p) p.n++;
      else if (pending.size < max) pending.set(msg, { at: at.toISOString(), n: 1 });
      else dropped++;
    },
    peek() {
      const batch = [...pending].slice(0, LOG_MAX_ERRORS);
      const lines = batch.map(([m, p]) => `${p.at} ${m}${p.n > 1 ? ` (×${p.n})` : ""}`);
      const last = batch.length === pending.size;
      if (last && dropped) lines.push(`${dropped} error lain tidak dicatat (terlalu banyak)`);
      return {
        lines,
        ack() {
          for (const [m] of batch) pending.delete(m);
          if (last) dropped = 0;
        },
      };
    },
  };
}

export const HeartbeatRequest = z.object({
  appVersion: z.string().max(40),
  screen: z.object({ width: z.number().int(), height: z.number().int() }).optional(),
  status: BoothStatus.catch({}).default({}),
  /** Log rusak tidak boleh membuat heartbeat ditolak (perangkat tampak offline): dibuang saja. */
  logs: DeviceLog.optional().catch(undefined),
});
export type HeartbeatRequest = z.infer<typeof HeartbeatRequest>;

/** Jawaban heartbeat. `report` = admin meminta laporan: kirim status + log terakhir sekarang. Server lama: tanpa `report`. */
export const HeartbeatResponse = z.object({ ok: z.boolean(), report: z.boolean().optional() });
export type HeartbeatResponse = z.infer<typeof HeartbeatResponse>;

/** Kode error API booth (body `{ error }`). */
export type BoothApiError =
  | "bad_request"
  | "unauthorized"
  | "invalid_code"
  | "rate_limited"
  | "not_found"
  | "conflict"
  | "payment_unavailable"
  /** Objek R2 tidak ada / ukurannya beda dari laporan perangkat: unggah ulang (DECISIONS #336). */
  | "size_mismatch"
  | "server_error";

/**
 * Versi aplikasi booth terbaru (`dev-builds/latest.json` di R2, ditulis `pnpm dist:dev`, DECISIONS #80).
 * GET /api/booth/update menambahkan `url` installer bertanda tangan (bukan *.r2.dev yang diblokir ISP).
 */
export const BoothRelease = z.object({
  version: z.string().regex(/^\d+\.\d+\.\d+$/),
  key: z.string().min(1),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  size: z.number().int().positive(),
  /** Blockmap installer (update diferensial, DECISIONS #139); tidak ada = booth mengunduh penuh. */
  blockmapKey: z.string().min(1).optional(),
});
export type BoothRelease = z.infer<typeof BoothRelease>;

/** Rilis APK Tetra Mingle di R2 (`dev-builds/mingle-latest.json`, DECISIONS #348). */
export const MingleRelease = z.object({
  version: z.string().regex(/^\d+\.\d+\.\d+$/),
  /** Android versionCode = mayor×10000 + minor×100 + patch; update hanya kalau lebih besar dari yang terpasang. */
  versionCode: z.number().int().positive(),
  key: z.string().min(1),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  size: z.number().int().positive(),
});
export type MingleRelease = z.infer<typeof MingleRelease>;
export const MingleUpdateResponse = MingleRelease.extend({ url: z.url() });
export type MingleUpdateResponse = z.infer<typeof MingleUpdateResponse>;
/** Booth lama mengabaikan `blockmapUrl` (z.object membuang kunci tak dikenal). */
export const BoothUpdateResponse = BoothRelease.extend({
  url: z.url(),
  blockmapUrl: z.url().optional(),
});

/**
 * DLL SDK kamera untuk booth yang sudah dipasangkan (DECISIONS #112, Lumix #214, Nikon #216): disimpan privat di R2
 * (lisensi pabrikan, repo public), booth mengunduh sendiri ke folder kit lalu mencocokkan ukuran + sha256.
 * Nikon: `nikon` = modul MAID klasik + satu NkdPTP.dll; `nikonz` = Remote SDK v2 (Z baru) di subfolder `z`.
 */
const NIKON_DLLS = ["NkdPTP.dll", "NkRoyalmile.dll", "dnssd.dll"] as const;
export const SDK_FILES = {
  edsdk: ["EDSDK.dll", "EdsImage.dll"],
  lumix: ["Lmxptpif.dll"],
  nikon: [
    ...NIKON_DLLS,
    "Type0001.md3",
    "Type0002.md3",
    "Type0003.md3",
    "Type0004.md3",
    "Type0005.md3",
    "Type0006.md3",
    "Type0007.md3",
    "Type0008.md3",
    "Type0009.md3",
    "Type0010.md3",
    "Type0011.md3",
    "Type0012.md3",
    "Type0013.md3",
    "Type0014.md3",
    "Type0015.md3",
    "Type0016.md3",
    "Type0017.md3",
    "Type0018.md3",
    "Type0019.md3",
    "Type0020.md3",
    "Type0021.md3",
    "Type0022.md3",
    "Type0023.md3",
    "Type0024.md3",
    "Type0025.md3",
    "Type0026.md3",
    "Type0027.md3",
    "Type0028.md3",
    "Type0029.md3",
    "Type0030.md3",
    "Type0031.md3",
  ],
  nikonz: [
    "ControlServiceLayer.dll",
    ...NIKON_DLLS,
    "DC_PTP_Config.config",
    "MaidLayer.config",
    "RangeValue.config",
  ],
} as const;
export type SdkKit = keyof typeof SDK_FILES;
export const SdkKit = z.enum(["edsdk", "lumix", "nikon", "nikonz"]);
export const EDSDK_FILES = SDK_FILES.edsdk;
export const EdsdkManifest = z.object({
  version: z.string().min(1).max(40),
  files: z
    .array(
      z.object({
        // Nama file saja (dipakai booth sebagai path di folder kit).
        name: z.string().regex(/^[\w.-]+\.(dll|md3|config)$/),
        size: z.number().int().positive(),
        sha256: z.string().regex(/^[0-9a-f]{64}$/),
      }),
    )
    .min(1)
    .max(64),
});
export const EdsdkResponse = EdsdkManifest.extend({
  files: z.array(EdsdkManifest.shape.files.element.extend({ url: z.url() })),
});
export type EdsdkResponse = z.infer<typeof EdsdkResponse>;
export type BoothUpdateResponse = z.infer<typeof BoothUpdateResponse>;

/** a > b untuk versi "x.y.z". */
export const newerVersion = (a: string, b: string) => {
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) > (pb[i] ?? 0);
  return false;
};

/** GET /api/booth/events: event yang ditugaskan ke device ini. */
export const BoothEventsResponse = z.object({
  events: z.array(
    z.object({
      id: z.uuid(),
      name: z.string(),
      bundleVersion: z.number().int(),
      /** Untuk daftar acara Tetra Mingle (M02). Opsional: server lama tidak mengirim. */
      date: z.string().optional(),
      start: z.string().optional(),
      end: z.string().optional(),
      location: z.string().optional(),
    }),
  ),
  /** Nama device terbaru di admin (#405): booth & tablet memperbarui nama simpanan sejak pairing. */
  device: z.object({ name: z.string() }).optional(),
});
export type BoothEventsResponse = z.infer<typeof BoothEventsResponse>;

/**
 * GET /api/booth/events/{id}/bundle: `config` = config.json bundle lokal (EventBundleSchema, id = id event),
 * `files` = isi folder bundle; booth mengunduh file yang sha256-nya berbeda.
 */
export const BundleManifest = z.object({
  bundleVersion: z.number().int(),
  config: z.record(z.string(), z.unknown()),
  files: z.array(
    z.object({
      file: z.string(),
      sha256: z.string().regex(/^[0-9a-f]{64}$/),
      url: z.url(),
    }),
  ),
});
export type BundleManifest = z.infer<typeof BundleManifest>;

/** Isi kolom events.bundle (ditulis skrip event:push, Fase 3: admin). */
export const StoredBundle = z.object({
  config: z.record(z.string(), z.unknown()),
  files: z.array(z.object({ file: z.string(), sha256: z.string(), key: z.string() })),
});
export type StoredBundle = z.infer<typeof StoredBundle>;

export const AssetKindSchema = z.enum([
  "strip",
  "strip_web",
  "original",
  "thumb_strip",
  "thumb_original",
  "animation",
  "video",
]);
export type AssetKindName = z.infer<typeof AssetKindSchema>;
/** Aset sesi = JPEG, kecuali animasi (GIF) & video hitung mundur (MP4, #117). Dipakai key R2, URL bertanda tangan, PUT booth. */
export const assetFile = (kind: AssetKindName) =>
  kind === "animation"
    ? { ext: "gif", contentType: "image/gif" }
    : kind === "video"
      ? { ext: "mp4", contentType: "video/mp4" }
      : { ext: "jpg", contentType: "image/jpeg" };

/** POST /api/booth/sessions: upsert metadata sesi (idempotent per id). */
export const SessionUpsert = z.object({
  id: z.string().regex(SESSION_ID_PATTERN),
  eventId: z.uuid(),
  startedAt: z.iso.datetime(),
  completedAt: z.iso.datetime(),
  photoCount: z.number().int().min(0).max(20),
  retakeCount: z.number().int().min(0).max(100),
  printCount: z.number().int().min(0).max(20),
  /** Photobox: pembayaran paket sesi ini (harus lunas & milik organisasi device). */
  paymentId: z.uuid().optional(),
  /** Jumlah aset yang akan diunggah; sesi `complete` saat semuanya tercatat. */
  assetCount: z.number().int().min(1).max(50),
  /** Sesi mode "Tes dulu" crew (#153): tidak dihitung di statistik, rekap, galeri. Booth lama = tidak dikirim. */
  isTest: z.boolean().optional(),
  /** Photo Stage (#178) / Tetra Mingle: sumber sesi; tidak dikirim = booth. */
  source: z.enum(["booth", "stage", "mingle"]).optional(),
  /** Tetra Mingle: nomor ambil cetakan, mis. M1-127. */
  pickupCode: z
    .string()
    .regex(/^[A-Z]\d{0,3}-\d{1,6}$/)
    .optional(),
  /**
   * Photo Stage (#195): nomor foto (idx original) yang disembunyikan dari tamu & galeri (riwayat laptop stage:
   * Sembunyikan / Pisah / Gabung). Tidak dikirim = tidak diubah; [] = semua tampil.
   */
  hiddenIdx: z.array(z.number().int().min(1).max(20)).max(20).optional(),
  /** Photo Stage: nama grup rombongan (null = tanpa nama). Upsert ulang = ganti nama. */
  groupName: z.string().trim().max(120).nullable().optional(),
});
export type SessionUpsert = z.infer<typeof SessionUpsert>;

const AssetRef = z.object({ kind: AssetKindSchema, idx: z.number().int().min(0).max(20) });

/** POST /api/booth/uploads/sign: URL PUT R2 bertanda tangan (15 menit), satu per aset. */
export const SignRequest = z.object({
  sessionId: z.string().regex(SESSION_ID_PATTERN),
  assets: z.array(AssetRef).min(1).max(20),
});
export const SignResponse = z.object({
  uploads: z.array(AssetRef.extend({ url: z.url(), key: z.string() })),
});
export type SignResponse = z.infer<typeof SignResponse>;

/** POST /api/booth/sessions/{id}/assets: catat aset yang sudah masuk R2 (idempotent per key). */
export const AssetsRequest = z.object({
  assets: z
    .array(AssetRef.extend({ bytes: z.number().int().min(1) }))
    .min(1)
    .max(20),
});
export const AssetsResponse = z.object({
  uploadStatus: z.enum(["pending", "partial", "complete"]),
});
export type AssetsResponse = z.infer<typeof AssetsResponse>;

/** POST /api/booth/events/{id}/gallery-link: aktifkan link galeri klien event ini (idempotent), balas slug. */
export const GalleryLinkResponse = z.object({ slug: z.string().regex(/^[\w-]{1,100}$/) });
export type GalleryLinkResponse = z.infer<typeof GalleryLinkResponse>;

/**
 * POST /api/booth/events/{id}/cloud-settings (Backstage tahap 2, #295): setelan cloud yang boleh diubah crew dari
 * booth — link, Guest Cam, lead capture, kartu promo, branding halaman tamu. `patch` kosong/tidak ada = hanya baca.
 * Harga, mode, nama/tanggal tetap dari admin. Teks kosong = dihapus; `guestColor` null = warna bawaan.
 */
export const CloudSettingsPatch = z
  .object({
    clientLink: z.boolean(),
    liveLink: z.boolean(),
    guestCam: z.boolean(),
    leadCapture: z.boolean(),
    promoCard: z.boolean(),
    tagline: z.string().trim().max(40),
    clientName: z.string().trim().max(120),
    clientInstagram: z.array(InstagramSchema).max(6),
    guestColor: z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/)
      .nullable(),
  })
  .partial()
  .strict();
export type CloudSettingsPatch = z.input<typeof CloudSettingsPatch>;
export const CloudSettingsRequest = z.object({ patch: CloudSettingsPatch.optional() });
export const CloudSettings = z.object({
  slug: z.string(),
  /** Segmen path galeri klien `/g/<clientPath>` (slug + kode, audit 27 Nov); null = link klien belum aktif. */
  clientPath: z.string().nullish(),
  clientLink: z.boolean(),
  liveLink: z.boolean(),
  /** Guest Cam aktif = setelan nyala + link /c ada. */
  guestCam: z.boolean(),
  /** Path halaman Guest Cam (/c/…) kalau link ada. */
  guestPath: z.string().nullable(),
  leadCapture: z.boolean(),
  /** Field + teks persetujuan sudah diatur di admin; tanpa itu lead capture tidak bisa dinyalakan dari booth. */
  leadReady: z.boolean(),
  promoCard: z.boolean(),
  tagline: z.string(),
  clientName: z.string(),
  clientInstagram: z.array(z.string()),
  guestColor: z.string().nullable(),
});
export type CloudSettings = z.infer<typeof CloudSettings>;

/** POST /api/track (publik, rate-limited): analytics halaman tamu (FSD §2). */
export const TrackRequest = z.object({
  sessionId: z.string().regex(SESSION_ID_PATTERN),
  type: z.enum(["qr_open", "save", "save_all"]),
});
export type TrackRequest = z.infer<typeof TrackRequest>;

/**
 * POST /api/booth/payments: tagihan QRIS (TSD §8). Booth tidak pernah mengirim nominal; server menghitung dari
 * pengaturan event. `extraPrints` > 0 = tambahan cetak setelah foto (A7b), selain itu paket layout.
 */
export const PaymentCreateRequest = z.object({
  eventId: z.uuid(),
  sessionId: z.string().regex(SESSION_ID_PATTERN),
  layoutId: z.string().regex(/^[\w-]{1,40}$/),
  extraPrints: z.number().int().min(1).max(9).optional(),
});
export type PaymentCreateRequest = z.infer<typeof PaymentCreateRequest>;

export const PaymentStatus = z.enum(["pending", "paid", "expired", "failed"]);
export type PaymentStatus = z.infer<typeof PaymentStatus>;

/** Masa berlaku QRIS (TSD §8). Satu sumber untuk server (expiresAt) dan hitung mundur booth (jam laptop bisa meleset). */
export const PAYMENT_EXPIRES_MS = 5 * 60_000;

export const PaymentCreateResponse = z.object({
  paymentId: z.uuid(),
  qrString: z.string().min(1),
  amount: z.number().int(),
  expiresAt: z.iso.datetime({ offset: true }),
});
export type PaymentCreateResponse = z.infer<typeof PaymentCreateResponse>;

/** GET /api/booth/payments/{id} */
export const PaymentStatusResponse = z.object({ status: PaymentStatus });
