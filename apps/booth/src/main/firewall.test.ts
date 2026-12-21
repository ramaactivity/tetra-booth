import { describe, expect, it } from "vitest";
import { judge } from "./firewall";

describe("firewall Windows (#412)", () => {
  it("izin Private saja dari jendela Windows = tertutup untuk WiFi venue", () => {
    // Aturan yang dibuat jendela izin Windows bila hanya "Private" dicentang (TCP+UDP).
    const prompt = [
      { a: "Allow", p: "Private" },
      { a: "Allow", p: "Private" },
      { a: "Block", p: "Public" },
      { a: "Block", p: "Public" },
    ];
    expect(judge(prompt)).toBe("blocked");
    expect(judge([])).toBe("blocked");
    expect(judge([{ a: "Allow", p: "Domain, Private" }])).toBe("blocked");
  });

  it("aturan Allow semua profil tanpa Block = terbuka", () => {
    expect(judge([{ a: "Allow", p: "Any" }])).toBe("ok");
    expect(
      judge([
        { a: "Allow", p: "Private" },
        { a: "Allow", p: "Private, Public" },
      ]),
    ).toBe("ok");
    expect(
      judge([
        { a: "Allow", p: "Any" },
        { a: "Block", p: "Domain, Public" },
      ]),
    ).toBe("blocked");
  });
});
