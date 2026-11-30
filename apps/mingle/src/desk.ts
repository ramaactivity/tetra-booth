import { registerPlugin } from "@capacitor/core";
import { files, kv } from "@tetra/platform-capacitor";
import { HUB_FIND_PORT, HUB_HELLO, HUB_PORT, HubFound, HubStatus } from "@tetra/shared";
import { z } from "zod";
import { listAllSessions, type SessionManifest } from "./sessions";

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
async function send(d: DeskTarget, from: string, m: SessionManifest): Promise<boolean | "badkey"> {
  const data = await files.read(`sessions/${m.id}/strip.jpg`);
  let r: Response;
  try {
    r = await call(`${d.url}/print`, {
      method: "POST",
      headers: {
        ...headers(d.key, from),
        "content-type": "image/jpeg",
        "x-tetra-job": m.id,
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
      const all = (await listAllSessions()).filter((m) => m.print === "queued").reverse();
      const todo: SessionManifest[] = [];
      for (const m of all) if (!(await kv.get(sentKey(m.id)))) todo.push(m);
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
        for (const m of todo) {
          const ok = await send(target, from(), m);
          if (ok === "badkey") check = "badkey";
          if (ok !== true) break;
          await kv.set(sentKey(m.id), "1");
          left--;
        }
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
