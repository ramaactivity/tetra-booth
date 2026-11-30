import { createHmac } from "node:crypto";
import "./server-only";
import {
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { BoothRelease, MingleRelease } from "@tetra/shared";

const env = (k: string) => {
  const v = process.env[k];
  if (!v) throw new Error(`env ${k} belum diisi`);
  return v;
};

let s3: S3Client | undefined;
const client = () =>
  (s3 ??= new S3Client({
    region: "auto",
    // Path-style: host akun yang sama untuk semua bucket (terjangkau dari ISP Indonesia, W-026).
    forcePathStyle: true,
    endpoint: `https://${env("R2_ACCOUNT_ID")}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: env("R2_ACCESS_KEY_ID"),
      secretAccessKey: env("R2_SECRET_ACCESS_KEY"),
    },
  }));

/** URL PUT bertanda tangan untuk upload langsung dari booth ke R2 (TSD §4.2, berlaku 15 menit). */
export const presignPut = (key: string, contentType: string) =>
  getSignedUrl(
    client(),
    new PutObjectCommand({ Bucket: env("R2_BUCKET"), Key: key, ContentType: contentType }),
    { expiresIn: 15 * 60 },
  );

/**
 * Tanda tangan dibulatkan ke awal jam (audit 27 Nov): URL yang sama selama satu jam → browser & TV live memakai
 * cache, bukan mengunduh ulang tiap polling. Masa berlaku ditambah 1 jam supaya tetap ≥ `expiresIn` dari sekarang.
 */
const HOUR = 3_600_000;
export const stableSign = (expiresIn: number, now = Date.now()) => ({
  signingDate: new Date(Math.floor(now / HOUR) * HOUR),
  expiresIn: Math.min(expiresIn + 3600, 7 * 86_400),
});

/**
 * URL GET bertanda tangan ke endpoint S3 R2 (`*.r2.cloudflarestorage.com`). Dipakai untuk semua baca publik
 * karena `*.r2.dev` diblokir Internet Positif di ISP Indonesia (W-026, DECISIONS #63).
 * ponytail: tanpa cache CDN; ganti ke custom domain media.* setelah DNS pindah ke Cloudflare.
 */
export const presignGet = (key: string, expiresIn = 60 * 60) =>
  getSignedUrl(
    client(),
    new GetObjectCommand({ Bucket: env("R2_BUCKET"), Key: key }),
    stableSign(expiresIn),
  );

/**
 * URL GET bertanda tangan yang memaksa browser MENGUNDUH (Content-Disposition: attachment), bukan membuka gambar.
 * Dipakai tombol Download/Simpan saat fetch lintas origin ke R2 tidak bisa (CORS) atau di desktop.
 */
export const presignDownload = (key: string, filename: string, expiresIn = 60 * 60) =>
  getSignedUrl(
    client(),
    new GetObjectCommand({
      Bucket: env("R2_BUCKET"),
      Key: key,
      ResponseContentDisposition: `attachment; filename="${filename.replace(/[^\w.-]/g, "_")}"`,
    }),
    stableSign(expiresIn),
  );

/** Tulis objek dari server (overlay template admin). `cache` = Cache-Control (bawaan: isi tidak pernah berubah). */
export const putObject = (
  key: string,
  body: Uint8Array,
  contentType: string,
  cache = "public, max-age=31536000, immutable",
) =>
  client().send(
    new PutObjectCommand({
      Bucket: env("R2_BUCKET"),
      Key: key,
      Body: body,
      ContentType: contentType,
      CacheControl: cache,
    }),
  );

/** Ukuran objek dalam byte, atau null kalau belum ada (cek unggahan publik Guest Cam, #197). */
export const objectBytes = (key: string) =>
  client()
    .send(new HeadObjectCommand({ Bucket: env("R2_BUCKET"), Key: key }))
    .then((r) => r.ContentLength ?? 0)
    .catch(() => null);

/** Hapus objek (moderasi, retensi). Maks 1000 key per panggilan S3. */
export async function deleteObjects(keys: string[]) {
  for (let i = 0; i < keys.length; i += 1000) {
    const batch = keys.slice(i, i + 1000);
    if (batch.length)
      await client().send(
        new DeleteObjectsCommand({
          Bucket: env("R2_BUCKET"),
          Delete: { Objects: batch.map((Key) => ({ Key })), Quiet: true },
        }),
      );
  }
}

/** Semua key di bawah prefix (retensi: hapus satu event). */
export async function listKeys(prefix: string) {
  const keys: string[] = [];
  let token: string | undefined;
  do {
    const r = await client().send(
      new ListObjectsV2Command({
        Bucket: env("R2_BUCKET"),
        Prefix: prefix,
        ContinuationToken: token,
      }),
    );
    for (const o of r.Contents ?? []) if (o.Key) keys.push(o.Key);
    token = r.IsTruncated ? r.NextContinuationToken : undefined;
  } while (token);
  return keys;
}

/** Isi objek sebagai stream (ZIP galeri). */
export async function getStream(key: string) {
  const r = await client().send(new GetObjectCommand({ Bucket: env("R2_BUCKET"), Key: key }));
  return r.Body?.transformToWebStream();
}

/**
 * Folder privat DLL SDK kamera di R2 (DECISIONS #112; `lumix` #214, `nikon`/`nikonz` #216). Nama folder = HMAC dari secret R2 (tidak ada di
 * repo), jadi tidak bisa ditebak walau bucket punya akses publik r2.dev; booth hanya menerima URL bertanda tangan.
 */
export const edsdkPrefix = (kit: "edsdk" | "lumix" | "nikon" | "nikonz") =>
  `private/${kit}/${createHmac("sha256", env("R2_SECRET_ACCESS_KEY")).update(`tetra-${kit}`).digest("hex").slice(0, 32)}/`;

/**
 * Rilis booth di R2: `latest` = versi terbaru (DECISIONS #80); `stable` = versi yang ditandai owner terbukti stabil,
 * disimpan tiap laptop untuk "Kembali ke versi stabil" tanpa internet (`pnpm booth:stable <versi>`).
 */
export async function boothRelease(channel: "latest" | "stable" | "general" = "latest") {
  const stream = await getStream(`dev-builds/${channel}.json`).catch(() => undefined);
  if (!stream) return null;
  const r = BoothRelease.safeParse(await new Response(stream).json().catch(() => null));
  return r.success ? r.data : null;
}
export const latestBoothRelease = () => boothRelease("latest");

/** Rilis APK Tetra Mingle terbaru (ditulis scripts/publish-mingle.mjs). */
export async function mingleRelease() {
  const stream = await getStream("dev-builds/mingle-latest.json").catch(() => undefined);
  if (!stream) return null;
  const r = MingleRelease.safeParse(await new Response(stream).json().catch(() => null));
  return r.success ? r.data : null;
}

/**
 * Rilis bertahap (audit 27 Nov): `latest.json` = rilis terbaru (booth pilot), `general.json` = versi untuk semua
 * booth, dinaikkan owner lewat "Rilis ke semua booth". Belum ada general.json = semua booth dapat latest (perilaku lama).
 */
export async function boothReleases() {
  const [latest, general] = await Promise.all([boothRelease("latest"), boothRelease("general")]);
  return { latest, general: general ?? latest };
}

/** Naikkan versi semua booth ke rilis terbaru (salin latest.json → general.json). */
export async function promoteBoothRelease() {
  const latest = await boothRelease("latest");
  if (!latest) return null;
  await putObject(
    "dev-builds/general.json",
    new TextEncoder().encode(JSON.stringify(latest)),
    "application/json",
    "no-cache",
  );
  return latest.version;
}
