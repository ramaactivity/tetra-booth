import { expect, test } from "vitest";
import { HubStatus, pickHubs } from "./print-hub";

// Jawaban /status asli laptop printer di acara Sentul 19 Des: message null saat printer sehat.
test("HubStatus menerima printer.message null", () => {
  const live = {
    id: "hub",
    name: "Booth Rama",
    printer: { status: "ready", message: null },
    paper: { remaining: 0, capacity: 700 },
    tone: null,
  };
  expect(HubStatus.safeParse(live).success).toBe(true);
});

// Laptop dengan dua jaringan menjawab lewat alamat hotspot yang buntu dari tablet (Sentul 19 Des): pakai alamat lain
// yang dilaporkan laptop dan benar-benar menjawab.
test("pickHubs memilih alamat laptop yang terjangkau", async () => {
  const data = JSON.stringify({
    t: "tetra-print",
    id: "hub",
    name: "Booth Rama",
    port: 47880,
    addrs: ["172.20.10.3", "172.16.1.21"],
  });
  const probed: string[] = [];
  const found = await pickHubs([{ address: "172.20.10.3", data }], "tetra-print", async (u) => {
    probed.push(u);
    if (!u.includes("172.16.1.21")) throw new Error("timeout");
  });
  expect(found).toEqual([{ id: "hub", name: "Booth Rama", url: "http://172.16.1.21:47880" }]);
  expect(probed).toEqual(["http://172.20.10.3:47880", "http://172.16.1.21:47880"]);
});

test("pickHubs: laptop lama tanpa addrs, jawaban asing & rusak", async () => {
  const old = JSON.stringify({ t: "tetra-print", id: "a", name: "A", port: 47880 });
  const bad = JSON.stringify({ t: "tetra-print", id: "b", name: "B", port: 1, addrs: "x" });
  const stage = JSON.stringify({ t: "tetra-stage", id: "s", name: "S", port: 1 });
  const probe = async () => {
    throw new Error("tidak boleh dipanggil: calon cuma satu");
  };
  const found = await pickHubs(
    [
      { address: "10.0.0.2", data: old },
      { address: "10.0.0.3", data: bad },
      { address: "10.0.0.4", data: stage },
      { address: "10.0.0.5", data: "bukan json" },
    ],
    "tetra-print",
    probe,
  );
  expect(found).toEqual([
    { id: "a", name: "A", url: "http://10.0.0.2:47880" },
    { id: "b", name: "B", url: "http://10.0.0.3:1" },
  ]);
});
