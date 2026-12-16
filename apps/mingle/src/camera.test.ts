import { describe, expect, it, vi } from "vitest";
import { camValue, createSimulatedCamera } from "./camera";

// Penyimpanan tablet (Capacitor Preferences) ditiru di memori.
vi.mock("@tetra/platform-capacitor", () => {
  const m = new Map<string, string>();
  return {
    kv: {
      get: async (k: string) => m.get(k) ?? null,
      set: async (k: string, v: string) => void m.set(k, v),
    },
  };
});

describe("camValue", () => {
  it("menerjemahkan ISO mentah Lumix, nilai lain apa adanya", () => {
    expect(camValue("iso", "268435556")).toBe("L.100");
    expect(camValue("iso_capture", "-1")).toBe("Auto");
    expect(camValue("iso", "400")).toBe("400");
    expect(camValue("shutterspeed", "1/250")).toBe("1/250");
    expect(camValue("iso_capture", "")).toBe("Sama live view");
  });
});

describe("setelan saat jepret", () => {
  it("bawaan = nilai kamera saat ini, bukan sama live view", async () => {
    // Kamera simulasi membuat kanvas live view saat dibuat; di Node cukup tiruan kosong.
    vi.stubGlobal("OffscreenCanvas", class {});
    const cam = createSimulatedCamera();
    const ps = (await cam.props?.()) ?? [];
    expect(ps.find((p) => p.name === "iso_capture")?.value).toBe("400");
    expect(ps.find((p) => p.name === "shutter_capture")?.value).toBe("1/60");
    await cam.setProp?.("iso", "1600"); // live view digeser: setelan jepret tidak ikut
    const after = (await cam.props?.()) ?? [];
    expect(after.find((p) => p.name === "iso_capture")?.value).toBe("400");
  });
});
