import { registerPlugin } from "@capacitor/core";
import { files, kv } from "@tetra/platform-capacitor";
import {
  HUB_FIND_PORT,
  HUB_HELLO,
  HUB_PORT,
  HubFound,
  HubJobStates,
  HubStatus,
} from "@tetra/shared";
import { z } from "zod";
import { held, listAllSessions, printJobs, type SessionManifest } from "./sessions";

/**
 * Meja cetak (MG5): tablet mengirim hasil cetak ke laptop printer Tetra Booth lewat WiFi lokal, memakai protokol
 * printer bersama yang sudah dipakai booth (#261, `@tetra/shared` print-hub). Tanpa internet. Nomor job = ID sesi,
 * jadi kiriman ulang (balasan hilang, WiFi putus) tidak pernah mencetak dua kali: laptop printer menolak job dobel.
 */

export const DeskTarget = z.object({
  id: z.string(),
  name: z.string(),
  key: z.string(),
  url: z.string(),
});
export type DeskTarget = z.infer<typeof DeskTarget>;
export type FoundDesk = { id: string; name: string; url: string };
/** Status terakhir: objek = tersambung, "badkey" = kode salah, null = tidak terjangkau. */
export type DeskCheck = HubStatus | "badkey" | null;
export type DeskState = { target: DeskTarget | null; check: DeskCheck; pending: number };

const KEY = "desk";
// ponytail: satu kunci kv per sesi tercetak (ratusan per acara); pindah ke satu berkas per acara kalau Preferences melambat.
const sentKey = (id: string) => `desk-sent:${id}`;
/** Hasil akhir job dari laptop printer (`GET /jobs`): {status, error}; ditulis sekali saat final. */
const doneKey = (id: string) => `desk-done:${id}`;
const FINAL = new Set(["done", "reprinted", "failed", "dismissed"]);

/** Status cetak satu job untuk mode crew (M07). */
export type PrintState =
  | { kind: "none" }
  | { kind: "waiting" }
  | { kind: "sent" }
  | { kind: "done" }
  | { kind: "failed"; error: string | null };

export async function printState(jobId: string): Promise<PrintState> {
  const done = await kv.get(doneKey(jobId));
  if (done) {
    const d = JSON.parse(done) as { status: string; error: string | null };
    return d.status === "failed" || d.status === "dismissed"
      ? { kind: "failed", error: d.error }
      : { kind: "done" };
  }
  return (await kv.get(sentKey(jobId))) ? { kind: "sent" } : { kind: "waiting" };
}

/** Status cetak sesi = job terakhirnya (Cetak lagi menggantikan hasil sebelumnya). */
export async function sessionPrint(m: SessionManifest): Promise<PrintState> {
  const last = printJobs(m).at(-1);
  return last ? printState(last) : { kind: "none" };
}

/** Tanyakan hasil job yang sudah terkirim tapi belum final (maks 100 per panggilan). */
async function pollResults(d: DeskTarget, from: string, ids: string[]) {
  const open: string[] = [];
  for (const id of ids) if (!(await kv.get(doneKey(id)))) open.push(id);
  if (!open.length) return;
  try {
    const r = await call(`${d.url}/jobs?ids=${open.slice(0, 100).join(",")}`, {
      headers: headers(d.key, from),
    });
    if (!r.ok) return;
    const st = HubJobStates.parse(await r.json());
    for (const [id, s] of Object.entries(st))
      if (FINAL.has(s.status)) await kv.set(doneKey(id), JSON.stringify(s));
  } catch {
    // Laptop printer tidak terjangkau: dicoba lagi di putaran berikutnya.
  }
}
const TIMEOUT_MS = 4000;
const POLL_MS = 5000;

const PrintFinder = registerPlugin<{
  find(o: { ms: number; port: number; hello: string }): Promise<{
    replies: { address: string; data: string }[];
  }>;
}>("PrintFinder");

/** Siaran UDP lewat plugin native; di browser (dev) tidak ada UDP → daftar kosong, pakai ketik alamat. */
export async function findDesks(ms = 1500): Promise<FoundDesk[]> {
  try {
    const { replies } = await PrintFinder.find({ ms, port: HUB_FIND_PORT, hello: HUB_HELLO });
    const out = new Map<string, FoundDesk>();
    for (const r of replies) {
      const x = HubFound.safeParse(JSON.parse(r.data));
      if (x.success && x.data.t === "tetra-print")
        out.set(x.data.id, {
          id: x.data.id,
          name: x.data.name,
          url: `http://${r.address}:${x.data.port}`,
        });
    }
    return [...out.values()];
  } catch {
    return [];
  }
}

