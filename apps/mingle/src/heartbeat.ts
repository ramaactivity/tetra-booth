import type { BoothStatus, HeartbeatRequest } from "@tetra/shared";
import { api } from "./api";
import { logLine, recentErrors, tailLog } from "./log";
import { installedVersion } from "./update";

const HEARTBEAT_MS = 60_000;

/**
 * Kabar tablet ke admin tiap 60 dtk (#410), sama dengan laptop booth: status (acara, kamera, meja cetak, baterai,
 * antrean) + error serius yang menunggu. Jawaban `report` (admin menekan Minta laporan) → kirim log terakhir.
 * Hanya saat app di depan: tablet dikunci/app ditutup saat acara jalan memang harus tampak offline di admin.
 */
export function startHeartbeat(token: string, status: () => BoothStatus) {
  let version = "";
  let busy = false;
  const send = async (report: boolean) => {
    version ||= await installedVersion().catch(() => "?");
    const errs = report ? null : recentErrors.peek();
    const body: HeartbeatRequest = {
      appVersion: version,
      screen: { width: screen.width, height: screen.height },
      status: status(),
      ...(report
        ? { logs: { kind: "report", lines: tailLog() } }
        : errs?.lines.length
          ? { logs: { kind: "error", lines: errs.lines } }
          : {}),
    };
    const r = await api.heartbeat(token, body);
    errs?.ack();
    return r;
  };
  const tick = async () => {
    if (busy || document.visibilityState === "hidden") return;
    busy = true;
    try {
      if ((await send(false)).report) {
        logLine("INFO", "[laporan] admin meminta laporan, log terakhir dikirim");
        await send(true);
      }
    } catch {
      // Offline / server sibuk: error tetap menunggu, dicoba lagi putaran berikutnya.
    } finally {
      busy = false;
    }
  };
  void tick();
  const t = setInterval(() => void tick(), HEARTBEAT_MS);
  // Kembali ke depan (tablet dibuka lagi): kabari segera, jangan menunggu sampai 60 dtk.
  const wake = () => document.visibilityState === "visible" && void tick();
  document.addEventListener("visibilitychange", wake);
  return () => {
    clearInterval(t);
    document.removeEventListener("visibilitychange", wake);
  };
}
