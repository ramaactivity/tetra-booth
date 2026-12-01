import type { EventDesign } from "@tetra/shared";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useEffect, useRef } from "react";
import { copy } from "../copy";
import { V4Button } from "../v4";

/** Tamu pergi tanpa memilih → kembali ke attract. */
export const LAYOUT_IDLE_MS = 60_000;
const t = copy.photobox;

/** Garis progres photobox (stepper B, Rama 1 Des): "Langkah n dari 4" + garis tipis; selesai sage, sekarang sage-deep. */
export function PhotoboxSteps({ current }: { current: number }) {
  return (
    <div className="flex items-center gap-5" data-testid="photobox-steps">
      <span className="text-[24px] text-graphite-2">{t.stepOf(current + 1, t.steps)}</span>
      <span aria-hidden className="flex gap-2">
        {Array.from({ length: t.steps }, (_, i) => (
          <i
            // biome-ignore lint/suspicious/noArrayIndexKey: urutan langkah tetap
            key={i}
            className={`h-2 w-14 rounded-full ${i < current ? "bg-sage-2" : i === current ? "bg-sage-deep" : "bg-hairline"}`}
          />
        ))}
      </span>
    </div>
  );
}

/** Kotak maksimum pratinjau: sebesar mungkin supaya tamu bisa melihat desainnya (Rama 2026-09-30). */
const PREVIEW_W = 440;
const PREVIEW_H = 440;

/** Miniatur layout: kertas dengan slot bergaris sesuai spesifikasi layout (belum ada pratinjau asli). */
function Mini({ layout }: { layout: EventDesign["layout"] }) {
  const { width, height } = layout.canvas;
  const scale = Math.min(PREVIEW_W / width, PREVIEW_H / height);
  return (
    <div
      style={{ width: width * scale, height: height * scale }}
      className="relative rounded-md bg-print shadow-float"
    >
      {layout.slots.map((s) => (
        <div
          key={s.id}
          className="absolute rounded-lg bg-press"
          style={{ left: s.x * scale, top: s.y * scale, width: s.w * scale, height: s.h * scale }}
        />
      ))}
    </div>
  );
}

/**
 * Pilih layout photobox (desain v2 A2), atau pilih desain di mode event (DECISIONS #99): tanpa harga & stepper,
 * kartu memakai pratinjau desain asli (`preview`) bila ada.
 * Tata letak: kartu di tengah dengan pratinjau besar seperti kertas cetak; kartu terpilih terangkat & bertanda,
 * yang lain meredup; tombol menyebut desain terpilih. Lebih dari 3 pilihan = baris geser horizontal.
 */
export function LayoutSelect({
  layouts,
  onChoose,
  onBack,
  preview,
}: {
  layouts: EventDesign[];
  onChoose: (id: string) => void;
  onBack: () => void;
  /** Object URL pratinjau asli per id desain (#99/#108); belum ada = miniatur slot. */
  preview?: Record<string, string>;
}) {
  const back = useRef(onBack);
  back.current = onBack;
  useEffect(() => {
    const id = setTimeout(() => back.current(), LAYOUT_IDLE_MS);
    return () => clearTimeout(id);
  }, []);
  const many = layouts.length > 2;
  // Mockup v4 02: sentuh kartu = langsung mulai.
  return (
    <main className="relative flex h-full w-full flex-col bg-canvas pt-14 pb-10 text-graphite">
      <div className="flex h-[72px] shrink-0 items-center justify-between px-[88px] portrait:px-12">
        <V4Button kind="secondary" small onClick={onBack}>
          <ArrowLeft size={26} strokeWidth={2} />
          {t.back}
        </V4Button>
      </div>
      <div className="mt-12 px-[88px] portrait:px-12">
        <h1 className="text-[84px] leading-[1.02] font-semibold tracking-[-0.035em]">
          {copy.design.chooseTitle}
        </h1>
        <p className="mt-4 text-[32px] text-graphite-2">{copy.design.tapHint}</p>
      </div>
      <div
        className={`mt-10 flex min-h-0 flex-1 gap-10 px-10 ${many ? "snap-x overflow-x-auto" : ""} portrait:flex-col portrait:overflow-y-auto`}
      >
        {layouts.map((l, i) => {
          const double = l.layout.paper === "2x6x2" || l.layout.paper === "3x4x2";
          const src = preview?.[l.id];
          return (
            <button
              key={l.id}
              type="button"
              data-testid="layout-card"
              onClick={() => onChoose(l.id)}
              className={`relative flex min-h-0 shrink-0 snap-center flex-col rounded-[40px] p-4 text-left transition-transform duration-150 active:scale-[0.985] ${many ? "w-[840px]" : "flex-1"} bg-surface shadow-soft`}
            >
              <div
                className={`flex min-h-0 flex-1 items-center justify-center gap-6 rounded-[32px] p-12 ${i % 2 ? "bg-blush-soft" : "bg-sage"}`}
              >
                {src ? (
                  (double ? [0, 1] : [0]).map((k) => (
                    <img
                      key={k}
                      src={src}
                      alt=""
                      className="max-h-full max-w-full min-w-0 rounded-md bg-print object-contain shadow-float"
                    />
                  ))
                ) : (
                  <Mini layout={l.layout} />
                )}
              </div>
              <div className="flex items-center justify-between gap-6 px-6 pt-7 pb-3">
                <div className="min-w-0">
                  <div className="truncate text-[40px] leading-[1.15] font-semibold tracking-[-0.015em]">
                    {l.name}
                  </div>
                  <div className="mt-1 text-[24px] text-graphite-2">
                    {copy.design.gets(l.layout.slots.length, l.layout.paper)}
                  </div>
                </div>
                <span className="grid size-[84px] shrink-0 place-items-center rounded-full bg-graphite text-[#f6f7f3]">
                  <ArrowRight size={36} strokeWidth={2} />
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </main>
  );
}
