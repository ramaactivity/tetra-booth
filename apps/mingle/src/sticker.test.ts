import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { lookTexts } from "./screens/EventText";
import { Look, STICKER_CATS, STICKER_STYLES } from "./sticker";

describe("gaya teks acara", () => {
  it("semua file font ikut di APK dan tiap jenis acara punya 4 gaya", () => {
    for (const s of STICKER_STYLES)
      for (const r of [s.tag, s.name, s.date])
        expect(existsSync(new URL(`../public/fonts/${r.font}.woff2`, import.meta.url))).toBe(true);
    for (const c of STICKER_CATS) expect(STICKER_STYLES.filter((s) => s.cat === c)).toHaveLength(4);
  });

  it("teks kosong ikut data acara, ketikan crew menang", () => {
    const ev = { name: "Arif & Anne", tagline: "The Wedding of", date: "2026-11-28" };
    expect(lookTexts(ev, Look.parse({}))).toEqual({
      tag: "The Wedding of",
      name: "Arif & Anne",
      date: "Sabtu, 28 November 2026",
    });
    expect(lookTexts(ev, Look.parse({ name: "Arif & Anne Wedding" })).name).toBe(
      "Arif & Anne Wedding",
    );
  });
});
