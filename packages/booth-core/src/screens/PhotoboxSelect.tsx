import type { LayoutSpec, PhotoboxLayout } from "@tetra/shared";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { liveStage } from "../compose";
import { copy } from "../copy";
import { errText } from "../errors";
import type { BoothEvent } from "../event";
import { rupiah, rupiahShort } from "../format";
import { usePlatform } from "../PlatformContext";
import { V4Button } from "../v4";
import { LAYOUT_IDLE_MS, PhotoboxSteps } from "./LayoutSelect";

const t = copy.photobox;
/** Dialog konfirmasi ditinggal diam = tertutup (tidak pernah lanjut bayar sendiri). */
const CONFIRM_IDLE_MS = 30_000;

/** Kolom grid menurut bentuk potongan: strip sempit 7, tegak 6, landscape 4. */
const colsFor = (l: LayoutSpec) => {
  const a = l.canvas.width / l.canvas.height;
  return a < 0.5 ? 7 : a <= 1 ? 6 : 4;
};

/** Miniatur slot selama pratinjau asli belum selesai dirender. */
function Mini({ layout, className = "" }: { layout: LayoutSpec; className?: string }) {
  const { width, height } = layout.canvas;
  return (
    <div
      style={{ aspectRatio: `${width} / ${height}` }}
      className={`relative rounded-md bg-print shadow-float ${className}`}
    >
      {layout.slots.map((s) => (
        <div
          key={s.id}
          className="absolute rounded-[4%] bg-press"
          style={{
            left: `${(s.x / width) * 100}%`,
            top: `${(s.y / height) * 100}%`,
            width: `${(s.w / width) * 100}%`,
            height: `${(s.h / height) * 100}%`,
          }}
        />
      ))}
    </div>
  );
}

/** Cetakan frame (pratinjau asli atau miniatur slot); juga panggung layar bayar & berhasil. */
export function Print({
  d,
  src,
  className,
}: {
  d: { layout: LayoutSpec };
  src: string | undefined;
  className: string;
}) {
  return src ? (
    <img
      src={src}
      alt=""
      className={`rounded-md bg-print object-contain shadow-float ${className}`}
    />
  ) : (
    <Mini layout={d.layout} className={className} />
  );
}

/**
 * ponytail: panggung Cermin dirender ulang maks. ±6×/detik (template engine penuh per frame); naikkan kalau laptop
 * Windows kuat, turunkan kalau live view countdown sesudahnya tersendat.
 */
const LIVE_STAGE_FPS = 6;

/**
 * Panggung "Cermin" (#352): slot foto frame terpilih diisi live view kamera (di-mirror seperti cermin), dirender lewat
 * template engine. Kamera tanpa live view / gagal = pratinjau desain biasa.
 */
export function LiveStage({
  event,
  d,
  src,
  className,
}: {
  event: BoothEvent;
  d: { layout: LayoutSpec };
  src: string | undefined;
  className: string;
}) {
  const { camera, mirrorLiveView = true } = usePlatform();
  const ref = useRef<HTMLCanvasElement>(null);
  const [live, setLive] = useState(false);
  useEffect(() => {
    const draw = liveStage(event, d.layout, 0.6);
    const shot = new OffscreenCanvas(1, 1);
    let last = 0;
    camera
      .startLiveView(({ source, width, height }) => {
        const now = performance.now();
        const canvas = ref.current;
        const g = canvas?.getContext("2d");
        const sg = shot.getContext("2d");
        if (!canvas || !g || !sg || now - last < 1000 / LIVE_STAGE_FPS) return;
        last = now;
        // Frame DSLR ditutup tepat setelah callback: salin sinkron ke kanvas foto (mirror = cermin, desain tetap terbaca).
        if (shot.width !== width || shot.height !== height) {
          shot.width = width;
          shot.height = height;
        }
        sg.setTransform(mirrorLiveView ? -1 : 1, 0, 0, 1, mirrorLiveView ? width : 0, 0);
        sg.drawImage(source, 0, 0, width, height);
        const piece = draw(shot);
        if (canvas.width !== piece.width || canvas.height !== piece.height) {
          canvas.width = piece.width;
          canvas.height = piece.height;
        }
        g.drawImage(piece, 0, 0);
        setLive(true);
      })
      .catch((e: unknown) => console.warn(`[photobox] live view panggung: ${errText(e)}`));
    return () => {
      setLive(false);
      void camera.stopLiveView();
    };
  }, [camera, mirrorLiveView, event, d.layout]);
  return (
    <>
      <canvas
        ref={ref}
        data-testid="live-stage"
        className={`rounded-md bg-print shadow-float ${className} ${live ? "" : "hidden"}`}
      />
      {!live && <Print d={d} src={src} className={className} />}
    </>
  );
}

