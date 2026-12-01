import { describe, expect, it } from "vitest";
import { finish, onGuestSession, pause, Run, resume, runMs } from "./run";

describe("timer acara Mingle (#357)", () => {
  it("mulai saat tamu pertama, jeda tidak dihitung, selesai mengunci durasi", () => {
    const idle = Run.parse({ state: "waiting" });
    const started = onGuestSession(idle, "2026-12-01T10:00:00Z");
    expect(started?.state).toBe("running");
    expect(onGuestSession(started as Run, "2026-12-01T10:05:00Z")).toBeNull();
    const paused = pause(started as Run, "2026-12-01T11:00:00Z");
    const back = resume(paused, "2026-12-01T11:20:00Z");
    expect(back.state).toBe("running");
    expect(back.pausedMs).toBe(20 * 60_000);
    const done = finish(back, "2026-12-01T14:32:00Z");
    expect(done.state).toBe("finished");
    // 4j32m dikurangi jeda 20m = 4j12m
    expect(runMs(done, Date.parse("2026-12-01T20:00:00Z"))).toBe((4 * 60 + 12) * 60_000);
    // Lanjutkan setelah selesai: timer jalan lagi dari durasi yang sama
    const again = resume(done, "2026-12-01T14:40:00Z");
    expect(again.state).toBe("running");
    expect(runMs(again, Date.parse("2026-12-01T14:40:00Z"))).toBe((4 * 60 + 12) * 60_000);
  });
});
