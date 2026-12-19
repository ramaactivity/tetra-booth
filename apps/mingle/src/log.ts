import { files } from "@tetra/platform-capacitor";
import { createErrorBuffer, LOG_MAX_LINES } from "@tetra/shared";

/**
 * Log tablet (#410, acara Sentul 19 Des): console disimpan di tablet supaya admin bisa "Minta laporan" dari jauh.
 * Tidak dikirim ke mana-mana kecuali diminta, atau error serius (lihat heartbeat.ts). Pesan yang sama beruntun
 * (mis. frame live view gagal 20×/dtk) digabung jadi satu baris "×n" supaya tidak menghapus riwayat penting.
 */
const KEEP = 1500;
const FILE = "logs/recent.log";
const SAVE_MS = 60_000;

const ring: string[] = [];
let prev = { key: "", n: 0 };
let dirty = false;
export const recentErrors = createErrorBuffer();

const text = (a: unknown): string => {
  if (a instanceof Error) return `${a.name}: ${a.message}`;
  if (typeof a === "string") return a;
  try {
    return JSON.stringify(a) ?? String(a);
  } catch {
    return String(a);
  }
};

/** Satu baris log: "2026-12-19T12:00:00.000Z WARN pesan". Dipakai console & kode yang mencatat langsung. */
export function logLine(level: "INFO" | "WARN" | "ERROR", ...args: unknown[]) {
  const msg = args.map(text).join(" ");
  const at = new Date();
  const key = `${level} ${msg}`;
  dirty = true;
  if (key === prev.key) {
    prev.n++;
    ring[ring.length - 1] = `${at.toISOString()} ${key} (×${prev.n})`;
  } else {
    prev = { key, n: 1 };
    ring.push(`${at.toISOString()} ${key}`);
    if (ring.length > KEEP) ring.splice(0, ring.length - KEEP);
  }
  if (level === "ERROR") recentErrors.add(key, at);
}

/** Baris terakhir untuk laporan admin. */
export const tailLog = (n = LOG_MAX_LINES) => ring.slice(-n);

async function save() {
  if (!dirty) return;
  dirty = false;
  try {
    await files.write(FILE, new TextEncoder().encode(ring.join("\n")));
  } catch {
    // Memori penuh / izin: log tetap ada di memori.
  }
}

/** Pasang sekali saat app dibuka: tee console, tangkap error tak tertangani, muat log sesi sebelumnya. */
export function setupLog() {
  for (const [name, level] of [
    ["log", "INFO"],
    ["info", "INFO"],
    ["warn", "WARN"],
    ["error", "ERROR"],
  ] as const) {
    const orig = console[name].bind(console);
    console[name] = (...args: unknown[]) => {
      orig(...args);
      logLine(level, ...args);
    };
  }
  addEventListener("error", (e) => logLine("ERROR", "tak tertangani:", e.error ?? e.message));
  addEventListener("unhandledrejection", (e) => logLine("ERROR", "promise gagal:", e.reason));
  void files
    .read(FILE)
    .then((b) => {
      const old = new TextDecoder().decode(b).split("\n").filter(Boolean);
      const room = Math.max(0, KEEP - ring.length - 1);
      ring.unshift(...old.slice(old.length - room), "--- aplikasi dibuka ulang ---");
    })
    .catch(() => {});
  setInterval(() => void save(), SAVE_MS);
  // Tablet dikunci / app ditutup crew: simpan dulu, timer bisa berhenti di latar belakang.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") void save();
  });
}
