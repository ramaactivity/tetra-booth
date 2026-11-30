import type { EventDesign } from "@tetra/shared";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { copy } from "../copy";
import { rupiahShort } from "../format";
import { V4Button } from "../v4";

/** Tamu pergi tanpa memilih → kembali ke attract. */
export const LAYOUT_IDLE_MS = 60_000;
const t = copy.photobox;

/** Stepper photobox (A2), v4: label + segmen tipis. */
export function PhotoboxSteps({ current }: { current: number }) {
  return (
    <ol className="flex items-center gap-6 text-[24px] font-medium">
      {t.steps.map((label, i) => (
        <li
          key={label}
          className={`flex items-center gap-3 ${i === current ? "text-graphite" : "text-graphite-2"}`}
        >
          <span
            className={`grid size-10 place-items-center rounded-full text-[20px] ${i < current ? "bg-sage-deep text-white" : i === current ? "bg-graphite text-white" : "bg-press"}`}
          >
            {i < current ? <Check size={20} strokeWidth={2.5} /> : i + 1}
          </span>
          {label}
        </li>
      ))}
    </ol>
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
  design = false,
}: {
  layouts: (EventDesign & { price?: number })[];
  onChoose: (id: string) => void;
  onBack: () => void;
  /** Object URL pratinjau asli per id layout/desain (#99/#108); belum ada = miniatur slot. */
  preview?: Record<string, string>;
  /** Mode event: judul "Pilih desain", tanpa stepper & harga, tombol "Mulai Foto". */
  design?: boolean;
}) {
  const [picked, setPicked] = useState(layouts.length === 1 ? (layouts[0]?.id ?? null) : null);
  const back = useRef(onBack);
  back.current = onBack;
  // biome-ignore lint/correctness/useExhaustiveDependencies: tiap pilihan tamu me-reset timer diam
  useEffect(() => {
    const id = setTimeout(() => back.current(), LAYOUT_IDLE_MS);
    return () => clearTimeout(id);
  }, [picked]);
  const chosen = layouts.find((l) => l.id === picked);
  const many = layouts.length > 2;
  // Mode event (mockup v4 02): sentuh kartu = langsung mulai. Photobox tetap pilih dulu lalu bayar.
  const tap = (id: string) => (design ? onChoose(id) : setPicked(id));
  return (
    <main
      className={`relative flex h-full w-full flex-col bg-canvas pt-14 text-graphite ${design ? "pb-10" : "pb-[200px]"}`}
    >
      <div className="flex h-[72px] shrink-0 items-center justify-between px-[88px] portrait:px-12">
        <V4Button kind="secondary" small onClick={onBack}>
          <ArrowLeft size={26} strokeWidth={2} />
          {t.back}
        </V4Button>
        {!design && <PhotoboxSteps current={0} />}
      </div>
      <div className="mt-12 px-[88px] portrait:px-12">
        <h1 className="text-[84px] leading-[1.02] font-semibold tracking-[-0.035em]">
          {design ? copy.design.chooseTitle : t.chooseTitle}
        </h1>
        <p className="mt-4 text-[32px] text-graphite-2">
          {design ? copy.design.tapHint : picked ? t.pickedHint : t.pickHint}
        </p>
      </div>
      <div
        className={`mt-10 flex min-h-0 flex-1 gap-10 px-10 ${many ? "snap-x overflow-x-auto" : ""} portrait:flex-col portrait:overflow-y-auto`}
      >
        {layouts.map((l, i) => {
          const on = picked === l.id && !design;
          const double = l.layout.paper === "2x6x2" || l.layout.paper === "3x4x2";
          const src = preview?.[l.id];
          return (
            <button
              key={l.id}
              type="button"
              data-testid="layout-card"
              aria-pressed={on}
              onClick={() => tap(l.id)}
              className={`relative flex min-h-0 shrink-0 snap-center flex-col rounded-[40px] p-4 text-left transition-transform duration-150 active:scale-[0.985] ${many ? "w-[840px]" : "flex-1"} ${on ? "bg-sage shadow-[inset_0_0_0_3px_var(--sage-deep)]" : "bg-surface shadow-soft"}`}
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
                {l.price !== undefined ? (
                  <span className="inline-flex h-16 shrink-0 items-center rounded-full bg-cream px-7 text-[32px] font-semibold">
                    {rupiahShort(l.price)}
                  </span>
                ) : (
                  <span className="grid size-[84px] shrink-0 place-items-center rounded-full bg-graphite text-[#f6f7f3]">
                    <ArrowRight size={36} strokeWidth={2} />
                  </span>
                )}
              </div>
              {on && (
                <span className="absolute top-8 right-8 grid size-14 place-items-center rounded-full bg-sage-deep text-white">
                  <Check size={30} strokeWidth={2.5} />
                </span>
              )}
            </button>
          );
        })}
      </div>
      {!design && (
        <div className="absolute right-10 bottom-[72px]">
          <V4Button disabled={!chosen} onClick={() => chosen && onChoose(chosen.id)}>
            <span className="max-w-[640px] truncate">
              {t.toPayment}
              {chosen && layouts.length > 1 && (
                <span className="font-normal"> · {chosen.name}</span>
              )}
            </span>
            <ArrowRight size={36} strokeWidth={2} className="shrink-0" />
          </V4Button>
        </div>
      )}
    </main>
  );
}
