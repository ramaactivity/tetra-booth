import { STICKER_STYLES } from "@tetra/shared";
import { beforeEach, describe, expect, it } from "vitest";
import { lookStore, lookTexts, newLook } from "./look";

const mem = new Map<string, string>();
beforeEach(() => {
  mem.clear();
  globalThis.localStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
    removeItem: (k: string) => void mem.delete(k),
  } as Storage;
});

describe("Tampilan layar awal (#361)", () => {
  it("belum diatur / rusak = null (layar awal bawaan), simpan & hapus per event", () => {
    expect(lookStore.get("ev1")).toBeNull();
    mem.set("tetra.look:ev1", "{rusak");
    expect(lookStore.get("ev1")).toBeNull();
    lookStore.set("ev1", { ...newLook("k3"), name: "Arif & Anne" });
    expect(lookStore.get("ev1")).toMatchObject({ style: "k3", color: "ink", name: "Arif & Anne" });
    expect(lookStore.get("ev2")).toBeNull();
    lookStore.set("ev1", null);
    expect(lookStore.get("ev1")).toBeNull();
  });

  it("teks kosong ikut data acara; 16 gaya, 4 per jenis", () => {
    const look = newLook("p1");
    expect(
      lookTexts({ name: "Arif & Anne", tagline: "The wedding of", date: "Sabtu" }, look),
    ).toEqual({
      tag: "The wedding of",
      name: "Arif & Anne",
      date: "Sabtu",
    });
    expect(STICKER_STYLES).toHaveLength(16);
  });
});
