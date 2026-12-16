import { describe, expect, it } from "vitest";
import { dueFirst } from "./desk";
import { newManifest } from "./sessions";

describe("antrean salinan sesi (laptop & Documents)", () => {
  const m = (ev: string, extra: object = {}) => ({
    ...newManifest(ev, "M1-1", { autoPrint: false, paper: "4R", shots: 3, test: false }),
    open: false,
    ...extra,
  });
  const events = {
    lama: { id: "lama", name: "Acara kemarin", date: "2026-12-18" },
    kini: { id: "kini", name: "Acara hari ini", date: "2026-12-19" },
  };

  it("acara yang dibuka lebih dulu, acara sebelumnya tetap ikut", () => {
    const list = [m("lama"), m("kini"), m("lama")];
    expect(dueFirst(list, events.kini, events).map((x) => x.m.eventId)).toEqual([
      "kini",
      "lama",
      "lama",
    ]);
  });

  it("tanpa sesi tes, sesi yang masih terbuka, atau acara yang namanya tidak tercatat", () => {
    const list = [m("kini", { test: true }), m("kini", { open: true }), m("asing"), m("lama")];
    expect(dueFirst(list, null, events).map((x) => x.m.eventId)).toEqual(["lama"]);
  });
});