/** Alamat ketik manual ("192.168.8.20" atau dengan port) → URL laptop printer. */
export const deskUrl = (addr: string) =>
  `http://${addr
    .trim()
    .replace(/^https?:\/\//, "")
    .replace(/\/+$/, "")}${/:\d+$/.test(addr.trim()) ? "" : `:${HUB_PORT}`}`;

/** fetch dengan batas waktu sendiri: fetch versi CapacitorHttp tidak selalu menghormati AbortSignal. */
async function call(url: string, init: RequestInit): Promise<Response> {
  let t: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      fetch(url, init),
      new Promise<never>((_, no) => {
        t = setTimeout(() => no(new Error("timeout")), TIMEOUT_MS * (init.body ? 5 : 1));
      }),
    ]);
  } finally {
    clearTimeout(t);
  }
}

const headers = (key: string, from: string) => ({
  "x-tetra-key": key,
  "x-tetra-from": encodeURIComponent(from),
});

export async function checkDesk(url: string, key: string, from: string): Promise<DeskCheck> {
  try {
    const r = await call(`${url}/status`, { headers: headers(key, from) });
    if (r.status === 403) return "badkey";
    return r.ok ? HubStatus.parse(await r.json()) : null;
  } catch {
    return null;
  }
}

export const loadDesk = async () => {
  const x = DeskTarget.safeParse(JSON.parse((await kv.get(KEY)) ?? "null"));
  return x.success ? x.data : null;
};
export const saveDesk = (d: DeskTarget | null) => kv.set(KEY, JSON.stringify(d));

/** Kirim satu lembar. true = diterima laptop printer (atau sudah pernah diterima). */
async function send(
  d: DeskTarget,
  from: string,
  m: SessionManifest,
  jobId: string,
): Promise<boolean | "badkey"> {
  const data = await files.read(`sessions/${m.id}/strip.jpg`);
  let r: Response;
  try {
    r = await call(`${d.url}/print`, {
      method: "POST",
      headers: {
        ...headers(d.key, from),
        "content-type": "image/jpeg",
        "x-tetra-job": jobId,
        "x-tetra-copies": "1",
        "x-tetra-paper": m.paper,
        "x-tetra-label": m.pickupCode,
      },
      // File, bukan Uint8Array: CapacitorHttp merusak body Uint8Array (DECISIONS #335).
      body: new File([data], "strip.jpg", { type: "image/jpeg" }),
    });
  } catch {
    return false;
  }
  if (r.status === 403) return "badkey";
  return r.ok;
}

/**
 * Antrean cetak di belakang layar, terpisah dari antrean unggah: cetak tidak pernah menunggu internet. Status
 * "terkirim" disimpan di kv per sesi (bukan di manifest) supaya tidak menimpa tulisan antrean unggah.
 */
export function startDesk(from: () => string, onState: (s: DeskState) => void) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running = false;
  let stopped = false;

  const run = async () => {
    if (running || stopped) return;
    running = true;
    clearTimeout(timer);
    try {
      // Sesi yang tamunya masih di layar hasil (boleh Ulang foto) belum dicetak, termasuk cetak otomatis.
      const all = (await listAllSessions()).filter((m) => !held(m)).reverse();
      const todo: { m: SessionManifest; job: string }[] = [];
      const sent: string[] = [];
      for (const m of all)
        for (const job of printJobs(m))
          if (await kv.get(sentKey(job))) sent.push(job);
          else todo.push({ m, job });
      let target = await loadDesk();
      if (!target) return onState({ target, check: null, pending: todo.length });
      let check = await checkDesk(target.url, target.key, from());
      if (check === null) {
        // IP laptop printer bisa berubah (router restart): cari lagi lewat id.
        const again = (await findDesks()).find((x) => x.id === target?.id);
        if (again && again.url !== target.url) {
          target = { ...target, url: again.url };
          await saveDesk(target);
          check = await checkDesk(target.url, target.key, from());
        }
      }
      let left = todo.length;
      if (check && check !== "badkey")
        for (const { m, job } of todo) {
          const ok = await send(target, from(), m, job);
          if (ok === "badkey") check = "badkey";
          if (ok !== true) break;
          await kv.set(sentKey(job), "1");
          sent.push(job);
          left--;
        }
      // Hasil cetak (selesai/gagal) untuk riwayat mode crew; yang terbaru dulu.
      if (check && check !== "badkey") await pollResults(target, from(), sent.reverse());
      onState({ target, check, pending: left });
    } finally {
      running = false;
      if (!stopped) timer = setTimeout(run, POLL_MS);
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
