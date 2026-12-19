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
import { logLine } from "./log";
import {
  held,
  jobCopies,
  listAllSessions,
  originalPath,
  piecePath,
  printJobs,
  type SessionManifest,
} from "./sessions";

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
/** Salinan soft file ke laptop printer: `left` sesi acara ini belum tersalin; ok=false = Tetra Booth laptop versi lama. */
export type DeskBackup = { left: number; ok: boolean };
export type DeskState = {
  target: DeskTarget | null;
  check: DeskCheck;
  pending: number;
  backup: DeskBackup | null;
};
/** Acara yang sedang dibuka di tablet: sesinya disalin lebih dulu, lalu sisa acara sebelumnya (lihat knownEvents). */
export type DeskEvent = { id: string; name: string; date: string };

const KEY = "desk";
// ponytail: satu kunci kv per sesi tercetak (ratusan per acara); pindah ke satu berkas per acara kalau Preferences melambat.
const sentKey = (id: string) => `desk-sent:${id}`;
/** Hasil akhir job dari laptop printer (`GET /jobs`): {status, error}; ditulis sekali saat final. */
const doneKey = (id: string) => `desk-done:${id}`;
/** Semua file sesi sudah tersalin ke laptop printer. */
const backupKey = (id: string) => `desk-backup:${id}`;
const FINAL = new Set(["done", "reprinted", "failed", "dismissed"]);

/**
 * Salinan memori kunci status cetak (hanya modul ini yang menulisnya): antrean membaca status tiap job tiap 5 dtk, dan
 * tiap baca kv = satu panggilan native. Kunci yang belum ada ikut diingat sebagai null.
 */
const mem = new Map<string, string | null>();
async function kget(k: string) {
  if (mem.has(k)) return mem.get(k) ?? null;
  const v = await kv.get(k);
  mem.set(k, v);
  return v;
}
async function kset(k: string, v: string) {
  await kv.set(k, v);
  mem.set(k, v);
}

/** Status cetak satu job untuk mode crew (M07). */
export type PrintState =
  | { kind: "none" }
  | { kind: "waiting" }
  | { kind: "sent" }
  | { kind: "done" }
  | { kind: "failed"; error: string | null };

export async function printState(jobId: string): Promise<PrintState> {
  const done = await kget(doneKey(jobId));
  if (done) {
    const d = JSON.parse(done) as { status: string; error: string | null };
    return d.status === "failed" || d.status === "dismissed"
      ? { kind: "failed", error: d.error }
      : { kind: "done" };
  }
  return (await kget(sentKey(jobId))) ? { kind: "sent" } : { kind: "waiting" };
}

/** Status cetak sesi = job terakhirnya (Cetak lagi menggantikan hasil sebelumnya). */
export async function sessionPrint(m: SessionManifest): Promise<PrintState> {
  const last = printJobs(m).at(-1);
  return last ? printState(last) : { kind: "none" };
}

