import type { EventDesign } from "@tetra/shared";
import { ArrowLeft, ArrowRight, Maximize2 } from "lucide-react";
import { type CSSProperties, useEffect, useRef, useState } from "react";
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
 * Lebar kartu/panel yang mengikuti bentuk desain (Rama 16 Des: 2R ramping, 4R tegak beda dengan mendatar). Induknya
 * ber-`container-type: size`: (tinggi baris − bagian tetap vertikal) × rasio kanvas + bagian tetap horizontal,
 * dibatasi `min` (teks & tombol kartu tetap muat) dan lebar baris dikurangi `reserveX`.
 */
export function fitWidth(
  layout: { canvas: { width: number; height: number } },
  fixedY: number,
  fixedX: number,
  min: number,
  reserveX = 0,
): string {
  const r = (layout.canvas.width / layout.canvas.height).toFixed(4);
  return `clamp(${min}px, calc((100cqh - ${fixedY}px) * ${r} + ${fixedX}px), calc(100cqw - ${reserveX}px))`;
}

/**
 * Kotak pratinjau sebentuk desain (tinggi mengikuti lebar kartu), paling tinggi sebaris dikurangi `fixedY` — supaya
 * desain mendatar di layar tegak tidak jadi kartu setinggi layar yang kosong di atas-bawah.
 */
export function fitBox(
  layout: { canvas: { width: number; height: number } },
  fixedY: number,
): CSSProperties {
  return {
    aspectRatio: `${layout.canvas.width} / ${layout.canvas.height}`,
    maxHeight: `calc(100cqh - ${fixedY}px)`,
  };
}

/** Bagian tetap kartu desain: padding kartu 2×16 + padding pratinjau 2×32 + nama/keterangan 106 + tombol 84. */
const CARD_Y = 32 + 64 + 106 + 84;
const CARD_X = 32 + 64;
const PILL =
  "inline-flex h-16 items-center justify-center gap-2.5 rounded-full text-[24px] font-medium whitespace-nowrap transition-transform duration-150 ease-[var(--ease-soft)] select-none active:scale-[0.97]";

