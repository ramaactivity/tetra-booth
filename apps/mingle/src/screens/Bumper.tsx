import { useEffect, useRef, useState } from "react";
import { copy } from "../copy";

/** Lama tampil sebelum memudar; layar pertama sudah dibangun di belakangnya selama ini. */
const SHOW_MS = 2100;
/** Keluar lebih cepat dari masuk: sistem yang menjawab, bukan tamu yang menunggu. */
const FADE_MS = 280;
const EASE = "cubic-bezier(.23,1,.32,1)";

/**
 * Bumper pembuka Mingle versi v4 (Rama 17 Des: "seperti aplikasi bumper singkat tapi versi desain baru"), tiap app
 * dibuka, sudah atau belum masuk akun. Tanda ikon app (bingkai + lensa + M + tiga garis) dirakit, lalu wordmark.
 * Disentuh = langsung lewat. Pengganti video bumper booth desktop (#105) yang masih gaya v2.
 */
export function Bumper({ onDone }: { onDone: () => void }) {
  const [leaving, setLeaving] = useState(false);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const t = setTimeout(() => setLeaving(true), SHOW_MS);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    if (!leaving) return;
    const t = setTimeout(() => done.current(), FADE_MS);
    return () => clearTimeout(t);
  }, [leaving]);
  // Reduced motion: tanpa gerak, cukup muncul pelan (DESIGN v4 aturan tetap).
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const anim = (name: string, delay: number, ms: number) => ({
    animation: `${still ? "fade" : name} ${ms}ms ${EASE} ${delay}ms both`,
  });
  return (
    <button
      type="button"
      data-bumper
      data-testid="bumper"
      aria-label={copy.bumper.skip}
      onClick={() => setLeaving(true)}
      style={{ transition: `opacity ${FADE_MS}ms ${EASE}` }}
      className={`absolute inset-0 z-[100] grid place-items-center bg-canvas ${leaving ? "pointer-events-none opacity-0" : ""}`}
    >
      <span className="grid justify-items-center">
        {/* Tanda ikon app (docs/design/mingle/ikon-mingle-1024.png), dirakit berurutan: bingkai → lensa → M → titik → garis. */}
        <span
          aria-hidden
          style={anim("bump-pop", 0, 620)}
          className="relative grid size-[200px] place-items-center rounded-[57px] border-[15px] border-graphite"
        >
          <span
            style={anim("bump-lens", 160, 620)}
            className="grid size-[123px] content-center justify-items-center gap-[6px] rounded-full border-[13px] border-graphite"
          >
            <b
              style={anim("bump-word", 300, 560)}
              className="text-[64px] leading-[0.74] font-semibold text-graphite"
            >
              M
            </b>
            <span className="flex gap-[3px]">
              {(
                [
                  ["bg-sage-2", 23],
                  ["bg-cream", 11],
                  ["bg-blush", 7],
                ] as const
              ).map(([bg, w], i) => (
                <i
                  key={bg}
                  style={{
                    width: w,
                    transformOrigin: "left",
                    ...anim("bump-bar", 460 + i * 60, 520),
                  }}
                  className={`h-[6px] rounded-full ${bg}`}
                />
              ))}
            </span>
          </span>
          <i
            style={anim("bump-dot", 420, 480)}
            className="absolute top-5 right-5 size-[18px] rounded-full bg-graphite"
          />
        </span>
        <b
          style={anim("bump-sub", 640, 560)}
          className="mt-9 text-[64px] leading-none font-semibold tracking-[-0.04em] text-graphite"
        >
          {copy.brand}
        </b>
        <span
          style={anim("bump-sub", 780, 520)}
          className="mt-3 text-2xl font-medium text-graphite-2"
        >
          {copy.bumper.by}
        </span>
      </span>
    </button>
  );
}
