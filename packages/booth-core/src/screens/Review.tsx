import { PHOTO_FILTERS } from "@tetra/shared";
import { ArrowRight, Check, Focus, Maximize2, RotateCcw, X } from "lucide-react";
import { type CSSProperties, useEffect, useState } from "react";
import { copy } from "../copy";
import type { Photo } from "../session";
import { Knob, V4Button } from "../v4";

export function Review({
  photos,
  blurry = [],
  aspects = [],
  retakesUsed,
  retakeMax,
  onRetake,
  stripUrl = null,
  filters = [],
  filter = "normal",
  onFilter,
  onNext,
  onZoom,
  seconds = 0,
}: {
  photos: (Photo | null)[];
  /** Foto yang mungkin buram (#88): lencana + tombol Ulangi disorot, tidak pernah mengunci. */
  blurry?: boolean[];
  /** Rasio lebar/tinggi slot tiap foto: kartu menampilkan potongan yang sama dengan cetakan (#110). */
  aspects?: (number | undefined)[];
  retakesUsed: number[];
  retakeMax: number;
  onRetake: (index: number) => void;
  /** Strip tersusun (pratinjau) di panel kiri (mockup v4 07); null = sedang dirender. */
  stripUrl?: string | null;
  /** Warna yang ditawarkan event (#116), digabung ke cek foto (v4, layar filter terpisah dihapus). */
  filters?: readonly string[];
  filter?: string;
  onFilter?: (id: string) => void;
  onNext: () => void;
  /** Foto diperbesar dibuka/ditutup: SessionRunner menahan timer cek foto selama terbuka. */
  onZoom?: (open: boolean) => void;
  /** Lama cek foto sebelum lanjut sendiri (timer di SessionRunner); 0 = tanpa lencana. */
  seconds?: number;
}) {
  // Ketuk foto → tampil besar (Rama 14 Okt: 3 foto kecil susah dilihat klien), potongan sama dengan cetakan.
  const [zoom, setZoom] = useState<number | null>(null);
  const open = (i: number) => {
    setZoom(i);
    onZoom?.(true);
  };
  const close = () => {
    setZoom(null);
    onZoom?.(false);
  };
  const big = zoom === null ? null : photos[zoom];
  // Lencana di Lanjut (v4): ikut timer SessionRunner, yang berhenti saat foto diperbesar dan mulai ulang sesudahnya.
  const [left, setLeft] = useState(seconds);
  useEffect(() => {
    setLeft(seconds);
    if (zoom !== null || seconds <= 0) return;
    const t = setInterval(() => setLeft((x) => Math.max(0, x - 1)), 1000);
    return () => clearInterval(t);
  }, [zoom, seconds]);
  return (
    <main className="relative h-full w-full bg-canvas text-graphite">
      {/* Panel kiri: strip tersusun, ikut berubah saat ulang foto / ganti warna. */}
      <section className="absolute top-10 bottom-10 left-10 flex w-[600px] items-center justify-center rounded-[40px] bg-sage p-12 portrait:hidden">
        {stripUrl && (
          <img
            src={stripUrl}
            alt=""
            className="max-h-full max-w-full rounded-md bg-print shadow-float"
          />
        )}
      </section>
      <section className="absolute top-14 right-10 bottom-[216px] left-[720px] flex flex-col portrait:left-12">
        {/* Baris setinggi tombol Batal (kiri atas kolom isi, SessionRunner). */}
        <div className="h-[72px] shrink-0" />
        <h1 className="mt-10 text-[84px] leading-[1.02] font-semibold tracking-[-0.035em]">
          {copy.review.title}
        </h1>
        {retakeMax > 0 && (
          <p className="mt-3 text-[32px] text-graphite-2">{copy.review.rule(retakeMax)}</p>
        )}
        <div
          style={{ "--n": Math.min(photos.length, 3) } as CSSProperties}
          className="grid min-h-0 flex-1 auto-rows-[minmax(0,1fr)] grid-cols-[repeat(var(--n),minmax(0,1fr))] gap-8 pt-10"
        >
          {photos.map((p, i) => {
            const used = retakesUsed[i] ?? 0;
            const a = aspects[i] ?? 1.5;
            return (
              <div
                // biome-ignore lint/suspicious/noArrayIndexKey: urutan slot tetap
                key={i}
                className="flex min-h-0 items-start [container-type:size]"
              >
                <div
                  style={{ width: `min(100cqw, calc((100cqh - 112px) * ${a}))` }}
                  className="flex flex-col gap-4"
                >
                  <button
                    type="button"
                    aria-label={copy.review.zoom(i + 1)}
                    disabled={!p}
                    onClick={() => open(i)}
                    style={{ aspectRatio: a }}
                    className="relative block w-full cursor-zoom-in overflow-hidden rounded-3xl bg-press p-0 text-left shadow-soft"
                  >
                    {p && <img src={p.url} alt="" className="h-full w-full object-cover" />}
                    <span className="absolute top-4 left-4 grid size-12 place-items-center rounded-full bg-surface text-[24px] font-medium shadow-soft">
                      {i + 1}
                    </span>
                    {blurry[i] && (
                      <span
                        data-testid="blurry-badge"
                        className="absolute top-4 right-4 flex h-12 items-center gap-2 rounded-full bg-blush-soft px-5 text-[24px] font-medium text-blush-deep"
                      >
                        <Focus size={20} strokeWidth={2.5} />
                        {copy.review.blurry}
                      </span>
                    )}
                    {p && (
                      <span className="absolute right-4 bottom-4 grid size-12 place-items-center rounded-full bg-surface shadow-soft">
                        <Maximize2 size={22} strokeWidth={2} />
                      </span>
                    )}
                  </button>
                  {used < retakeMax ? (
                    <V4Button
                      kind="secondary"
                      small
                      // Foto buram: tombol Ulangi disorot cream (bukan tombol utama kedua di layar).
                      className={`self-start ${blurry[i] ? "bg-cream! shadow-none!" : ""}`}
                      onClick={() => onRetake(i)}
                    >
                      <RotateCcw size={26} strokeWidth={2} />
                      {copy.review.retake}
                    </V4Button>
                  ) : (
                    used > 0 && (
                      <p className="flex h-[72px] items-center gap-2 text-[24px] text-graphite-2">
                        <Check size={26} strokeWidth={2} className="text-sage-deep" />
                        {copy.review.retaken(used, retakeMax)}
                      </p>
                    )
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
      {/* Pilih warna sebaris dengan tombol utama (mockup 07). */}
      {filters.length > 0 && (
        <div className="absolute bottom-[72px] left-[720px] flex h-[120px] items-center gap-4 portrait:left-12">
          {[...new Set(["normal", ...filters])].map((id) => {
            const f = PHOTO_FILTERS.find((x) => x.id === id);
            if (!f) return null;
            const on = filter === id;
            return (
              <button
                key={id}
                type="button"
                data-testid="filter-card"
                aria-pressed={on}
                onClick={() => onFilter?.(id)}
                className={`flex h-[72px] items-center gap-3 rounded-full py-2 pr-7 pl-2 text-[24px] font-medium transition-transform duration-150 active:scale-[0.97] ${on ? "bg-sage shadow-[inset_0_0_0_2px_var(--sage-deep)]" : "bg-surface shadow-[inset_0_0_0_2px_var(--hairline)]"}`}
              >
                {photos[0] && (
                  <img
                    src={photos[0].url}
                    alt=""
                    style={{ filter: f.css }}
                    className="size-14 rounded-full object-cover"
                  />
                )}
                {f.label}
                {on && <Check size={24} strokeWidth={2.25} className="text-sage-deep" />}
              </button>
            );
          })}
        </div>
      )}
      <div className="absolute right-10 bottom-[72px]">
        <V4Button
          onClick={onNext}
          knob={seconds > 0 ? <Knob left={left} total={seconds} /> : undefined}
        >
          {copy.review.next}
          {seconds <= 0 && <ArrowRight size={36} strokeWidth={2} />}
        </V4Button>
      </div>
      {big && zoom !== null && (
        // `fixed` di dalam Stage yang diskalakan = selebar kanvas Stage, bukan jendela: ukur pakai cqw/cqh (vw/vh
        // ikut ukuran jendela asli lalu diskalakan lagi → terlalu kecil di 1366×768).
        <div className="fixed inset-0 z-40 flex items-center justify-center p-12 [container-type:size]">
          <button
            type="button"
            aria-label={copy.review.back}
            className="absolute inset-0 bg-graphite/85"
            onClick={close}
          />
          <div
            style={{
              aspectRatio: aspects[zoom] ?? 1.5,
              width: `min(100cqw, calc(88cqh * ${aspects[zoom] ?? 1.5}))`,
            }}
            className="pointer-events-none relative overflow-hidden rounded-3xl shadow-float"
          >
            <img src={big.url} alt="" className="h-full w-full object-cover" />
          </div>
          <V4Button kind="live" className="absolute top-10 right-10" onClick={close}>
            <X size={30} strokeWidth={2} />
            {copy.review.close}
          </V4Button>
        </div>
      )}
    </main>
  );
}