/**
 * Photobox: pilih ukuran → frame → konfirmasi (mockup v4 "Cermin", docs/design/booth-v4/photobox/pilih-desain-5,
 * DECISIONS #352). Panggung kiri = frame terpilih besar; kanan = tab ukuran + petak frame (tanpa nama, hingga 30 per
 * ukuran, digulir). "Pilih frame ini" membuka konfirmasi; baru "Ya, lanjut bayar" memulai pembayaran.
 */
export function PhotoboxSelect({
  event,
  layouts,
  preview,
  onChoose,
  onBack,
}: {
  event: BoothEvent;
  layouts: PhotoboxLayout[];
  /** Object URL pratinjau asli per id (#99/#108); belum ada = miniatur slot. */
  preview: Record<string, string>;
  onChoose: (id: string) => void;
  onBack: () => void;
}) {
  const papers = useMemo(() => [...new Set(layouts.map((l) => l.layout.paper))], [layouts]);
  const [paper, setPaper] = useState(papers[0]);
  const list = layouts.filter((l) => l.layout.paper === paper);
  const [picked, setPicked] = useState<Record<string, string>>({});
  const chosen = list.find((l) => l.id === picked[paper ?? ""]) ?? list[0];
  const [confirm, setConfirm] = useState(false);

  const back = useRef(onBack);
  back.current = onBack;
  // biome-ignore lint/correctness/useExhaustiveDependencies: tiap ketukan tamu (ukuran, frame, dialog) me-reset timer diam
  useEffect(() => {
    if (confirm) {
      const id = setTimeout(() => setConfirm(false), CONFIRM_IDLE_MS);
      return () => clearTimeout(id);
    }
    const id = setTimeout(() => back.current(), LAYOUT_IDLE_MS);
    return () => clearTimeout(id);
  }, [paper, picked, confirm]);

  if (!chosen) return null;
  const prices = list.map((l) => l.price);
  const same = prices.every((p) => p === prices[0]);
  const gets = copy.design.gets(chosen.layout.slots.length, chosen.layout.paper);
  const size = t.size[chosen.layout.paper];
  return (
    <main className="relative h-full w-full bg-canvas text-graphite">
      {/* Panggung: frame terpilih sebesar mungkin (headroom tipis, masukan Rama 1 Des). */}
      <section className="absolute top-10 bottom-10 left-10 grid w-[660px] place-items-center rounded-[40px] bg-sage p-8">
        <LiveStage
          event={event}
          d={chosen}
          src={preview[chosen.id]}
          className="max-h-full max-w-full min-h-0"
        />
      </section>

      <section className="absolute top-14 right-10 bottom-10 left-[740px] flex flex-col">
        <div className="flex h-[72px] shrink-0 items-center justify-between">
          <V4Button kind="secondary" small onClick={onBack}>
            <ArrowLeft size={26} strokeWidth={2} />
            {t.back}
          </V4Button>
          <PhotoboxSteps current={0} />
        </div>
        <div className="mt-10 flex items-end justify-between gap-8">
          <div className="min-w-0">
            <h1 className="text-[56px] leading-[1.08] font-semibold tracking-[-0.025em]">
              {t.chooseTitle}
            </h1>
            <p className="mt-2 text-[32px] text-graphite-2">
              {t.frames(list.length)} ·{" "}
              {same ? rupiahShort(prices[0] ?? 0) : t.from(rupiahShort(Math.min(...prices)))}
            </p>
          </div>
          {papers.length > 1 && (
            <div className="flex shrink-0 gap-1 rounded-full bg-press p-2">
              {papers.map((p) => (
                <button
                  key={p}
                  type="button"
                  aria-pressed={p === paper}
                  onClick={() => setPaper(p)}
                  className={`h-[72px] rounded-full px-9 text-[32px] font-medium transition-transform duration-150 active:scale-[0.97] ${p === paper ? "bg-surface text-graphite shadow-soft" : "text-graphite-2"}`}
                >
                  {t.size[p]}
                </button>
              ))}
            </div>
          )}
        </div>
        <div
          style={{ gridTemplateColumns: `repeat(${colsFor(chosen.layout)}, minmax(0, 1fr))` }}
          className="mt-8 grid min-h-0 flex-1 content-start gap-4 overflow-y-auto pr-4"
        >
          {list.map((l) => {
            const on = l.id === chosen.id;
            return (
              <button
                key={l.id}
                type="button"
                data-testid="layout-card"
                aria-label={l.name}
                aria-pressed={on}
                onClick={() => setPicked((m) => ({ ...m, [l.layout.paper]: l.id }))}
                className={`grid place-items-center rounded-[24px] px-3 py-4 transition-transform duration-150 active:scale-[0.97] ${on ? "bg-sage shadow-[inset_0_0_0_3px_var(--sage-deep)]" : "bg-surface shadow-[inset_0_0_0_2px_var(--hairline)]"}`}
              >
                <Print d={l} src={preview[l.id]} className="h-[220px] w-auto max-w-full" />
              </button>
            );
          })}
        </div>
        <div className="flex h-[96px] shrink-0 items-center justify-between gap-8 pt-6">
          <div className="min-w-0">
            <div className="text-[40px] leading-none font-semibold tracking-[-0.015em] tabular-nums">
              {rupiah(chosen.price)}
            </div>
            <div className="mt-2 truncate text-[24px] text-graphite-2">
              {size} · {gets}
            </div>
          </div>
          <V4Button className="h-24! px-10! text-[32px]!" onClick={() => setConfirm(true)}>
            {t.choose}
            <ArrowRight size={32} strokeWidth={2} />
          </V4Button>
        </div>
      </section>

      {confirm && (
        <div
          role="dialog"
          aria-modal
          aria-label={t.confirmTitle}
          className="absolute inset-0 z-40 grid place-items-center bg-graphite/90"
        >
          <div className="flex w-[1000px] gap-12 rounded-[40px] bg-surface p-6 shadow-float">
            <div className="grid h-[400px] w-[260px] shrink-0 place-items-center rounded-[30px] bg-sage p-6">
              <Print
                d={chosen}
                src={preview[chosen.id]}
                className="max-h-full max-w-full min-h-0"
              />
            </div>
            <div className="flex min-w-0 flex-1 flex-col py-6 pr-4">
              <h2 className="text-[56px] leading-[1.08] font-semibold tracking-[-0.025em]">
                {t.confirmTitle}
              </h2>
              <p className="mt-4 text-[32px] leading-[1.4] text-graphite-2">
                {size} · {gets}
                <br />
                {rupiah(chosen.price)}, {t.confirmPay}
              </p>
              <div className="mt-auto flex justify-end gap-5 pt-10">
                <V4Button kind="secondary" onClick={() => setConfirm(false)}>
                  {t.change}
                </V4Button>
                <V4Button onClick={() => onChoose(chosen.id)}>
                  {t.confirmGo}
                  <ArrowRight size={36} strokeWidth={2} />
                </V4Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
