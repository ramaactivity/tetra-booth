import { describe, expect, it } from "vitest";
import {
  initialSession,
  type Photo,
  type SessionEvent,
  type SessionState,
  sessionReducer,
} from "../src/session";

const photo = (n: number): Photo => ({
  path: `/s/${n}.jpg`,
  url: `blob:${n}`,
  width: 3,
  height: 2,
});
const run = (events: SessionEvent[], from: SessionState = initialSession) =>
  events.reduce(sessionReducer, from);
const start: SessionEvent = { type: "START", sessionId: "abc", slots: 3, retakeMax: 1 };
const shoot = (n: number): SessionEvent[] => [
  { type: "COUNTDOWN_DONE" },
  { type: "CAPTURED", photo: photo(n) },
];
const shootAll = [
  ...shoot(1),
  { type: "PREVIEW_DONE" },
  ...shoot(2),
  { type: "PREVIEW_DONE" },
  ...shoot(3),
  { type: "PREVIEW_DONE" },
  { type: "REVEAL_DONE" },
] satisfies SessionEvent[];

describe("sessionReducer", () => {
  it("alur lengkap: attract → 3 foto → review → compose → cetak → QR → attract", () => {
    const review = run([start, ...shootAll]);
    expect(review.phase).toBe("review");
    expect(review.photos.map((p) => p?.path)).toEqual(["/s/1.jpg", "/s/2.jpg", "/s/3.jpg"]);

    const qr = run(
      [
        { type: "CONTINUE", prints: 2 },
        {
          type: "COMPOSED",
          strip: { path: "/s/strip.jpg", piecePath: "/s/strip.jpg", url: "blob:s" },
        },
        { type: "PRINT_DONE", ok: true },
      ],
      review,
    );
    expect(qr.phase).toBe("qr");
    expect(qr.prints).toBe(2);
    expect(qr.print).toBe("pending");
    expect(qr.sessionId).toBe("abc");
    expect(sessionReducer(qr, { type: "FINISH" })).toEqual(initialSession);
  });

  it("hasil cetak: event bisa datang sebelum balasan submit; gagal tidak tertimpa", () => {
    const printing = run([
      start,
      ...shootAll,
      { type: "CONTINUE", prints: 1 },
      {
        type: "COMPOSED",
        strip: { path: "/s/strip.jpg", piecePath: "/s/strip.jpg", url: "blob:s" },
      },
    ]);
    expect(
      run(
        [
          { type: "PRINT_RESULT", ok: true },
          { type: "PRINT_DONE", ok: true },
        ],
        printing,
      ).print,
    ).toBe("done");
    expect(
      run(
        [
          { type: "PRINT_RESULT", ok: false },
          { type: "PRINT_DONE", ok: true },
        ],
        printing,
      ).print,
    ).toBe("failed");
    expect(run([{ type: "PRINT_DONE", ok: false }], printing)).toMatchObject({
      phase: "qr",
      print: "failed",
    });
    expect(sessionReducer(initialSession, { type: "PRINT_RESULT", ok: false }).print).toBe(
      "pending",
    );
  });

  it("preview antar foto menaikkan index; foto terakhir ke review", () => {
    const s = run([start, ...shoot(1)]);
    expect(s.phase).toBe("preview");
    const s2 = sessionReducer(s, { type: "PREVIEW_DONE" });
    expect([s2.phase, s2.index]).toEqual(["countdown", 1]);
  });

  it("retake: hanya foto itu yang diganti, kembali ke review, dibatasi retakeMax", () => {
    const review = run([start, ...shootAll]);
    const retake = run([{ type: "RETAKE", index: 1 }, ...shoot(9)], review);
    expect(retake.phase).toBe("review");
    expect(retake.photos.map((p) => p?.path)).toEqual(["/s/1.jpg", "/s/9.jpg", "/s/3.jpg"]);
    expect(retake.retakesUsed).toEqual([0, 1, 0]);
    // batas 1x: retake kedua untuk foto yang sama diabaikan
    expect(sessionReducer(retake, { type: "RETAKE", index: 1 })).toBe(retake);
    // foto lain masih boleh
    expect(sessionReducer(retake, { type: "RETAKE", index: 0 }).phase).toBe("countdown");
  });

  it("retake photobox: jam sesi yang dijeda di layar hasil diganti sisa waktunya (#392)", () => {
    const review = run([start, ...shootAll]);
    expect(sessionReducer(review, { type: "RETAKE", index: 0, deadline: 123 }).deadline).toBe(123);
    expect(sessionReducer(review, { type: "RETAKE", index: 0 }).deadline).toBe(review.deadline);
  });

  it("retake di luar batas index diabaikan", () => {
    const review = run([start, ...shootAll]);
    expect(sessionReducer(review, { type: "RETAKE", index: 5 })).toBe(review);
  });

  it("capture gagal: retry otomatis 1x, lalu kamera_error, lalu lanjut dari foto yang gagal", () => {
    const capturing = run([
      start,
      ...shoot(1),
      { type: "PREVIEW_DONE" },
      { type: "COUNTDOWN_DONE" },
    ]);
    expect([capturing.phase, capturing.index, capturing.attempt]).toEqual(["capture", 1, 1]);

    const retry = sessionReducer(capturing, { type: "CAPTURE_FAILED" });
    expect([retry.phase, retry.attempt]).toEqual(["capture", 2]);

    const err = sessionReducer(retry, { type: "CAPTURE_FAILED" });
    expect(err.phase).toBe("camera_error");

    const resumed = run([{ type: "CAMERA_READY" }, ...shoot(2)], err);
    expect([resumed.phase, resumed.index]).toEqual(["preview", 1]);
    expect(resumed.photos[0]?.path).toBe("/s/1.jpg");
  });

  it("compose gagal: lewati cetak, langsung QR", () => {
    const s = run([
      start,
      ...shootAll,
      { type: "CONTINUE", prints: 1 },
      { type: "COMPOSE_FAILED" },
    ]);
    expect(s.phase).toBe("qr");
  });

  it("event di fase yang salah diabaikan (tidak ada lompatan state)", () => {
    expect(sessionReducer(initialSession, { type: "CAPTURED", photo: photo(1) })).toBe(
      initialSession,
    );
    expect(sessionReducer(initialSession, { type: "FINISH" })).toBe(initialSession);
    const review = run([start, ...shootAll]);
    expect(sessionReducer(review, { type: "CONTINUE", prints: -1 })).toBe(review);
    expect(
      sessionReducer(review, { type: "COMPOSED", strip: { path: "p", piecePath: "p", url: "u" } }),
    ).toBe(review);
    // Layar hasil (#354): "Selesai tanpa cetak" = 0 lembar → langsung QR setelah dirangkai.
    expect(
      run(
        [
          { type: "CONTINUE", prints: 0 },
          { type: "COMPOSED", strip: { path: "p", piecePath: "p", url: "u" } },
        ],
        review,
      ),
    ).toMatchObject({ phase: "qr", prints: 0 });
    expect(run([start, start]).sessionId).toBe("abc");
  });

  describe("photobox (DECISIONS #70)", () => {
    const paid = run([
      { type: "PHOTOBOX_START", draftId: "pbx" },
      { type: "LAYOUT_CHOSEN", layoutId: "4r-grid" },
      { type: "PAID", paymentId: "pay-1" },
    ]);
    const pbStart: SessionEvent = { ...start, sessionId: "pbx", deadline: 1000 };

    it("layout → bayar paket → lunas → sesi dengan timer, pembayaran tercatat", () => {
      expect(paid).toMatchObject({ phase: "paid", layoutId: "4r-grid", paymentId: "pay-1" });
      const s = run([pbStart], paid);
      expect(s).toMatchObject({ phase: "countdown", sessionId: "pbx", deadline: 1000 });
      expect(s.paymentId).toBe("pay-1");
    });

    it("batal paket → pilih layout lagi; kembali → attract", () => {
      const cancel = run([
        { type: "PHOTOBOX_START", draftId: "pbx" },
        { type: "LAYOUT_CHOSEN", layoutId: "x" },
        { type: "PAYMENT_CANCEL" },
      ]);
      expect(cancel).toMatchObject({ phase: "layout_select", layoutId: null });
      expect(run([{ type: "BACK" }], cancel).phase).toBe("attract");
    });

    it("cetak 1 langsung (0 tetap 1, sudah dibayar); lebih dari 1 → bayar tambahan → cetak total; batal tambahan → 1 lembar", () => {
      const review = run([pbStart, ...shootAll], paid);
      const done = (n: number) =>
        run(
          [
            { type: "CONTINUE", prints: n },
            { type: "COMPOSED", strip: { path: "s", piecePath: "s", url: "u" } },
          ],
          review,
        );
      expect(done(1)).toMatchObject({ phase: "printing", prints: 1 });
      expect(done(0)).toMatchObject({ phase: "printing", prints: 1 });
      const pay = done(3);
      expect(pay).toMatchObject({ phase: "payment", paying: { for: "extra", extraPrints: 2 } });
      expect(run([{ type: "PAID", paymentId: "pay-2" }], pay)).toMatchObject({
        phase: "printing",
        prints: 3,
        paymentId: "pay-1",
      });
      expect(run([{ type: "PAYMENT_CANCEL" }], pay)).toMatchObject({
        phase: "printing",
        prints: 1,
      });
    });

    it("waktu habis: slot kosong diisi foto terakhir → compose → cetak 1 yang sudah dibayar; saat bayar tidak dipotong", () => {
      const one = run([pbStart, ...shoot(1)], paid);
      const up = run([{ type: "TIME_UP" }], one);
      expect(up.phase).toBe("compose");
      expect(up.photos.map((p) => p?.path)).toEqual(["/s/1.jpg", "/s/1.jpg", "/s/1.jpg"]);
      expect(
        run([{ type: "COMPOSED", strip: { path: "s", piecePath: "s", url: "u" } }], up),
      ).toMatchObject({ phase: "printing", prints: 1 });
      const paying = run(
        [
          pbStart,
          ...shootAll,
          { type: "CONTINUE", prints: 2 },
          { type: "COMPOSED", strip: { path: "s", piecePath: "s", url: "u" } },
        ],
        paid,
      );
      expect(run([{ type: "TIME_UP" }], paying).phase).toBe("payment");
    });

    it("mode event multi desain (#99): pilih desain → langsung foto, tanpa bayar; kembali → attract", () => {
      const picker = run([{ type: "CHOOSE_DESIGN" }]);
      expect(picker).toMatchObject({ phase: "layout_select", photobox: false, paying: null });
      expect(run([{ type: "BACK" }], picker).phase).toBe("attract");
      expect(
        run([{ type: "START", sessionId: "s1", slots: 4, retakeMax: 1, layoutId: "d2" }], picker),
      ).toMatchObject({ phase: "countdown", sessionId: "s1", slots: 4, layoutId: "d2" });
      // Photobox di layar pilih layout tetap harus bayar dulu: START ditolak.
      const pb = run([{ type: "PHOTOBOX_START", draftId: "d" }]);
      expect(run([{ type: "START", sessionId: "s1", slots: 3, retakeMax: 1 }], pb).phase).toBe(
        "layout_select",
      );
    });

    it("momen strip lalu warna di cek foto (#116, v4): reveal → review, pilih warna → compose dengan warna", () => {
      const reveal = run([start, ...shootAll.slice(0, -1)]);
      expect(reveal.phase).toBe("reveal");
      expect(run([{ type: "FILTER_CHOSEN", filter: "bw" }], reveal).filter).toBeNull();
      const picked = run(
        [{ type: "REVEAL_DONE" }, { type: "FILTER_CHOSEN", filter: "bw" }],
        reveal,
      );
      expect(picked).toMatchObject({ phase: "review", filter: "bw" });
      expect(run([{ type: "CONTINUE", prints: 1 }], picked)).toMatchObject({
        phase: "compose",
        filter: "bw",
      });
      expect(run([{ type: "TIME_UP" }], reveal).phase).toBe("compose");
    });

    it("mode event tidak pernah minta bayar", () => {
      expect(
        run([
          start,
          ...shootAll,
          { type: "CONTINUE", prints: 2 },
          { type: "COMPOSED", strip: { path: "s", piecePath: "s", url: "u" } },
        ]),
      ).toMatchObject({
        phase: "printing",
        prints: 2,
      });
    });
  });
});