/**
 * Pilih layout photobox (desain v2 A2), atau pilih desain di mode event (DECISIONS #99): tanpa harga & stepper,
 * kartu memakai pratinjau desain asli (`preview`) bila ada.
 * Tata letak: kartu dengan pratinjau besar seperti kertas cetak (satu desain = satu potong, juga 2R/polaroid);
 * sentuh kartu atau "Pilih" = langsung mulai, "Lihat" = pratinjau layar penuh dengan tombol "Pilih desain ini".
 * Lebih dari 2 pilihan = baris geser horizontal.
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
  // Desain yang dibuka layar penuh (Rama 16 Des): tamu melihat detailnya dulu, lalu pilih dari sana.
  const [zoom, setZoom] = useState<string | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: buka/tutup pratinjau = tamu masih memilih, hitung ulang
  useEffect(() => {
    const id = setTimeout(() => back.current(), LAYOUT_IDLE_MS);
    return () => clearTimeout(id);
  }, [zoom]);
  const z = layouts.find((l) => l.id === zoom);
  const zsrc = z && preview?.[z.id];
  // Mockup v4 02: sentuh kartu = langsung mulai; "Lihat" = pratinjau layar penuh.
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
        style={{ containerType: "size" }}
        className="mt-10 flex min-h-0 flex-1 snap-x scroll-px-[88px] items-center gap-10 overflow-x-auto px-[88px] portrait:scroll-px-12 portrait:px-12"
      >
        {layouts.map((l, i) => {
          const src = preview?.[l.id];
          return (
            <div
              key={l.id}
              style={{ width: fitWidth(l.layout, CARD_Y, CARD_X, 360) }}
              className="flex shrink-0 snap-start flex-col rounded-[40px] bg-surface p-4 shadow-soft"
            >
              <button
                type="button"
                data-testid="layout-card"
                onClick={() => onChoose(l.id)}
                className="flex flex-col text-left transition-transform duration-150 active:scale-[0.985]"
              >
                <div
                  style={fitBox(l.layout, CARD_Y - 64)}
                  className={`flex w-full items-center justify-center rounded-[32px] p-8 ${i % 2 ? "bg-blush-soft" : "bg-sage"}`}
                >
                  {src ? (
                    <img
                      src={src}
                      alt=""
                      className="max-h-full max-w-full min-w-0 rounded-md bg-print object-contain shadow-float"
                    />
                  ) : (
                    <Mini layout={l.layout} />
                  )}
                </div>
                <div className="w-full px-4 pt-6">
                  <div className="truncate text-[40px] leading-[46px] font-semibold tracking-[-0.015em]">
                    {l.name}
                  </div>
                  <div className="mt-1 truncate text-[24px] leading-8 text-graphite-2">
                    {copy.design.gets(l.layout.slots.length, l.layout.paper)}
                  </div>
                </div>
              </button>
              <div className="mt-5 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  data-testid="layout-zoom"
                  onClick={() => setZoom(l.id)}
                  className={`${PILL} bg-surface text-graphite shadow-[inset_0_0_0_2px_var(--hairline)]`}
                >
                  <Maximize2 size={24} strokeWidth={2} />
                  {copy.design.view}
                </button>
                <button
                  type="button"
                  onClick={() => onChoose(l.id)}
                  className={`${PILL} bg-graphite text-[#f6f7f3]`}
                >
                  {copy.design.pick}
                  <ArrowRight size={26} strokeWidth={2} />
                </button>
              </div>
            </div>
          );
        })}
      </div>
      {z && (
        <section
          data-testid="layout-zoom-view"
          className="absolute inset-0 z-20 flex flex-col bg-canvas pt-14 pb-12"
        >
          <div className="flex h-[72px] shrink-0 items-center px-[88px] portrait:px-12">
            <V4Button kind="secondary" small onClick={() => setZoom(null)}>
              <ArrowLeft size={26} strokeWidth={2} />
              {copy.design.others}
            </V4Button>
          </div>
          <div
            style={
              {
                containerType: "size",
                // Mendatar: teks & tombol di kanan (560 + jarak 64); tegak: di bawah (±310 px).
                "--wl": fitWidth(z.layout, 96, 96, 360, 624),
                "--wp": fitWidth(z.layout, 96 + 310, 96, 360),
              } as CSSProperties
            }
            className="mt-10 flex min-h-0 flex-1 items-center gap-16 px-[88px] portrait:flex-col portrait:gap-10 portrait:px-12"
          >
            <div
              style={{ aspectRatio: `${z.layout.canvas.width} / ${z.layout.canvas.height}` }}
              className="flex max-h-full w-(--wl) shrink-0 items-center justify-center rounded-[40px] bg-sage p-12 portrait:max-h-[calc(100cqh-310px)] portrait:w-(--wp)"
            >
              {zsrc ? (
                <img
                  src={zsrc}
                  alt={z.name}
                  className="max-h-full max-w-full min-w-0 rounded-md bg-print object-contain shadow-float"
                />
              ) : (
                <Mini layout={z.layout} />
              )}
            </div>
            <div className="flex w-[560px] shrink-0 flex-col justify-end portrait:w-full portrait:items-center portrait:text-center">
              <h2 className="text-[64px] leading-[1.05] font-semibold tracking-[-0.03em]">
                {z.name}
              </h2>
              <p className="mt-3 text-[28px] text-graphite-2">
                {copy.design.gets(z.layout.slots.length, z.layout.paper)}
              </p>
              <V4Button
                data-testid="layout-zoom-pick"
                onClick={() => onChoose(z.id)}
                className="mt-12 self-start portrait:self-center"
              >
                {copy.design.pickThis}
                <ArrowRight size={40} strokeWidth={2} />
              </V4Button>
            </div>
          </div>
        </section>
      )}
    </main>
  );
}
