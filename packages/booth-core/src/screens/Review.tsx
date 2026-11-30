import { ArrowRight, Check, Focus, Maximize2, RotateCcw, X } from "lucide-react";
import { type CSSProperties, useState } from "react";
import { copy } from "../copy";
import type { Photo } from "../session";
import { V4Button } from "../v4";

export function Review({
  photos,
  blurry = [],
  aspects = [],
  retakesUsed,
  retakeMax,
  onRetake,
  onNext,
  onZoom,
}: {
  photos: (Photo | null)[];
  /** Foto yang mungkin buram (#88): lencana + tombol Ulangi disorot, tidak pernah mengunci. */
  blurry?: boolean[];
  /** Rasio lebar/tinggi slot tiap foto: kartu menampilkan potongan yang sama dengan cetakan (#110). */
  aspects?: (number | undefined)[];
  retakesUsed: number[];
  retakeMax: number;
  onRetake: (index: number) => void;
  onNext: () => void;
  /** Foto diperbesar dibuka/ditutup: SessionRunner menahan timer cek foto selama terbuka. */
  onZoom?: (open: boolean) => void;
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
  return (
    <main className="flex h-full w-full flex-col bg-canvas px-24 pt-14 pb-[200px] text-graphite portrait:px-12">
      {/* Baris kosong setinggi tombol Batal (kiri atas, SessionRunner) — kerangka layar kertas v4. */}
      <div className="h-[72px] shrink-0" />
      <h1 className="mt-14 text-[84px] leading-[1.02] font-semibold tracking-[-0.035em]">
        {copy.review.title}
      </h1>
      {retakeMax > 0 && (
        <p className="mt-4 text-[32px] text-graphite-2">{copy.review.rule(retakeMax)}</p>
      )}
      {/* Tiap sel = container ukuran; kartu 3:2 + tombol Ulangi (92 px + jarak 26 px) selalu muat di lebar
          maupun tinggi sel, berapa pun jumlah foto (1 foto dulu meluap ke bawah dan menutupi tombol). */}
      <div
        style={{ "--n": photos.length } as CSSProperties}
        className="grid min-h-0 flex-1 auto-rows-[minmax(0,1fr)] grid-cols-[repeat(var(--n),minmax(0,1fr))] gap-10 pt-12 portrait:grid-cols-2"
      >
        {photos.map((p, i) => {
          const used = retakesUsed[i] ?? 0;
          const a = aspects[i] ?? 1.5;
          return (
            // biome-ignore lint/suspicious/noArrayIndexKey: urutan slot tetap
            <div key={i} className="flex min-h-0 items-center justify-center [container-type:size]">
              <div
                style={{ width: `min(100cqw, calc((100cqh - 118px) * ${a}))` }}
                className="flex flex-col gap-[26px]"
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
                    // Foto buram: tombol Ulangi disorot cream (bukan tombol utama kedua di layar).
                    className={blurry[i] ? "bg-cream! shadow-none!" : ""}
                    onClick={() => onRetake(i)}
                  >
                    <RotateCcw size={28} strokeWidth={2} />
                    {copy.review.retake}
                  </V4Button>
                ) : (
                  used > 0 && (
                    <p className="flex h-24 items-center justify-center gap-2 text-[24px] text-graphite-2">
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
      <div className="absolute right-10 bottom-[72px]">
        <V4Button onClick={onNext}>
          {copy.review.next}
          <ArrowRight size={36} strokeWidth={2} />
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