describe("ngaca dulu & jeda (#254)", () => {
  it("START dengan mirror → layar ngaca, Mulai → hitung mundur", () => {
    const s = run([{ ...start, mirror: true }]);
    expect(s.phase).toBe("mirror");
    expect(run([{ type: "MIRROR_DONE" }], s).phase).toBe("countdown");
  });
  it("jeda menahan hitung mundur & cek foto sampai Lanjut", () => {
    const counting = run([start, { type: "PAUSE" }]);
    expect(counting.paused).toBe(true);
    expect(run([{ type: "COUNTDOWN_DONE" }], counting).phase).toBe("countdown");
    const resumed = run([{ type: "RESUME" }], counting);
    expect(resumed).toMatchObject({ paused: false, resumes: 1 });
    expect(run([{ type: "COUNTDOWN_DONE" }], resumed).phase).toBe("capture");

    const preview = run([start, ...shoot(1), { type: "PAUSE" }, { type: "PREVIEW_DONE" }]);
    expect(preview.phase).toBe("preview");
    expect(run([{ type: "RESUME" }, { type: "PREVIEW_DONE" }], preview).phase).toBe("countdown");
  });
  it("jeda tidak berlaku di layar lain", () => {
    expect(run([start, ...shootAll, { type: "PAUSE" }]).paused).toBe(false);
  });
});

