import { type LayoutSpec, PHOTO_FILTERS } from "@tetra/shared";
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  Minus,
  Plus,
  Printer,
  RotateCcw,
} from "lucide-react";
import { type PointerEvent, useEffect, useRef, useState } from "react";
import { copy } from "../copy";
import { rupiah } from "../format";
import type { Photo } from "../session";
import { QrCode } from "../ui";
import { Knob, V4Button } from "../v4";
import { PRINT_SEC_PER_SHEET } from "./Qr";

const t = copy.hasil;
const SWIPE_PX = 80;

type Review = {
  kind: "review";
  retakesUsed: number[];
  retakeMax: number;
  onRetake: (index: number) => void;
  filters: readonly string[];
  filter: string;
  onFilter: (id: string) => void;
  maxPrints: number;
  /** Photobox: harga per lembar tambahan (1 lembar termasuk paket); undefined = mode event (cetak gratis). */
  extraPrice?: number | undefined;
  /** Selesai dari layar hasil dengan jumlah cetak (0 = tanpa cetak). */
  onFinish: (prints: number) => void;
};
type Done = {
  kind: "done";
  sheets: number;
  print: "pending" | "done" | "failed";
  onDone: () => void;
};
/** Galeri (1 Des): sesi yang sudah lewat dibuka lagi, cetak ulang tanpa batas. */
type Again = {
  kind: "gallery";
  /** "Sesi jam 20.41" di ujung kanan baris bawah. */
  label: string;
  /** Lembar yang sudah dicetak untuk sesi ini (sesi + galeri). */
  printed: number;
  /** Lembar maks. sekali tekan (batas `copies` IPC), bukan batas per sesi. */
  maxPrints: number;
  /** Cetak ulang terakhir; null = belum/selesai dilihat (tampil stepper). */
  print: { copies: number; state: "pending" | "done" | "failed" } | null;
  sending: boolean;
  onPrint: (copies: number) => void;
  /** Kembali ke stepper sesudah status cetak. */
  onAgain: () => void;
  onBack: () => void;
};

/** − n + (jumlah lembar), dipakai review & galeri. */
function Stepper({
  value,
  max,
  onChange,
}: {
  value: number;
  max: number;
  onChange: (v: number) => void;
}) {
  return (
    <div className="mt-5 flex items-center gap-7">
      <button
        type="button"
        aria-label={copy.print.less}
        disabled={value <= 1}
        onClick={() => onChange(value - 1)}
        className="grid size-24 place-items-center rounded-full bg-press transition-transform duration-150 active:scale-[0.97] disabled:opacity-35"
      >
        <Minus size={36} strokeWidth={2} />
      </button>
      <span
        data-testid="print-count"
        className="w-20 text-[84px] leading-none font-semibold tracking-[-0.035em] tabular-nums"
      >
        {value}
      </span>
      <button
        type="button"
        aria-label={copy.print.more}
        disabled={value >= max}
        onClick={() => onChange(value + 1)}
        className="grid size-24 place-items-center rounded-full bg-press transition-transform duration-150 active:scale-[0.97] disabled:opacity-35"
      >
        <Plus size={36} strokeWidth={2} />
      </button>
    </div>
  );
}

/** Kartu status cetak (layar selesai & galeri). */
function PrintCard({ sheets, state }: { sheets: number; state: "pending" | "done" | "failed" }) {
  const failed = sheets > 0 && state === "failed";
  return (
    <div
      role="status"
      className={`flex w-full items-center gap-5 rounded-[32px] p-8 text-left ${failed ? "bg-blush-soft" : "bg-sage"}`}
    >
      <span className="grid size-[72px] shrink-0 place-items-center rounded-full bg-surface">
        {sheets > 0 && state === "done" ? (
          <Check size={30} strokeWidth={2.25} className="text-sage-deep" />
        ) : (
          <Printer size={30} strokeWidth={2} className={failed ? "text-blush-deep" : ""} />
        )}
      </span>
      <div className="min-w-0">
        <p className={`text-[32px] font-medium ${failed ? "text-blush-deep" : ""}`}>
          {sheets === 0
            ? copy.print.skipped
            : failed
              ? copy.print.delayed
              : state === "done"
                ? copy.print.done
                : copy.print.busy}
        </p>
        <p className="text-[24px] text-graphite-2">
          {sheets === 0
            ? copy.print.skippedBody
            : failed
              ? copy.print.delayedBody
              : state === "done"
                ? copy.print.take(sheets)
                : copy.print.eta(sheets, sheets * PRINT_SEC_PER_SHEET)}
        </p>
      </div>
    </div>
  );
}

