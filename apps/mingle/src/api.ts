import { Capacitor } from "@capacitor/core";
import {
  AssetsResponse,
  BoothEventsResponse,
  BundleManifest,
  type HeartbeatRequest,
  HeartbeatResponse,
  MingleUpdateResponse,
  PairResponse,
  type SessionUpsert,
  SignResponse,
} from "@tetra/shared";

// Tablet: alamat produksi (fetch lewat HTTP native, capacitor.config.ts). Browser dev: proxy Vite ke web lokal.
const BASE =
  import.meta.env.VITE_API_BASE ??
  (Capacitor.isNativePlatform() ? "https://booth.tetraphoto.com" : "");

/** `code` = kode error API booth ("invalid_code", "rate_limited"…), "offline", atau "server_error". */
export class ApiError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

async function call(path: string, init: RequestInit = {}): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(BASE + path, init);
  } catch {
    throw new ApiError("offline");
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new ApiError(body?.error ?? "server_error");
  }
  return res.json();
}

const auth = (token: string) => ({ headers: { Authorization: `Bearer ${token}` } });
const post = (token: string, body: unknown): RequestInit => ({
  method: "POST",
  headers: { Authorization: `Bearer ${token}`, "content-type": "application/json" },
  body: JSON.stringify(body),
});

export const api = {
  pair: async (code: string) =>
    PairResponse.parse(
      await call("/api/booth/pair", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code }),
      }),
    ),
  /** Rilis APK terbaru (mode crew "Periksa pembaruan"). */
  update: async (token: string) =>
    MingleUpdateResponse.parse(await call("/api/booth/mingle-update", auth(token))),
  events: async (token: string) =>
    BoothEventsResponse.parse(await call("/api/booth/events", auth(token))),
  bundle: async (token: string, id: string) =>
    BundleManifest.parse(await call(`/api/booth/events/${id}/bundle`, auth(token))),
  /** Kabar 60 dtk + log (#410). */
  heartbeat: async (token: string, body: HeartbeatRequest) =>
    HeartbeatResponse.parse(await call("/api/booth/heartbeat", post(token, body))),
  upsertSession: (token: string, s: SessionUpsert) => call("/api/booth/sessions", post(token, s)),
  sign: async (token: string, sessionId: string, assets: { kind: string; idx: number }[]) =>
    SignResponse.parse(await call("/api/booth/uploads/sign", post(token, { sessionId, assets }))),
  recordAssets: async (
    token: string,
    id: string,
    assets: { kind: string; idx: number; bytes: number }[],
  ) =>
    AssetsResponse.parse(await call(`/api/booth/sessions/${id}/assets`, post(token, { assets }))),
};