describe("batalkan sesi & tahan timer (Rama 14 Okt)", () => {
  const review = run([start, ...shootAll]);
  const camError: SessionEvent[] = [
    start,
    { type: "COUNTDOWN_DONE" },
    { type: "CAPTURE_FAILED" },
    { type: "CAPTURE_FAILED" },
  ];
  it("batal dari ngaca, hitung mundur, preview, kamera bermasalah, cek foto → layar awal", () => {
    const states = [
      run([{ ...start, mirror: true }]),
      run([start]),
      run([start, ...shoot(1)]),
      run(camError),
      review,
    ];
    expect(states.map((x) => x.phase)).toEqual([
      "mirror",
      "countdown",
      "preview",
      "camera_error",
      "review",
    ]);
    for (const x of states) expect(sessionReducer(x, { type: "CANCEL" })).toEqual(initialSession);
  });
  it("tidak bisa batal saat kamera memotret, sesudah dirangkai, atau di photobox", () => {
    const capturing = run([start, { type: "COUNTDOWN_DONE" }]);
    const qr = run(
      [
        { type: "CONTINUE", prints: 0 },
        { type: "COMPOSED", strip: { path: "/s/x.jpg", piecePath: "/s/x.jpg", url: "blob:x" } },
      ],
      review,
    );
    const paidReview = { ...review, photobox: true };
    for (const x of [capturing, qr, paidReview]) {
      expect(sessionReducer(x, { type: "CANCEL" })).toBe(x);
    }
  });
  it("ditahan: hitung mundur & preview tidak jalan; dilepas = mulai lagi dari awal", () => {
    const held = run([start, { type: "HOLD" }]);
    expect(held.held).toBe(true);
    expect(run([{ type: "COUNTDOWN_DONE" }], held).phase).toBe("countdown");
    const released = run([{ type: "RELEASE" }], held);
    expect(released).toMatchObject({ held: false, resumes: 1 });
    expect(run([{ type: "COUNTDOWN_DONE" }], released).phase).toBe("capture");
    const preview = run([start, ...shoot(1), { type: "HOLD" }, { type: "PREVIEW_DONE" }]);
    expect(preview.phase).toBe("preview");
    expect(run([{ type: "RELEASE" }, { type: "PREVIEW_DONE" }], preview).phase).toBe("countdown");
    const mirror = run([{ ...start, mirror: true }, { type: "HOLD" }, { type: "MIRROR_DONE" }]);
    expect(mirror.phase).toBe("mirror");
  });
  it("cek foto bisa ditahan (foto diperbesar); jeda tamu di cek foto tetap tidak berlaku", () => {
    expect(run([{ type: "HOLD" }], review).held).toBe(true);
    expect(run([{ type: "PAUSE" }], review).paused).toBe(false);
    expect(run([{ type: "HOLD" }, { type: "RETAKE", index: 0 }], review).held).toBe(false);
    expect(run([{ type: "HOLD" }, { type: "CONTINUE", prints: 1 }], review)).toMatchObject({
      phase: "compose",
      held: false,
    });
  });
  it("tahan diabaikan saat memotret & sesudah dirangkai; kamera pulih tetap tertahan", () => {
    const capturing = run([start, { type: "COUNTDOWN_DONE" }]);
    expect(run([{ type: "HOLD" }], capturing)).toBe(capturing);
    const back = run([{ type: "HOLD" }, { type: "CAMERA_READY" }], run(camError));
    expect(back).toMatchObject({ phase: "countdown", held: true });
    expect(run([{ type: "COUNTDOWN_DONE" }], back).phase).toBe("countdown");
  });
  it("layar cetak/QR: foto diperbesar menahan waktu kembali ke awal, tapi sesi tetap tidak bisa dibatalkan", () => {
    const composed = (prints: number) =>
      run(
        [
          { type: "CONTINUE", prints },
          { type: "COMPOSED", strip: { path: "/s/x.jpg", piecePath: "/s/x.jpg", url: "blob:x" } },
        ],
        review,
      );
    const printing = run([{ type: "HOLD" }], composed(1));
    expect(printing).toMatchObject({ phase: "printing", held: true });
    // Cetak selesai saat foto masih diperbesar: QR tetap tertahan.
    expect(run([{ type: "PRINT_DONE", ok: true }], printing)).toMatchObject({
      phase: "qr",
      held: true,
    });
    const qr = run([{ type: "HOLD" }], composed(0));
    expect(qr).toMatchObject({ phase: "qr", held: true });
    expect(sessionReducer(qr, { type: "CANCEL" })).toBe(qr);
    expect(run([{ type: "RELEASE" }], qr)).toMatchObject({ phase: "qr", held: false, resumes: 1 });
  });
  it("waktu habis (photobox) melepas tahanan", () => {
    const pb = { ...run([start, { type: "HOLD" }]), photobox: true, deadline: 1 };
    expect(run([{ type: "TIME_UP" }], pb)).toMatchObject({ phase: "compose", held: false });
  });
});