/**
 * Layar hasil padu (#354, pola Mingle M13 / DECISIONS #353 butir 5, mockup docs/design/booth-v4/hasil): kotak berisi
 * foto utuh dari kamera (panah/geser) atau cetakannya; baris bawah chip Foto | Cetakan + "Foto n dari N" + Ulang foto;
 * panel kanan setinggi layar: QR semua foto di atas, jumlah cetak + selesai di bawah. Sama untuk event & photobox
 * (photobox: 1 lembar termasuk paket, tambahan dibayar, tanpa "selesai tanpa cetak"). Sesudah selesai, layar yang
 * sama menampilkan status cetak + "Giliran berikutnya".
 */
export function Hasil({
  photos,
  blurry = [],
  layout,
  stripUrl,
  qrUrl,
  seconds,
  counting,
  onActivity,
  ...mode
}: (Review | Done | Again) & {
  photos: (Photo | null)[];
  blurry?: boolean[];
  /** Tata letak potongan: ketuk foto di cetakan → buka foto itu. */
  layout: LayoutSpec;
  /** Cetakan (pratinjau saat review, strip asli sesudah dirangkai); null = belum siap. */
  stripUrl: string | null;
  qrUrl: string;
  /** Lencana hitung mundur di tombol yang terjadi kalau waktu habis. */
  seconds: number;
  counting: boolean;
  /** Tamu berinteraksi: timer layar dimulai ulang (SessionRunner). */
  onActivity: () => void;
}) {
  const n = photos.length;
  const [i, setI] = useState(0);
  const [view, setView] = useState<"photo" | "print">("photo");
  const [prints, setPrints] = useState(1);
  const [left, setLeft] = useState(seconds);
  // Hitung mundur ikut timer SessionRunner (mulai ulang tiap tamu berinteraksi).
  const [kick, setKick] = useState(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: kick memulai ulang hitungan
  useEffect(() => {
    setLeft(seconds);
    if (!counting) return;
    const id = setInterval(() => setLeft((x) => Math.max(0, x - 1)), 1000);
    return () => clearInterval(id);
  }, [counting, seconds, kick]);
  const go = (d: number) => setI((x) => Math.min(n - 1, Math.max(0, x + d)));
  const swipe = useRef<number | null>(null);
  const p = photos[i];

  // Ketuk foto di cetakan → tampilan Foto di foto itu (potongan tunggal; lembar dua sisi tidak dipetakan).
  const tapPrint = (e: PointerEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    const r = img.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * layout.canvas.width;
    const y = ((e.clientY - r.top) / r.height) * layout.canvas.height;
    if (
      Math.abs(img.naturalWidth / img.naturalHeight - layout.canvas.width / layout.canvas.height) >
      0.02
    )
      return;
    const k = layout.slots.findIndex(
      (s) => x >= s.x && x <= s.x + s.w && y >= s.y && y <= s.y + s.h,
    );
    if (k < 0 || k >= n) return;
    setI(k);
    setView("photo");
  };

  const review = mode.kind === "review" ? mode : null;
  const gallery = mode.kind === "gallery" ? mode : null;
  const used = review ? (review.retakesUsed[i] ?? 0) : 0;
  const sisa = review ? review.retakeMax - used : 0;
  const pb = review?.extraPrice !== undefined;
  const extra = review && pb ? (prints - 1) * (review.extraPrice ?? 0) : 0;

  return (
    // Sentuhan apa pun = timer mulai ulang (Mingle M13 / #353 butir 6).
    <main
      className="relative h-full w-full bg-canvas text-graphite"
      onPointerDownCapture={() => {
        setKick((k) => k + 1);
        onActivity();
      }}
    >
      <section
        data-testid="hasil-box"
        className={`absolute top-10 left-10 h-[860px] w-[1290px] touch-pan-y overflow-hidden rounded-[40px] ${view === "photo" ? "bg-graphite" : "grid place-items-center bg-sage p-10"}`}
        onPointerDown={(e) => {
          swipe.current = e.clientX;
        }}
        onPointerUp={(e) => {
          const x0 = swipe.current;
          swipe.current = null;
          if (x0 === null || view !== "photo") return;
          const dx = e.clientX - x0;
          if (Math.abs(dx) >= SWIPE_PX) go(dx < 0 ? 1 : -1);
        }}
      >
        {view === "photo" ? (
          <>
            {p && (
              <img
                key={p.url}
                src={p.url}
                alt=""
                draggable={false}
                className="h-full w-full animate-[fade_200ms_ease-out] object-contain"
              />
            )}
            {(["prev", "next"] as const).map((d) => (
              <button
                key={d}
                type="button"
                aria-label={d === "prev" ? t.prev : t.next}
                disabled={d === "prev" ? i === 0 : i === n - 1}
                onClick={() => go(d === "prev" ? -1 : 1)}
                className={`absolute top-1/2 grid size-24 -translate-y-1/2 place-items-center rounded-full bg-surface shadow-soft transition-transform duration-150 active:scale-[0.97] disabled:opacity-0 ${d === "prev" ? "left-7" : "right-7"}`}
              >
                {d === "prev" ? (
                  <ArrowLeft size={40} strokeWidth={2} />
                ) : (
                  <ArrowRight size={40} strokeWidth={2} />
                )}
              </button>
            ))}
          </>
        ) : (
          stripUrl && (
            <img
              src={stripUrl}
              alt={t.printAlt}
              data-testid="hasil-print"
              draggable={false}
              onPointerUp={tapPrint}
              className="max-h-full max-w-full min-h-0 rounded-md bg-print shadow-float"
            />
          )
        )}
      </section>

      <div className="absolute top-[932px] left-10 flex h-[108px] w-[1290px] items-center gap-8">
        <div className="flex shrink-0 gap-1 rounded-full bg-surface p-2 shadow-soft">
          {(["photo", "print"] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              onClick={() => setView(v)}
              className={`flex h-[76px] items-center gap-3.5 rounded-full px-9 text-[32px] font-medium transition-transform duration-150 active:scale-[0.97] ${view === v ? "bg-graphite text-[#f6f7f3]" : "text-graphite-2"}`}
            >
              {v === "photo" ? (
                <Camera size={30} strokeWidth={2} />
              ) : (
                <Printer size={30} strokeWidth={2} />
              )}
              {v === "photo" ? t.photo : t.print}
            </button>
          ))}
        </div>
        {view === "photo" ? (
          <>
            <div className="flex items-center gap-4 text-[32px] font-semibold tabular-nums">
              <span data-testid="photo-n">{t.photoN(i + 1)}</span>
              <span className="text-[24px] font-normal text-graphite-2">{t.of(n)}</span>
              <span aria-hidden className="ml-2 flex items-center gap-2">
                {photos.map((_, k) => (
                  <i
                    // biome-ignore lint/suspicious/noArrayIndexKey: urutan foto tetap
                    key={k}
                    className={`h-3.5 rounded-full transition-all duration-200 ${k === i ? "w-11 bg-sage-deep" : "w-3.5 bg-hairline"}`}
                  />
                ))}
              </span>
            </div>
            {review &&
              (sisa > 0 ? (
                <button
                  type="button"
                  onClick={() => review.onRetake(i)}
                  className={`ml-auto flex h-[92px] items-center gap-4 rounded-full pr-4 pl-8 text-[32px] font-medium shadow-soft transition-transform duration-150 active:scale-[0.97] ${blurry[i] ? "bg-cream" : "bg-surface"}`}
                >
                  <RotateCcw size={30} strokeWidth={2} />
                  {n === 1 ? t.retakeOne : t.retake}
                  <span
                    data-testid={blurry[i] ? "blurry-badge" : undefined}
                    className="grid h-14 place-items-center rounded-full bg-press px-5 text-[24px] text-graphite-2"
                  >
                    {blurry[i] ? t.blurry : t.left(sisa)}
                  </span>
                </button>
              ) : (
                <span className="ml-auto flex h-[92px] items-center gap-4 rounded-full pr-4 pl-8 text-[32px] font-medium text-graphite-2/60 shadow-[inset_0_0_0_2px_var(--hairline)]">
                  <RotateCcw size={30} strokeWidth={2} />
                  {n === 1 ? t.retakeOne : t.retake}
                  <span className="grid h-14 place-items-center rounded-full bg-press px-5 text-[24px]">
                    {t.out}
                  </span>
                </span>
              ))}
            {gallery && (
              <span className="ml-auto text-[24px] text-graphite-2 tabular-nums">
                {gallery.label}
              </span>
            )}
          </>
        ) : review && review.filters.length > 0 ? (
          <div className="flex gap-3">
            {[...new Set(["normal", ...review.filters])].map((id) => {
              const f = PHOTO_FILTERS.find((x) => x.id === id);
              if (!f) return null;
              const on = review.filter === id;
              return (
                <button
                  key={id}
                  type="button"
                  data-testid="filter-card"
                  aria-pressed={on}
                  onClick={() => review.onFilter(id)}
                  className={`flex h-[76px] items-center gap-3 rounded-full py-2 pr-7 pl-2 text-[24px] font-medium transition-transform duration-150 active:scale-[0.97] ${on ? "bg-sage shadow-[inset_0_0_0_2px_var(--sage-deep)]" : "bg-surface shadow-[inset_0_0_0_2px_var(--hairline)]"}`}
                >
                  {photos[0] && (
                    <img
                      src={photos[0].url}
                      alt=""
                      style={{ filter: f.css }}
                      className="size-[60px] rounded-full object-cover"
                    />
                  )}
                  {f.label}
                </button>
              );
            })}
          </div>
        ) : (
          <p className="text-[24px] text-graphite-2">{t.tapHint}</p>
        )}
      </div>

      <aside
        className={`absolute top-10 right-10 bottom-10 left-[1370px] flex flex-col items-center rounded-[40px] bg-surface px-10 pb-10 text-center shadow-soft ${gallery ? "pt-10" : "pt-12"}`}
      >
        {gallery && (
          <V4Button kind="secondary" small className="mb-8 self-start" onClick={gallery.onBack}>
            <ArrowLeft size={26} strokeWidth={2} />
            {copy.gallery.back}
          </V4Button>
        )}
        <h2 className="text-[40px] leading-[1.15] font-semibold tracking-[-0.015em] text-balance">
          {gallery ? t.qrSession : t.qr}
        </h2>
        <div className="mt-6">
          <QrCode url={qrUrl} size={260} />
        </div>
        <div className="my-7 h-0.5 w-full bg-hairline" />
        {review ? (
          <>
            <p className="text-[32px] font-medium">{t.howMany}</p>
            <Stepper value={prints} max={review.maxPrints} onChange={setPrints} />
            {/* Photobox self-service: harga tertulis di layar (event: batas & gratis disampaikan crew). */}
            {pb && (
              <p data-testid="extra-total" className="mt-3 text-[24px] text-graphite-2">
                {extra > 0 ? t.extraTotal(rupiah(extra)) : t.included}
              </p>
            )}
            <div className="mt-auto flex w-full flex-col gap-4">
              {pb ? (
                // Photobox: diam = cetak 1 lembar yang sudah dibayar (DECISIONS #84) → lencana di tombol cetak.
                <V4Button
                  className="h-[104px]! w-full justify-between! pl-10! text-[32px]!"
                  knob={prints === 1 ? <Knob left={left} total={seconds} /> : undefined}
                  onClick={() => review.onFinish(prints)}
                >
                  {prints === 1 ? t.printDone : t.payPrint}
                  {prints > 1 && <ArrowRight size={32} strokeWidth={2} />}
                </V4Button>
              ) : (
                <>
                  <V4Button
                    className="h-[104px]! w-full text-[32px]!"
                    onClick={() => review.onFinish(prints)}
                  >
                    {t.printDone}
                  </V4Button>
                  {/* Event: diam = tidak cetak (keputusan Rama) → lencana di tombol ini. */}
                  <V4Button
                    kind="secondary"
                    className="h-[88px]! w-full justify-between! pl-8! text-[28px]!"
                    knob={<Knob left={left} total={seconds} quiet />}
                    onClick={() => review.onFinish(0)}
                  >
                    {t.noPrint}
                  </V4Button>
                </>
              )}
            </div>
          </>
        ) : gallery ? (
          gallery.print ? (
            <>
              <PrintCard sheets={gallery.print.copies} state={gallery.print.state} />
              <V4Button
                className="mt-auto h-[104px]! w-full text-[32px]!"
                onClick={gallery.onAgain}
              >
                <Printer size={32} strokeWidth={2} />
                {t.again}
              </V4Button>
            </>
          ) : (
            <>
              <p className="text-[32px] font-medium">{t.howManyAgain}</p>
              <Stepper value={prints} max={gallery.maxPrints} onChange={setPrints} />
              <p className="mt-3 text-[24px] text-graphite-2">
                {copy.gallery.printed(gallery.printed)}
              </p>
              <V4Button
                className="mt-auto h-[104px]! w-full text-[32px]!"
                disabled={gallery.sending}
                onClick={() => {
                  gallery.onPrint(prints);
                  setPrints(1);
                }}
              >
                <Printer size={32} strokeWidth={2} />
                {t.again}
              </V4Button>
            </>
          )
        ) : (
          mode.kind === "done" && (
            <>
              {/* Layar selesai: cetak gagal tetap "sedang mencetak" (tertunda diurus layar Qr A11). */}
              <PrintCard
                sheets={mode.sheets}
                state={mode.print === "failed" ? "pending" : mode.print}
              />
              <V4Button
                className="mt-auto h-[104px]! w-full justify-between! pl-10! text-[32px]!"
                knob={<Knob left={left} total={seconds} />}
                onClick={mode.onDone}
              >
                {copy.qr.done}
              </V4Button>
            </>
          )
        )}
      </aside>
    </main>
  );
}
