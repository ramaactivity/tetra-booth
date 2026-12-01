import { describe, expect, it } from "vitest";
import { decodeWidth, hourCursor, hourOf, nextCursor } from "./gallery";
import type { SessionPiece } from "./platform";

const piece = (completedAt: string): SessionPiece => ({
  sessionId: completedAt,
  path: "p",
  full: "f",
  photos: [],
  completedAt,
  layoutId: "l",
  printCount: 1,
  reprinted: 0,
});

describe("galeri tamu (#145)", () => {
  it("paging: halaman penuh → kursor = completedAt terakhir; halaman pendek = habis", () => {
    const page = [piece("2026-10-04T10:05:00.000Z"), piece("2026-10-04T10:01:00.000Z")];
    expect(nextCursor(page, 2)).toBe("2026-10-04T10:01:00.000Z");
    expect(nextCursor(page, 3)).toBeNull();
    expect(nextCursor([], 3)).toBeNull();
  });

  it("saklar jam: kursor tepat setelah jam itu", () => {
    expect(hourCursor("2026-10-04T10")).toBe("2026-10-04T11:00:00.000Z");
    expect("2026-10-04T10:59:59.999Z" < hourCursor("2026-10-04T10")).toBe(true);
    expect(hourOf("2026-10-04T10:59:59.999Z")).toBe("2026-10-04T10");
  });

  it("lebar decode: 2× piksel layar sebenarnya, tidak memperbesar file kecil", () => {
    expect(decodeWidth(160, 1, 1, 1200)).toBe(320);
    expect(decodeWidth(160, 0.711, 2, 1200)).toBe(456);
    expect(decodeWidth(160, 1, 2, 400)).toBe(400);
  });
});
