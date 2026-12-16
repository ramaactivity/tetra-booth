import { describe, expect, it } from "vitest";
import { camValue } from "./camera";

describe("camValue", () => {
  it("menerjemahkan ISO mentah Lumix, nilai lain apa adanya", () => {
    expect(camValue("iso", "268435556")).toBe("L.100");
    expect(camValue("iso_capture", "-1")).toBe("Auto");
    expect(camValue("iso", "400")).toBe("400");
    expect(camValue("shutterspeed", "1/250")).toBe("1/250");
    expect(camValue("iso_capture", "")).toBe("Sama live view");
  });
});
