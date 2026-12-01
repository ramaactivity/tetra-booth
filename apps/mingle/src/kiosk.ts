import { Capacitor, registerPlugin } from "@capacitor/core";

/** Kunci layar acara = sematan layar Android (KioskPlugin, #357). Di browser (dev) tidak melakukan apa-apa. */
const Kiosk = registerPlugin<{
  state(): Promise<{ locked: boolean }>;
  lock(): Promise<void>;
  unlock(): Promise<void>;
}>("Kiosk");

const native = () => Capacitor.getPlatform() === "android";

export const kioskLocked = async () => (native() ? (await Kiosk.state()).locked : false);
export const setKiosk = async (on: boolean) => {
  if (!native()) return;
  await (on ? Kiosk.lock() : Kiosk.unlock());
};
