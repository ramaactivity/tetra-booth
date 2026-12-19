import { expect, test } from "vitest";
import { HubStatus } from "./print-hub";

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
