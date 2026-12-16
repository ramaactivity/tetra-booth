import { describe, expect, it } from "vitest";
import { jobCopies, newManifest, printJobs, sheetCount } from "./sessions";

describe("lembar cetak sesi (Mode Event, #395)", () => {
  const base = newManifest("ev", "M1-1", { autoPrint: false, paper: "4R", shots: 3, test: false });

  it("cetakan pertama memakai pilihan crew, Cetak lagi tetap 1 lembar", () => {
    const m = { ...base, print: "queued" as const, copies: 4, reprints: 2 };
    expect(printJobs(m).map((j) => jobCopies(m, j))).toEqual([4, 1, 1]);
    expect(sheetCount(m)).toBe(6);
  });

  it("Cetak lagi n lembar: tiap job memakai jumlahnya sendiri, sesi lama tanpa daftar = 1 lembar", () => {
    const m = { ...base, print: "queued" as const, copies: 2, reprints: 3, reprintCopies: [3] };
    expect(printJobs(m).map((j) => jobCopies(m, j))).toEqual([2, 3, 1, 1]);
    expect(sheetCount(m)).toBe(7);
  });

  it("tanpa cetak = 0 lembar; lebih dari batas API (20) dibatasi supaya unggah tidak ditolak", () => {
    expect(sheetCount(base)).toBe(0);
    expect(sheetCount({ ...base, print: "queued", copies: 10, reprints: 15 })).toBe(20);
  });
});
