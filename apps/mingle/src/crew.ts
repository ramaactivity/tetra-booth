import { kv } from "@tetra/platform-capacitor";
import { isEmergencyPin, tokenHash } from "@tetra/shared";

/**
 * PIN mode crew tablet (M07, sama dengan booth): 4 angka milik tablet ini, disimpan sebagai hash. Lupa PIN = kode
 * darurat 6 angka dari admin → Booth → Lupa PIN, dihitung dari token device jadi jalan tanpa internet.
 */
const KEY = "crew-pin";
const hash = (pin: string) => tokenHash(`tetra-mingle-crew:${pin}`);

export const hasPin = async () => !!(await kv.get(KEY));

export async function setPin(pin: string) {
  await kv.set(KEY, await hash(pin));
}

/** "ok" = PIN benar, "reset" = kode darurat admin (crew diminta membuat PIN baru), "wrong" = salah. */
export async function verifyPin(
  pin: string,
  deviceToken: string,
): Promise<"ok" | "reset" | "wrong"> {
  if (pin.length === 6 && (await isEmergencyPin(deviceToken, pin))) return "reset";
  const saved = await kv.get(KEY);
  return saved && saved === (await hash(pin)) ? "ok" : "wrong";
}
