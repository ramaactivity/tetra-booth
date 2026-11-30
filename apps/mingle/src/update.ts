import { Capacitor, registerPlugin } from "@capacitor/core";
import type { MingleUpdateResponse } from "@tetra/shared";
import { ApiError, api } from "./api";

/** Plugin native apps/mingle/android/.../AppUpdatePlugin.java. */
const AppUpdate = registerPlugin<{
  info(): Promise<{ version: string; versionCode: number; canInstall: boolean }>;
  allow(): Promise<void>;
  install(o: { url: string; sha256: string }): Promise<void>;
  addListener(
    e: "progress",
    cb: (p: { pct: number }) => void,
  ): Promise<{ remove: () => Promise<void> }>;
}>("AppUpdate");

export type UpdateCheck =
  | { kind: "latest"; version: string }
  | { kind: "available"; version: string; release: MingleUpdateResponse; canInstall: boolean }
  | { kind: "error"; code: string };

/** Versi terpasang (layar crew). Browser dev: versi package tidak tersedia. */
export const installedVersion = async () =>
  Capacitor.isNativePlatform() ? (await AppUpdate.info()).version : "dev";

/** Bandingkan versi terpasang dengan rilis terbaru di server (tidak pernah memasang sendiri). */
export async function checkUpdate(token: string): Promise<UpdateCheck> {
  try {
    const [me, release] = await Promise.all([AppUpdate.info(), api.update(token)]);
    return release.versionCode > me.versionCode
      ? { kind: "available", version: release.version, release, canInstall: me.canInstall }
      : { kind: "latest", version: me.version };
  } catch (e) {
    return { kind: "error", code: e instanceof ApiError ? e.code : "other" };
  }
}

/** Unduh + buka layar pasang Android. `onPct` = progres unduhan 0–100. */
export async function installUpdate(r: MingleUpdateResponse, onPct: (pct: number) => void) {
  const h = await AppUpdate.addListener("progress", (p) => onPct(p.pct));
  try {
    await AppUpdate.install({ url: r.url, sha256: r.sha256 });
  } finally {
    await h.remove();
  }
}

export const allowInstall = () => AppUpdate.allow();
