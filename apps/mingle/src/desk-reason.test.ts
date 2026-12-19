import { afterEach, expect, test, vi } from "vitest";

vi.mock("@tetra/platform-capacitor", () => ({ files: {}, kv: {} }));

import { checkDesk, deskReason } from "./desk";

const reply = (status: number, body: unknown) =>
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify(body), { status })),
  );
afterEach(() => vi.unstubAllGlobals());

// Acara Sentul 19 Des (#410): laptop menjawab, tapi alasan gagal dulu ditelan jadi "tidak menjawab".
test("alasan meja cetak gagal tercatat apa adanya", async () => {
  const live = {
    id: "hub",
    name: "Booth Rama",
    printer: { status: "ready", message: null },
    paper: { remaining: 0, capacity: 700 },
    tone: null,
  };
  reply(200, live);
  expect(await checkDesk("http://172.16.1.21:47880", "8427", "Tablet Acuy")).toMatchObject({
    name: "Booth Rama",
  });
  expect(deskReason()).toBeNull();

  reply(200, { ...live, paper: "rusak" });
  expect(await checkDesk("http://172.16.1.21:47880", "8427", "Tablet Acuy")).toBeNull();
  expect(deskReason()).toMatch(/^jawaban laptop tidak terbaca \(paper: /);

  reply(403, { error: "kode printer salah" });
  expect(await checkDesk("http://172.16.1.21:47880", "1111", "Tablet Acuy")).toBe("badkey");
  expect(deskReason()).toBe("kode printer salah");

  vi.stubGlobal(
    "fetch",
    vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    }),
  );
  expect(await checkDesk("http://172.20.10.3:47880", "8427", "Tablet Acuy")).toBeNull();
  expect(deskReason()).toBe("tidak terjangkau (Failed to fetch)");
});
