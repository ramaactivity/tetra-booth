import { type BoothStorage, buildOutputs } from "@tetra/booth-core";
import { files } from "@tetra/platform-capacitor";
import { assetFile } from "@tetra/shared";
import { ApiError, api } from "./api";
import {
  held,
  listAllSessions,
  originalPath,
  piecePath,
  type SessionManifest,
  updateManifest,
} from "./sessions";

/**
 * Antrean unggah Mingle (TSD §4.2, sama dengan booth): upsert sesi → sign → PUT R2 → catat aset. Idempotent
 * (server upsert per ID sesi & key), berhenti saat offline, tidak pernah memblokir layar memotret.
 */

/** Sesi baru ditahan 15 dtk; sesi yang tamunya masih di layar hasil (`held`, boleh Ulang foto) ditahan sampai Selesai. */
export const HOLD_MS = 15_000;
/** Jeda coba ulang setelah gagal: 5 dtk, 15 dtk, 1 mnt, 5 mnt (maks). */
const BACKOFF = [5_000, 15_000, 60_000, 300_000];

const storage: BoothStorage = {
  sessionDir: async (id) => `sessions/${id}`,
  writeFile: async (path, bytes) => {
    await files.write(path, bytes);
  },
  readFile: files.read,
};

/** Aset turunan (strip_web, thumb, original 2400 px) dibuat sekali lewat buildOutputs booth-core, lalu dicatat. */
async function ensureAssets(m: SessionManifest): Promise<NonNullable<SessionManifest["assets"]>> {
  if (m.assets) return m.assets;
  const dir = `sessions/${m.id}`;
  const assets = await buildOutputs(
    storage,
    m.id,
    Array.from({ length: m.shots }, (_, i) => ({
      path: originalPath(m.id, i),
      url: "",
      width: 0,
      height: 0,
    })),
    { path: `${dir}/strip.jpg`, piecePath: await piecePath(m.id), url: "" },
  );
  await updateManifest(m.id, { assets });
  return assets;
}

async function uploadOne(token: string, m: SessionManifest) {
  const assets = await ensureAssets(m);
  await api.upsertSession(token, {
    id: m.id,
    eventId: m.eventId,
    startedAt: m.createdAt,
    completedAt: m.createdAt,
    photoCount: m.shots,
    retakeCount: m.retakes,
    printCount: m.print === "queued" ? 1 : 0,
    assetCount: assets.length,
    source: "mingle",
    pickupCode: m.pickupCode,
  });
  const { uploads } = await api.sign(
    token,
    m.id,
    assets.map(({ kind, idx }) => ({ kind, idx })),
  );
  // Ukuran yang benar-benar dikirim: server mencocokkannya dengan objek R2 (DECISIONS #336).
  const sent = new Map<string, number>();
  for (const u of uploads) {
    const a = assets.find((x) => x.kind === u.kind && x.idx === u.idx);
    if (!a) continue;
    let res: Response;
    try {
      const type = assetFile(a.kind).contentType;
      const data = await files.read(a.path);
      sent.set(`${a.kind}:${a.idx}`, data.byteLength);
      res = await fetch(u.url, {
        method: "PUT",
        headers: { "content-type": type },
        // Wajib File, bukan Uint8Array: fetch versi CapacitorHttp men-decode Uint8Array sebagai teks UTF-8 sehingga
        // JPEG rusak (byte FF → EF BF BD, terbukti 30 Nov); File dikirim base64 lalu di-decode utuh oleh native.
        body: new File([data], a.path.split("/").pop() ?? "asset", { type }),
      });
    } catch {
      throw new ApiError("offline");
    }
    if (!res.ok) throw new ApiError(`r2_${res.status}`);
  }
  const { uploadStatus } = await api.recordAssets(
    token,
    m.id,
    assets.map(({ kind, idx, bytes }) => ({
      kind,
      idx,
      bytes: sent.get(`${kind}:${idx}`) ?? bytes,
    })),
  );
  if (uploadStatus === "complete") await updateManifest(m.id, { assets, uploaded: true });
}

export type UploadState = { pending: number; error: string | null };

/**
 * Jalankan antrean di belakang layar. `onState` melapor jumlah sesi belum terunggah + error terakhir (untuk pill
 * status fotografer). Kembalikan { kick, stop }: `kick` = coba sekarang (mis. setelah jepretan tersimpan).
 */
export function startUploader(token: string, onState: (s: UploadState) => void) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running = false;
  let fails = 0;
  let stopped = false;

  const run = async () => {
    if (running || stopped) return;
    running = true;
    clearTimeout(timer);
    let next = 15_000;
    try {
      const todo = (await listAllSessions()).filter((m) => !m.uploaded && !m.test && !held(m));
      // Terlama dulu (FIFO); yang baru ditahan HOLD_MS.
      todo.reverse();
      let error: string | null = null;
      let left = todo.length;
      for (const m of todo) {
        if (Date.now() - Date.parse(m.createdAt) < HOLD_MS) {
          next = Math.min(next, HOLD_MS);
          continue;
        }
        try {
          await uploadOne(token, m);
          left--;
          fails = 0;
        } catch (e) {
          error = e instanceof ApiError ? e.code : String(e);
          next = BACKOFF[Math.min(fails++, BACKOFF.length - 1)] ?? 300_000;
          break; // offline / server bermasalah: berhenti, coba lagi nanti.
        }
        onState({ pending: left, error: null });
      }
      onState({ pending: left, error });
    } finally {
      running = false;
      if (!stopped) timer = setTimeout(run, next);
    }
  };
  void run();
  return {
    kick: () => void run(),
    stop: () => {
      stopped = true;
      clearTimeout(timer);
    },
  };
}
