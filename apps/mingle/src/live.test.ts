import { describe, expect, it } from "vitest";
import { cropBox } from "./screens/Live";

describe("kotak potong slot", () => {
  it("mendatar 1280×800: slot 3:4 setinggi foto, slot 3:2 tanpa kotak", () => {
    const b = cropBox(3 / 4, 3 / 2, 1280, 800);
    expect(b?.h).toBeCloseTo(853.3, 1);
    expect(b?.w).toBeCloseTo(640, 1);
    expect(cropBox(3 / 2, 3 / 2, 1280, 800)).toBeNull();
  });
  it("tegak 800×1280 (kamera 2:3): slot 3:4 selebar foto", () => {
    const b = cropBox(3 / 4, 2 / 3, 800, 1280);
    expect(b?.w).toBeCloseTo(853.3, 1);
    expect(b?.h).toBeCloseTo(1137.8, 1);
  });
});
