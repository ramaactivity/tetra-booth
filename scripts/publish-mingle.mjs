// Upload APK rilis Tetra Mingle ke R2 `dev-builds/` (DECISIONS #348), pola sama dengan publish-booth.mjs.
// Pakai: node scripts/publish-mingle.mjs [apps/mingle/android/app/build/outputs/apk/release/app-release.apk]
// Butuh env R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET (mis. dari apps/web/.env.local).

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

const need = (k) =>
  process.env[k] ||
  (() => {
    throw new Error(`env ${k} belum diisi`);
  })();
const apk = process.argv[2] ?? "apps/mingle/android/app/build/outputs/apk/release/app-release.apk";
const { version } = JSON.parse(readFileSync("apps/mingle/package.json", "utf8"));
const [maj, min, patch] = version.split(".").map(Number);
const name = `Tetra-Mingle-${version}.apk`;
const s3 = new S3Client({
  region: "auto",
  endpoint: `https://${need("R2_ACCOUNT_ID")}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: need("R2_ACCESS_KEY_ID"),
    secretAccessKey: need("R2_SECRET_ACCESS_KEY"),
  },
});
const put = (Key, Body, ContentType) =>
  s3.send(
    new PutObjectCommand({
      Bucket: need("R2_BUCKET"),
      Key,
      Body,
      ContentType,
      CacheControl: "no-cache",
    }),
  );

const body = readFileSync(apk);
await put(`dev-builds/${name}`, body, "application/vnd.android.package-archive");
// Ditulis terakhir: tablet baru melihat rilis setelah APK-nya lengkap di R2.
const release = {
  version,
  versionCode: maj * 10000 + min * 100 + patch,
  key: `dev-builds/${name}`,
  sha256: createHash("sha256").update(body).digest("hex"),
  size: body.byteLength,
};
await put("dev-builds/mingle-latest.json", JSON.stringify(release, null, 2), "application/json");
console.log(
  `R2: ${name} (${(body.byteLength / 1e6).toFixed(1)} MB), mingle-latest.json → ${version}`,
);
