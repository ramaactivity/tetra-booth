import type { LayoutSpec } from "@tetra/shared";
import { QrCode } from "@tetra/ui";
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  Hand,
  Minus,
  Plus,
  Printer,
  RotateCcw,
} from "lucide-react";
import { type PointerEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { copy } from "../copy";
import { usePortrait } from "../ui";

const t = copy.result;
/** Halaman tamu `/s/{id}` (sama dengan booth); QR bisa di-scan sebelum foto terunggah (desain B02). */
export const GUEST_BASE = "https://booth.tetraphoto.com/s/";

const R = 16.5;
const RING = 2 * Math.PI * R;

/**
 * M05 layar hasil tamu (mockup `docs/design/mingle/v4-lembut/m13-hasil-padu.html`, DECISIONS #353): kotak foto tetap
 * berisi foto utuh dari kamera (panah / geser), baris bawah = chip Foto | Cetakan + posisi + Ulang foto ini, panel
 * kanan = QR semua foto + Selesai. Waktu habis = kembali ke live view; hitungan mulai lagi setiap tamu menyentuh layar.
 */
export function Result({
  sessionId,
  pieceUrl,
  layout,
  photos,
  used = [],
  retakeMax = 0,
  start,
  reveal = false,
  seconds,
  print,
  onPrint,
  onRetake,
  onDone,
  event,
  panel,
}: {
  sessionId: string;
  pieceUrl: string;
  layout: LayoutSpec;
  /** Object URL foto asli, urut slot. */
  photos: string[];
  /** Ulang foto yang sudah dipakai per foto. */
  used?: number[];
  retakeMax?: number;
  start: number;
  /**
   * Buka di tampilan Cetakan (audit 6 hukum 15 Des, Peak-End): tamu pertama kali melihat hasil jadi berbingkai, sama
   * dengan booth. Setelah Ulang foto, layar dibuka di foto yang diulang.
   */
  reveal?: boolean;
  /** Tanpa `seconds` = tanpa hitung mundur (detail galeri, #355). */
  seconds?: number;
  /** Paket dengan cetak (#353): off = soft file saja (tanpa tombol), queued = sudah ditekan / cetak otomatis. */
  print?: "off" | "ready" | "queued";
  onPrint?: () => void;
  /** Tanpa `onRetake` = tanpa tombol Ulang (galeri). */
  onRetake?: (index: number) => void;
  onDone?: () => void;
  /**
   * Mode Event (tablet di tiang, dioperasikan crew): panel kanan sama dengan layar hasil mode Event booth desktop —
   * Mau cetak berapa? − n + → Cetak & selesai, atau Selesai tanpa cetak (diam = tidak cetak). `onDone` = tanpa cetak.
   */
  event?: { max: number; onFinish: (prints: number) => void } | undefined;
  /** Panel kanan pengganti (detail galeri); kotak foto & baris bawah tetap sama dengan layar hasil. */
  panel?: ReactNode;
}) {
  const portrait = usePortrait();
  const [view, setView] = useState<"photo" | "print">(
    reveal && photos.length > 1 ? "print" : "photo",
  );
  const [i, setI] = useState(Math.min(start, photos.length - 1));
  const [left, setLeft] = useState(seconds ?? 0);
  useEffect(() => {
    if (!seconds) return;
    if (left <= 0) return onDone?.();
    const id = setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [left, seconds, onDone]);

  const n = photos.length;
  const multi = n > 1;
  const go = (d: number) => setI((x) => Math.min(n - 1, Math.max(0, x + d)));
  const swipe = useRef<number | null>(null);
  const rest = used[i] ?? 0;
  const canRetake = rest < retakeMax;

  /** Ketuk foto di dalam cetakan → galeri di foto slot itu. */
  const openSlot = (e: PointerEvent<HTMLImageElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * layout.canvas.width;
    const y = ((e.clientY - r.top) / r.height) * layout.canvas.height;
    const k = layout.slots.findIndex(
      (s) => x >= s.x && x <= s.x + s.w && y >= s.y && y <= s.y + s.h,
    );
    if (k < 0 || k >= n) return;
    setI(k);
    setView("photo");
  };

  const arrow =
    "absolute top-1/2 grid size-[68px] -translate-y-1/2 place-items-center rounded-full bg-surface/95 text-graphite shadow-over transition-[transform,opacity] duration-150 ease-[var(--ease-soft)] active:scale-[0.97] disabled:opacity-35";
  const chip = (on: boolean) =>
    `flex h-[52px] items-center gap-2.5 rounded-full pr-[22px] pl-[18px] text-lg font-semibold transition-colors duration-150 ${
      on ? "bg-graphite text-[#f6f7f3]" : "text-graphite-2"
    }`;

  return (
    <section
      className="absolute inset-0 bg-canvas text-graphite tabular-nums"
      data-screen="result"
      // Tamu masih melihat-lihat: hitungan mundur mulai lagi.
      onPointerDownCapture={seconds ? () => setLeft(seconds) : undefined}
    >
      <div className="absolute top-8 left-8 h-[608px] w-[912px] overflow-hidden rounded-[32px] bg-press shadow-float portrait:h-[900px] portrait:w-[736px]">
        {view === "photo" ? (
          <div
            className="size-full touch-pan-y"
            onPointerDown={(e) => {
              swipe.current = e.clientX;
            }}
            onPointerUp={(e) => {
              if (swipe.current === null) return;
              const dx = e.clientX - swipe.current;
              swipe.current = null;
              if (Math.abs(dx) > 60) go(dx < 0 ? 1 : -1);
            }}
          >
            <img
              src={photos[i]}
              alt={multi ? t.of(i + 1, n) : t.single}
              draggable={false}
              className="size-full object-cover object-[50%_30%] select-none"
              data-testid="result-photo"
            />
          </div>
        ) : (
          <div className="grid size-full place-items-center">
            <img
              src={pieceUrl}
              alt={t.printView}
              draggable={false}
              onPointerUp={openSlot}
              className="max-h-[560px] max-w-[852px] rounded-[4px] shadow-float select-none portrait:max-h-[852px] portrait:max-w-[680px]"
              data-testid="result-print"
            />
          </div>
        )}
        {view === "photo" && multi && (
          <>
            <button
              type="button"
              aria-label={t.prev}
              disabled={i === 0}
              onClick={() => go(-1)}
              className={`${arrow} left-5`}
            >
              <ArrowLeft size={28} />
            </button>
            <button
              type="button"
              aria-label={t.next}
              disabled={i === n - 1}
              onClick={() => go(1)}
              className={`${arrow} right-5`}
            >
              <ArrowRight size={28} />
            </button>
          </>
        )}
      </div>

      <div className="absolute top-[658px] left-8 flex h-[76px] w-[912px] items-center gap-4 portrait:top-[956px] portrait:w-[736px] portrait:gap-3.5">
        <div className="flex h-16 flex-none gap-1 rounded-full bg-surface p-1.5 shadow-soft">
          <button
            type="button"
            aria-pressed={view === "photo"}
            onClick={() => setView("photo")}
            className={chip(view === "photo")}
          >
            <Camera size={20} />
            {t.photo}
          </button>
          <button
            type="button"
            aria-pressed={view === "print"}
            onClick={() => setView("print")}
            className={chip(view === "print")}
          >
            <Printer size={20} />
            {t.print}
          </button>
        </div>
        {view === "photo" ? (
          <>
            <span className="ml-2 text-xl font-semibold" data-testid="result-count">
              {multi ? (
                <>
                  {t.photoN(i + 1)}
                  <small className="ml-1.5 text-base font-medium text-graphite-2">{t.ofN(n)}</small>
                </>
              ) : (
                t.single
              )}
            </span>
            {multi && (
              <span className="flex items-center gap-2 portrait:hidden" aria-hidden>
                {photos.map((u, k) => (
                  <i
                    key={u}
                    className={`h-2.5 rounded-full transition-[width,background-color] duration-200 ease-[var(--ease-soft)] ${
                      k === i ? "w-[30px] bg-sage-deep" : "w-2.5 bg-[#c9cec6]"
                    }`}
                  />
                ))}
              </span>
            )}
            <span className="flex-1" />
            {onRetake && retakeMax > 0 && (
              <button
                type="button"
                disabled={!canRetake}
                onClick={() => onRetake(i)}
                data-testid="result-retake"
                className={`flex h-[76px] items-center gap-3 rounded-full pr-3.5 pl-6 text-[21px] font-semibold transition-transform duration-150 ease-[var(--ease-soft)] active:scale-[0.97] ${
                  canRetake
                    ? "bg-surface text-graphite shadow-soft"
                    : "text-graphite-2 shadow-[inset_0_0_0_2px_var(--hairline)]"
                }`}
              >
                <RotateCcw size={23} />
                {multi ? t.retakeThis : t.retake}
                <small className="rounded-full bg-canvas px-2.5 py-1 text-[15px] font-semibold text-graphite-2">
                  {canRetake ? t.left(retakeMax - rest) : t.none}
                </small>
              </button>
            )}
          </>
        ) : (
          multi && (
            <span className="ml-2 flex items-center gap-2.5 text-lg font-medium text-graphite-2">
              <Hand size={21} />
              {t.tapHint}
            </span>
          )
        )}
      </div>

      {panel ??
        (event && print !== "off" ? (
          <EventPanel
            sessionId={sessionId}
            portrait={portrait}
            max={event.max}
            left={left}
            seconds={seconds}
            onFinish={event.onFinish}
            onSkip={onDone}
          />
        ) : portrait ? (
          // M19c: panel mendatar di bawah — QR, Cetak, Selesai sejangkauan jempol.
          <div className="absolute right-8 bottom-8 left-8 flex h-[188px] items-center gap-5 rounded-[32px] bg-surface py-[18px] pr-[18px] pl-[22px] shadow-soft">
            <QrCode url={`${GUEST_BASE}${sessionId}`} size={150} />
            <div className="grid min-w-0 flex-1 content-center gap-3">
              <h1 className="max-w-[230px] text-[22px] leading-[1.25] font-semibold tracking-[-0.025em]">
                {t.scan}
              </h1>
              {print === "ready" && (
                <button
                  type="button"
                  onClick={onPrint}
                  data-testid="result-print-btn"
                  className="flex h-14 items-center justify-center gap-2.5 rounded-full bg-surface text-lg font-semibold text-graphite shadow-[inset_0_0_0_2px_var(--hairline)] transition-transform duration-150 ease-[var(--ease-soft)] active:scale-[0.97]"
                >
                  <Printer size={20} />
                  {t.printBtn}
                </button>
              )}
              {print === "queued" && <Queued />}
            </div>
            <DoneButton left={left} seconds={seconds} onDone={onDone} />
          </div>
        ) : (
          <div className="absolute top-8 right-8 bottom-8 left-[968px] flex flex-col items-center rounded-[32px] bg-surface px-6 pt-[30px] pb-6 text-center shadow-soft">
            <h1 className="text-2xl leading-[1.25] font-semibold tracking-[-0.025em]">{t.scan}</h1>
            <div className="mt-[22px]">
              <QrCode url={`${GUEST_BASE}${sessionId}`} size={228} />
            </div>
            {print === "ready" && (
              <button
                type="button"
                onClick={onPrint}
                data-testid="result-print-btn"
                className="mt-6 flex h-[72px] w-full items-center justify-center gap-3 rounded-full bg-surface text-[21px] font-semibold text-graphite shadow-[inset_0_0_0_2px_var(--hairline)] transition-transform duration-150 ease-[var(--ease-soft)] active:scale-[0.97]"
              >
                <Printer size={22} />
                {t.printBtn}
              </button>
            )}
            {print === "queued" && (
              <div className="mt-6 w-full">
                <Queued />
              </div>
            )}
            <span className="flex-1" />
            <span className="mb-5 h-px w-full bg-hairline" />
            <DoneButton left={left} seconds={seconds} onDone={onDone} wide />
          </div>
        ))}
    </section>
  );
}

/**
 * Cetak sudah ditekan. Cetakan baru dikirim setelah tamu menekan Selesai (ditahan supaya Ulang foto ikut tercetak),
 * jadi tamu diberi tahu langkah berikutnya dan tempat mengambilnya (audit 6 hukum 15 Des, Peak-End).
 */
export function Queued({ next = t.printedNext }: { next?: string }) {
  return (
    <p className="flex items-center gap-3 rounded-[24px] bg-sage px-4 py-3 text-left">
      <Check size={21} strokeWidth={2.6} className="flex-none text-sage-deep" />
      <span className="grid gap-0.5">
        <b className="text-lg leading-tight font-semibold">{t.printed}</b>
        <small className="text-[15px] leading-snug font-medium text-graphite-2">{next}</small>
      </span>
    </p>
  );
}

/** Selesai + cincin waktu tersisa (M13 / M19c). */
function DoneButton({
  left,
  seconds,
  onDone,
  wide,
}: {
  left: number;
  seconds: number | undefined;
  onDone: (() => void) | undefined;
  wide?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onDone}
      className={`flex h-24 flex-none items-center justify-between gap-5 rounded-full bg-graphite pr-3 pl-[30px] text-[28px] font-semibold text-[#f6f7f3] transition-transform duration-150 ease-[var(--ease-soft)] active:scale-[0.97] ${wide ? "w-full" : ""}`}
    >
      {t.done}
      <TimerRing left={left} seconds={seconds} />
    </button>
  );
}

/** Cincin sisa waktu layar hasil (tombol Selesai / Selesai tanpa cetak). */
function TimerRing({
  left,
  seconds,
  small,
}: {
  left: number;
  seconds: number | undefined;
  small?: boolean;
}) {
  return (
    <span
      role="timer"
      aria-label={t.back(left)}
      className={`relative grid flex-none place-items-center rounded-full bg-sage text-graphite ${
        small ? "size-[48px] text-xl" : "size-[72px] text-[28px]"
      }`}
    >
      <svg viewBox="0 0 36 36" className="absolute inset-[5px] -rotate-90" aria-hidden>
        <circle cx="18" cy="18" r={R} fill="none" stroke="#C3DACB" strokeWidth="1.6" />
        <circle
          cx="18"
          cy="18"
          r={R}
          fill="none"
          stroke="var(--sage-deep)"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeDasharray={RING}
          strokeDashoffset={RING * (1 - left / (seconds || 1))}
          className="transition-[stroke-dashoffset] duration-1000 ease-linear"
        />
      </svg>
      {left}
    </span>
  );
}

/** − n + jumlah lembar (pola Stepper booth desktop, ukuran kanvas Mingle). */
export function Stepper({
  value,
  max,
  onChange,
}: {
  value: number;
  max: number;
  onChange: (v: number) => void;
}) {
  const btn =
    "grid size-16 place-items-center rounded-full bg-press text-graphite transition-transform duration-150 ease-[var(--ease-soft)] active:scale-[0.97] disabled:opacity-35";
  return (
    <div className="flex items-center gap-4">
      <button
        type="button"
        aria-label={t.less}
        disabled={value <= 1}
        onClick={() => onChange(value - 1)}
        className={btn}
      >
        <Minus size={28} strokeWidth={2} />
      </button>
      <span
        data-testid="result-copies"
        className="w-14 text-center text-[56px] leading-none font-semibold tracking-[-0.035em] normal-nums"
      >
        {value}
      </span>
      <button
        type="button"
        aria-label={t.more}
        disabled={value >= max}
        onClick={() => onChange(value + 1)}
        className={btn}
      >
        <Plus size={28} strokeWidth={2} />
      </button>
    </div>
  );
}

/**
 * Panel mode Event (crew di tiang): QR → Mau cetak berapa? − n + → Cetak & selesai (ajakan utama, paling besar) →
 * Selesai tanpa cetak + sisa waktu (diam = tidak cetak, sama dengan booth desktop). Batas 1 lembar = tanpa − n +.
 */
function EventPanel({
  sessionId,
  portrait,
  max,
  left,
  seconds,
  onFinish,
  onSkip,
}: {
  sessionId: string;
  portrait: boolean;
  max: number;
  left: number;
  seconds: number | undefined;
  onFinish: (prints: number) => void;
  onSkip: (() => void) | undefined;
}) {
  // Cetak bawaan 2 lembar, batas atas = Maks. cetak per sesi (bawaan 10) (Rama 17 Des).
  const [n, setN] = useState(Math.min(2, max));
  const ask = max > 1 && (
    <>
      <p className="text-xl font-semibold">{t.howMany}</p>
      <Stepper value={n} max={max} onChange={setN} />
    </>
  );
  const printBtn = (
    <button
      type="button"
      onClick={() => onFinish(n)}
      data-testid="result-print-done"
      className={`flex w-full items-center justify-center gap-3 rounded-full bg-graphite font-semibold text-[#f6f7f3] transition-transform duration-150 ease-[var(--ease-soft)] active:scale-[0.97] ${
        portrait ? "h-[72px] text-[21px]" : "h-[80px] text-[22px]"
      }`}
    >
      <Printer size={22} />
      {t.printDone}
    </button>
  );
  const skipBtn = (
    <button
      type="button"
      onClick={onSkip}
      data-testid="result-no-print"
      className="flex h-[64px] w-full items-center justify-between gap-2 rounded-full bg-surface pr-2 pl-5 text-base font-semibold whitespace-nowrap text-graphite shadow-[inset_0_0_0_2px_var(--hairline)] transition-transform duration-150 ease-[var(--ease-soft)] active:scale-[0.97]"
    >
      {t.noPrint}
      <TimerRing left={left} seconds={seconds} small />
    </button>
  );
  if (portrait)
    return (
      <div className="absolute right-8 bottom-8 left-8 flex h-[188px] items-center gap-5 rounded-[32px] bg-surface py-[18px] pr-[18px] pl-[22px] shadow-soft">
        <div className="grid flex-none justify-items-center gap-1.5">
          <QrCode url={`${GUEST_BASE}${sessionId}`} size={124} />
          <small className="text-[15px] leading-none font-semibold whitespace-nowrap">
            {t.scanShort}
          </small>
        </div>
        <div className="grid flex-none justify-items-center gap-3">{ask}</div>
        <div className="grid min-w-0 flex-1 content-center gap-2.5">
          {printBtn}
          {skipBtn}
        </div>
      </div>
    );
  return (
    <div className="absolute top-8 right-8 bottom-8 left-[968px] flex flex-col items-center rounded-[32px] bg-surface px-6 pt-[26px] pb-6 text-center shadow-soft">
      <h1 className="text-xl leading-[1.25] font-semibold tracking-[-0.025em]">{t.scan}</h1>
      <div className="mt-4">
        <QrCode url={`${GUEST_BASE}${sessionId}`} size={168} />
      </div>
      <span className="my-5 h-px w-full bg-hairline" />
      <div className="grid justify-items-center gap-3">{ask}</div>
      <span className="flex-1" />
      <div className="grid w-full gap-3">
        {printBtn}
        {skipBtn}
      </div>
    </div>
  );
}