/** Tanyakan hasil job yang sudah terkirim tapi belum final (maks 100 per panggilan). */
async function pollResults(d: DeskTarget, from: string, ids: string[]) {
  const open: string[] = [];
  for (const id of ids) if (!(await kget(doneKey(id)))) open.push(id);
  if (!open.length) return;
  try {
    const r = await call(`${d.url}/jobs?ids=${open.slice(0, 100).join(",")}`, {
      headers: headers(d.key, from),
    });
    if (!r.ok) return;
    const st = HubJobStates.parse(await r.json());
    for (const [id, s] of Object.entries(st))
      if (FINAL.has(s.status)) await kset(doneKey(id), JSON.stringify(s));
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
async function call(url: string, init: RequestInit, ms = TIMEOUT_MS * (init.body ? 5 : 1)) {
  let t: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      fetch(url, init),
      new Promise<never>((_, no) => {
        t = setTimeout(() => no(new Error("timeout")), ms);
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

/**
 * Sebab terakhir meja cetak tidak tersambung, apa adanya (#410). Dulu semua kegagalan ditelan jadi "tidak menjawab":
 * di acara Sentul 19 Des laptop sebenarnya menjawab, tapi jawabannya ditolak skema (printer.message null), dan
 * itu baru ketahuan setelah 40 menit foto layar bolak-balik. Sekarang dicatat di log dan ikut kabar ke admin.
 */
let reason: string | null = null;
export const deskReason = () => reason;
function note(url: string, r: string | null) {
  if (r === reason) return;
  reason = r;
  logLine(r ? "WARN" : "INFO", `[meja cetak] ${url}: ${r ?? "tersambung"}`);
}
const why = (e: unknown) => (e instanceof Error ? e.message : String(e));

export async function checkDesk(url: string, key: string, from: string): Promise<DeskCheck> {
  let r: Response;
  try {
    r = await call(`${url}/status`, { headers: headers(key, from) });
  } catch (e) {
    note(url, `tidak terjangkau (${why(e)})`);
    return null;
  }
  if (r.status === 403) {
    note(url, "kode printer salah");
    return "badkey";
  }
  if (!r.ok) {
    note(url, `laptop menjawab ${r.status}`);
    return null;
  }
  const st = HubStatus.safeParse(await r.json().catch(() => undefined));
  if (!st.success) {
    const i = st.error.issues[0];
    note(
      url,
      `jawaban laptop tidak terbaca (${i ? `${i.path.join(".")}: ${i.message}` : "bukan JSON"})`,
    );
    return null;
  }
  note(url, null);
  return st.data;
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
        "x-tetra-copies": String(jobCopies(m, jobId)),
        "x-tetra-paper": m.paper,
        "x-tetra-label": m.pickupCode,
      },
      // File, bukan Uint8Array: CapacitorHttp merusak body Uint8Array (DECISIONS #335).
      body: new File([data], "strip.jpg", { type: "image/jpeg" }),
    });
  } catch (e) {
    note(d.url, `kirim cetakan gagal (${why(e)})`);
    return false;
  }
  if (r.status === 403) return "badkey";
  if (!r.ok) note(d.url, `laptop menolak cetakan ${r.status}`);
  return r.ok;
}

/** Laptop printer menjawab 404 (versi lama): jangan tanya lagi tiap 5 dtk, cek ulang tiap menit (laptop baru diupdate langsung kebagian). */
let oldUntil = 0;

/** Folder acara (laptop & Documents tablet): tanggal acara (atau tanggal sesi WIB) + nama acara. */
export const folderOf = (ev: DeskEvent, m: SessionManifest) =>
  `${/^\d{4}-\d{2}-\d{2}/.test(ev.date) ? ev.date.slice(0, 10) : new Date(m.createdAt).toLocaleDateString("sv-SE", { timeZone: "Asia/Jakarta" })} ${ev.name}`;

/** File satu sesi yang disalin keluar aplikasi: [jalur di folder data aplikasi, nama di folder salinan]. */
export const sessionParts = async (m: SessionManifest): Promise<[string, string][]> => [
  ...Array.from({ length: m.shots }, (_, i): [string, string] => [
    originalPath(m.id, i),
    `foto-${i + 1}.jpg`,
  ]),
  [await piecePath(m.id), "desain.jpg"],
  [`sessions/${m.id}/strip.jpg`, "cetak.jpg"],
];

/**
 * Nama & tanggal acara yang pernah dibuka di tablet (manifest sesi hanya menyimpan id acara): salinan sesi acara
 * sebelumnya tetap bisa dikirim ke folder yang benar walau crew sudah ganti acara sebelum salinannya selesai.
 */
const EVENTS_KEY = "desk-events";
let known: Record<string, DeskEvent> | null = null;
export async function knownEvents(ev: DeskEvent | null) {
  if (!known) {
    const raw = await kv.get(EVENTS_KEY);
    try {
      known = JSON.parse(raw ?? "{}") as Record<string, DeskEvent>;
    } catch {
      known = {}; // Rusak: mulai lagi dari acara yang dibuka; cetak tidak boleh ikut berhenti.
    }
  }
  const k = known[ev?.id ?? ""];
  if (ev && (k?.name !== ev.name || k?.date !== ev.date)) {
    known[ev.id] = ev;
    await kv.set(EVENTS_KEY, JSON.stringify(known));
  }
  return known;
}

/** Sesi yang perlu disalin keluar aplikasi, acara yang sedang dibuka lebih dulu; acara tanpa nama tercatat dilewati. */
export function dueFirst(
  all: SessionManifest[],
  ev: DeskEvent | null,
  events: Record<string, DeskEvent>,
) {
  const out: { m: SessionManifest; ev: DeskEvent }[] = [];
  for (const m of all) {
    const e = events[m.eventId];
    if (e && !m.test && !m.open) out.push({ m, ev: e });
  }
  return out.sort((a, b) => Number(b.ev.id === ev?.id) - Number(a.ev.id === ev?.id));
}

/** Semua file sesi sudah ada di laptop printer. */
export const backedUp = async (id: string) => !!(await kget(backupKey(id)));

/**
 * Salin satu sesi ke laptop printer: foto asli resolusi penuh dari kamera + desain + lembar cetak. Dikirim ulang utuh
 * kalau terputus (laptop menimpa file yang sama). 404 = Tetra Booth laptop belum punya fitur salinan.
 */
async function backupOne(
  d: DeskTarget,
  from: string,
  ev: DeskEvent,
  m: SessionManifest,
): Promise<boolean | "unsupported"> {
  for (const [path, name] of await sessionParts(m)) {
    const data = await files.read(path).catch(() => null);
    if (!data) continue;
    let r: Response;
    try {
      r = await call(
        `${d.url}/backup`,
        {
          method: "POST",
          headers: {
            ...headers(d.key, from),
            "content-type": "image/jpeg",
            "x-tetra-folder": encodeURIComponent(folderOf(ev, m)),
            "x-tetra-sub": encodeURIComponent(m.pickupCode),
            "x-tetra-file": name,
          },
          body: new File([data], name, { type: "image/jpeg" }),
        },
        // Foto asli DSLR bisa 10–25 MB: batas waktu lebih longgar dari lembar cetak.
        60_000,
      );
    } catch {
      return false;
    }
    if (r.status === 404) return "unsupported";
    if (!r.ok) return false;
  }
  return true;
}

/**
 * Antrean cetak di belakang layar, terpisah dari antrean unggah: cetak tidak pernah menunggu internet. Status
 * "terkirim" disimpan di kv per sesi (bukan di manifest) supaya tidak menimpa tulisan antrean unggah.
 */
export function startDesk(
  from: () => string,
  onState: (s: DeskState) => void,
  current: () => DeskEvent | null = () => null,
) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running = false;
  let stopped = false;
  /** Cetak baru ditekan saat putaran berjalan: salinan berhenti di file berikutnya, putaran baru langsung mulai. */
  let kicked = false;
  /** Ada cetakan tertahan di putaran sebelumnya: alarm log hanya saat berubah. */
  let wasStuck = false;

  const run = async () => {
    if (running || stopped) return;
    running = true;
    kicked = false;
    clearTimeout(timer);
    try {
      // Sesi yang tamunya masih di layar hasil (boleh Ulang foto) belum dicetak, termasuk cetak otomatis.
      const all = (await listAllSessions()).filter((m) => !held(m)).reverse();
      const todo: { m: SessionManifest; job: string }[] = [];
      const sent: string[] = [];
      for (const m of all)
        for (const job of printJobs(m))
          if (await kget(sentKey(job))) sent.push(job);
          else todo.push({ m, job });
      let target = await loadDesk();
      if (!target) {
        if (todo.length && !wasStuck)
          logLine(
            "ERROR",
            `[meja cetak] ${todo.length} cetakan tertahan: meja cetak belum dipasang`,
          );
        wasStuck = todo.length > 0;
        return onState({ target, check: null, pending: todo.length, backup: null });
      }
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
          await kset(sentKey(job), "1");
          sent.push(job);
          left--;
        }
      // Hasil cetak (selesai/gagal) untuk riwayat mode crew; yang terbaru dulu.
      if (check && check !== "badkey") await pollResults(target, from(), sent.reverse());
      // Salinan soft file sesudah cetak: tidak pernah mendahului cetakan, berhenti begitu ada Cetak baru.
      let backup: DeskBackup | null = null;
      const ev = current();
      const events = await knownEvents(ev);
      if (check && check !== "badkey" && left === 0) {
        const due: { m: SessionManifest; ev: DeskEvent }[] = [];
        for (const d of dueFirst(all, ev, events))
          if (!(await kget(backupKey(d.m.id)))) due.push(d);
        // Cek dulu tanpa file: Tetra Booth laptop versi lama menjawab 404 (jangan kirim foto 10 MB tiap 5 dtk ke sana).
        const probe =
          due.length > 0 && Date.now() >= oldUntil
            ? await call(`${target.url}/backup`, {
                method: "POST",
                headers: headers(target.key, from()),
              }).catch(() => null)
            : null;
        if (probe?.status === 404) oldUntil = Date.now() + 60_000;
        backup = { left: due.length, ok: Date.now() >= oldUntil };
        if (due.length > 0 && (!probe || !backup.ok)) due.length = 0;
        for (const { m, ev: e } of due) {
          if (kicked || stopped) break;
          const r = await backupOne(target, from(), e, m);
          if (r === "unsupported") backup.ok = false;
          if (r !== true) break;
          await kset(backupKey(m.id), "1");
          backup.left--;
          onState({ target, check, pending: left, backup: { ...backup } });
        }
      }
      // Cetakan tertahan = error serius: tercatat sekali per kejadian, ikut kabar ke admin tanpa diminta (#410).
      const stuck = left > 0 && (!check || check === "badkey");
      if (stuck && !wasStuck)
        logLine(
          "ERROR",
          `[meja cetak] ${left} cetakan tertahan · ${target.name} (${target.url}): ${reason ?? "?"}`,
        );
      else if (!stuck && wasStuck) logLine("INFO", "[meja cetak] cetakan jalan lagi");
      wasStuck = stuck;
      onState({ target, check, pending: left, backup });
    } finally {
      running = false;
      if (!stopped) timer = setTimeout(run, kicked ? 0 : POLL_MS);
    }
  };
  void run();
  return {
    kick: () => {
      kicked = true;
      void run();
    },
    stop: () => {
      stopped = true;
      clearTimeout(timer);
    },
  };
}
