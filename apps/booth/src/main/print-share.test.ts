import { createSocket } from "node:dgram";
import { mkdtemp, readdir, readFile, writeFile } from "node:fs/promises";
import { networkInterfaces, tmpdir } from "node:os";
import { join } from "node:path";
import { HUB_HELLO, HubFound } from "@tetra/shared";
import { afterAll, describe, expect, it } from "vitest";
import { ServiceUnavailable } from "./camera-client";
import { checkHub, createHubClient, findHubs, safeName, startPrintHub } from "./print-share";

const FIND_PORT = 47_991;
const until = async (ok: () => boolean) => {
  for (let i = 0; i < 50 && !ok(); i++) await new Promise((r) => setTimeout(r, 20));
};

describe("printer bersama (#261)", async () => {
  const dir = await mkdtemp(join(tmpdir(), "print-share-"));
  const printed: { jobId: string; copies: number; paper: string; from: string }[] = [];
  const hub = startPrintHub({
    id: "hub1",
    key: "1234",
    name: () => "Operator",
    inbox: join(dir, "inbox"),
    backup: join(dir, "backup"),
    has: (id) => printed.some((p) => p.jobId === id),
    print: async (j) => {
      printed.push({ jobId: j.jobId, copies: j.copies, paper: j.paper, from: j.from });
    },
    // Laptop printer menjawab status job kiriman booth (hanya job yang ia kenal).
    jobs: (ids) =>
      Object.fromEntries(
        ids
          .filter((id) => printed.some((p) => p.jobId === id))
          .map((id) => [id, { status: "failed", error: "kertas habis" }]),
      ),
    status: () => ({
      printer: { status: "ready" },
      paper: { remaining: 300, capacity: 400 },
      tone: null,
    }),
    log: () => {},
    port: 0,
    findPort: FIND_PORT,
  });
  afterAll(() => hub.close());
  await until(() => hub.port() !== null);
  const url = `http://127.0.0.1:${hub.port()}`;
  const sheet = join(dir, "strip.jpg");
  await writeFile(sheet, Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]));

  const backup = (h: Record<string, string>, body: Buffer<ArrayBuffer>) =>
    fetch(`${url}/backup`, {
      method: "POST",
      headers: { "x-tetra-key": "1234", "content-type": "image/jpeg", ...h },
      body,
    });
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 9, 9]);

  it("tablet Mingle: salinan soft file masuk folder acara / nomor ambil, kirim ulang menimpa tanpa sisa", async () => {
    const h = {
      "x-tetra-folder": encodeURIComponent("2026-12-19 Nikah: Ana & Budi"),
      "x-tetra-sub": "M1-7",
      "x-tetra-file": "foto-1.jpg",
    };
    expect((await backup(h, jpeg)).status).toBe(200);
    expect((await backup(h, jpeg)).status).toBe(200);
    const folder = join(dir, "backup", "2026-12-19 Nikah Ana & Budi", "M1-7");
    expect(await readdir(folder)).toEqual(["foto-1.jpg"]);
    expect(await readFile(join(folder, "foto-1.jpg"))).toEqual(jpeg);
  });

  it("salinan: nama file aneh, folder kosong, bukan JPEG, kode salah ditolak", async () => {
    const ok = { "x-tetra-folder": "Acara", "x-tetra-sub": "M1-8", "x-tetra-file": "foto-1.jpg" };
    expect((await backup({ ...ok, "x-tetra-file": "../x.jpg" }, jpeg)).status).toBe(400);
    expect((await backup({ ...ok, "x-tetra-folder": ".." }, jpeg)).status).toBe(400);
    expect((await backup(ok, Buffer.from("halo"))).status).toBe(400);
    expect((await backup({ ...ok, "x-tetra-key": "9999" }, jpeg)).status).toBe(403);
  });

  it("nama folder aman untuk Windows", () => {
    expect(safeName(encodeURIComponent("a/../b"))).toBe("a .. b");
    expect(safeName(" ..rahasia. ")).toBe("rahasia");
    expect(safeName("%E0%A4%A")).toBe("");
  });

  it("booth menemukan laptop printer lewat siaran UDP", async () => {
    const found = await findHubs(400, ["127.0.0.1"], FIND_PORT);
    expect(found).toEqual([{ id: "hub1", name: "Operator", url }]);
  });

  it("jawaban pencarian ikut membawa semua IPv4 laptop (#411)", async () => {
    const s = createSocket("udp4");
    const reply = new Promise<string>((ok) => s.on("message", (m) => ok(m.toString())));
    s.bind(0, () => s.send(HUB_HELLO, FIND_PORT, "127.0.0.1"));
    const x = HubFound.parse(JSON.parse(await reply));
    s.close();
    expect(x.addrs).toEqual(
      Object.values(networkInterfaces())
        .flat()
        .filter((a) => a?.family === "IPv4" && !a.internal)
        .map((a) => a?.address)
        .slice(0, 16),
    );
  });

  it("kode salah ditolak, kode benar membalas status", async () => {
    expect(await checkHub(url, "9999", "Booth A")).toBe("badkey");
    const st = await checkHub(url, "1234", "Booth A");
    expect(st && st !== "badkey" && st.paper.remaining).toBe(300);
    expect(hub.peers().map((p) => p.name)).toContain("Booth A");
  });

  it("kirim ulang job yang sama tidak mencetak dua kali", async () => {
    const c = createHubClient({
      hub: { id: "hub1", name: "Operator", key: "1234", url },
      from: () => "Garden ✿",
      log: () => {},
    });
    const job = { jobId: "01JX-abc", path: sheet, copies: 2, paper: "2x6x2" as const };
    await c.submit(job);
    await c.submit(job);
    expect(printed).toEqual([
      { jobId: "lan-01JX-abc", copies: 2, paper: "2x6x2", from: "Garden ✿" },
    ]);
  });

  it("tablet Mingle: nomor ambil (x-tetra-label) ikut nama pengirim; label aneh diabaikan", async () => {
    const post = (jobId: string, label: string) =>
      fetch(`${url}/print`, {
        method: "POST",
        body: Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
        headers: {
          "x-tetra-key": "1234",
          "x-tetra-from": encodeURIComponent("Mingle 2"),
          "x-tetra-job": jobId,
          "x-tetra-copies": "1",
          "x-tetra-paper": "4R",
          "x-tetra-label": label,
        },
      });
    expect((await post("mg-1", "M1-127")).ok).toBe(true);
    expect((await post("mg-2", "<script>")).ok).toBe(true);
    expect(printed.slice(-2).map((p) => p.from)).toEqual(["Mingle 2 · M1-127", "Mingle 2"]);
  });

  it("booth menanyakan hasil cetak kirimannya (id tanpa awalan lan-)", async () => {
    const c = createHubClient({
      hub: { id: "hub1", name: "Operator", key: "1234", url },
      from: () => "Booth A",
      log: () => {},
    });
    expect(await c.jobs(["01JX-abc", "belum-ada", "bad id!"])).toEqual({
      "01JX-abc": { status: "failed", error: "kertas habis" },
    });
    const off = createHubClient({
      hub: { id: "hub1", name: "Operator", key: "1234", url: "http://127.0.0.1:1" },
      from: () => "Booth A",
      log: () => {},
    });
    expect(await off.jobs(["01JX-abc"])).toBeNull();
  });

  it("laptop printer tidak terjangkau = antre (ServiceUnavailable), kode salah = gagal", async () => {
    const off = createHubClient({
      hub: { id: "hub1", name: "Operator", key: "1234", url: "http://127.0.0.1:1" },
      from: () => "Booth B",
      log: () => {},
      find: async () => [],
    });
    const job = { jobId: "x1", path: sheet, copies: 1, paper: "4R" as const };
    await expect(off.submit(job)).rejects.toBeInstanceOf(ServiceUnavailable);
    const bad = createHubClient({
      hub: { id: "hub1", name: "Operator", key: "0000", url },
      from: () => "Booth B",
      log: () => {},
    });
    const e = await bad.submit(job).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(Error);
    expect(e).not.toBeInstanceOf(ServiceUnavailable);
  });

  it("IP laptop printer berubah: booth mencarinya lagi lewat id", async () => {
    const c = createHubClient({
      hub: { id: "hub1", name: "Operator", key: "1234", url: "http://127.0.0.1:1" },
      from: () => "Booth C",
      log: () => {},
      find: () => findHubs(300, ["127.0.0.1"], FIND_PORT),
    });
    expect(await c.poll()).toBeNull();
    expect(c.url()).toBe(url);
    expect((await c.poll()) !== null).toBe(true);
  });
});
