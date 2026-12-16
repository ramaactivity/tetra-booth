import { Check, CircleAlert, Tablet } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { copy } from "./copy";

/** Kanvas desain Mingle (Pad 6, satuan CSS), diskalakan ke layar tablet lain oleh Stage booth-core. */
export const MINGLE_CANVAS = { long: 1280, short: 800 };

/** Baterai tablet (Battery Status API di WebView Android); tidak tersedia = null. */
export function useBattery() {
  const [st, setSt] = useState<{ pct: number; charging: boolean } | null>(null);
  useEffect(() => {
    const nav = navigator as Navigator & {
      getBattery?: () => Promise<{
        level: number;
        charging: boolean;
        addEventListener(e: string, f: () => void): void;
      }>;
    };
    void nav.getBattery?.().then((bat) => {
      const on = () => setSt({ pct: Math.round(bat.level * 100), charging: bat.charging });
      on();
      bat.addEventListener("levelchange", on);
      bat.addEventListener("chargingchange", on);
    });
  }, []);
  return st;
}

const PORTRAIT = "(orientation: portrait)";
/**
 * Layar sedang tegak (mode portrait #353): Stage booth-core otomatis jadi 800×1280. Untuk hitungan JS (kanvas live
 * view, pratinjau); tata letak memakai varian Tailwind `portrait:`.
 */
export function usePortrait() {
  const [p, setP] = useState(() => matchMedia(PORTRAIT).matches);
  useEffect(() => {
    const m = matchMedia(PORTRAIT);
    const on = () => setP(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return p;
}
/** Ukuran layar desain saat ini. */
export const screenSize = (portrait: boolean) =>
  portrait
    ? { W: MINGLE_CANVAS.short, H: MINGLE_CANVAS.long }
    : { W: MINGLE_CANVAS.long, H: MINGLE_CANVAS.short };

/** Tanda tangan tiga warna v4 (garis kecil sage · cream · blush). */
export function Tri({ className = "" }: { className?: string }) {
  return (
    <span aria-hidden className={`flex gap-[5px] ${className}`}>
      <i className="h-1 w-[30px] rounded-full bg-sage-2" />
      <i className="h-1 w-[15px] rounded-full bg-cream" />
      <i className="h-1 w-[9px] rounded-full bg-blush" />
    </span>
  );
}

/** Bar atas layar crew (mockup v4 M01–M03, M06–M07): wordmark, urutan Akun → Acara → Kamera, nama tablet. */
export function TopBar({ step, device }: { step?: 0 | 1 | 2; device?: string | undefined }) {
  return (
    <header className="absolute inset-x-10 top-[22px] z-10 flex h-12 items-center justify-between">
      <span className="flex items-center gap-3 text-xl font-semibold tracking-[-0.03em]">
        {copy.brand}
        <Tri className="mt-[3px]" />
      </span>
      {step !== undefined && (
        <ol className="absolute left-1/2 flex -translate-x-1/2 items-center gap-2.5 text-[15px] font-semibold text-graphite-2">
          {copy.steps.map((label, i) => (
            <li key={label} className="flex items-center gap-2.5">
              {i > 0 && (
                <span
                  className={`h-0.5 w-[22px] rounded-full ${i <= step ? "bg-sage-2" : "bg-hairline"}`}
                />
              )}
              <span className={`flex items-center gap-[9px] ${i === step ? "text-graphite" : ""}`}>
                <span
                  className={`grid size-7 place-items-center rounded-full ${
                    i < step
                      ? "bg-sage text-sage-deep"
                      : i === step
                        ? "bg-graphite text-[13px] text-[#f6f7f3]"
                        : "text-[13px] shadow-[inset_0_0_0_2px_var(--hairline)]"
                  }`}
                >
                  {i < step ? <Check size={15} strokeWidth={2.6} /> : i + 1}
                </span>
                {label}
              </span>
            </li>
          ))}
        </ol>
      )}
      {device ? (
        <span className="flex items-center gap-2 text-[15px] font-semibold text-graphite-2">
          <Tablet size={18} />
          {device}
        </span>
      ) : (
        <span />
      )}
    </header>
  );
}

/** Tombol v4 versi tablet (mockup M01–M07): pill, tanpa garis tinta tebal. */
export function Btn({
  primary,
  icon,
  knob,
  className = "",
  children,
  ...rest
}: {
  primary?: boolean;
  icon?: ReactNode;
  knob?: ReactNode;
  className?: string;
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  "data-testid"?: string;
}) {
  return (
    <button
      type="button"
      className={`inline-flex items-center gap-3 rounded-full font-semibold whitespace-nowrap transition-transform duration-150 ease-[var(--ease-soft)] active:scale-[0.97] disabled:opacity-40 ${
        primary
          ? "h-[72px] justify-between bg-graphite pr-2.5 pl-8 text-[22px] tracking-[-0.015em] text-[#f6f7f3]"
          : "h-16 bg-surface pr-6 pl-5 text-lg text-graphite shadow-soft"
      } ${className}`}
      {...rest}
    >
      {icon}
      {children}
      {knob && (
        <span className="grid size-[52px] place-items-center rounded-full bg-sage text-graphite">
          {knob}
        </span>
      )}
    </button>
  );
}

/** Masalah yang tenang (blush-soft). Tanpa judul = satu pesan yang boleh dua baris. */
export function Alert({
  title,
  sub,
  action,
  className = "",
}: {
  title?: string;
  sub: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`grid items-center gap-3.5 rounded-[30px] bg-blush-soft py-2.5 pr-2.5 pl-3 ${action ? "grid-cols-[52px_minmax(0,1fr)_auto]" : "grid-cols-[52px_minmax(0,1fr)]"} ${className}`}
    >
      <span className="grid size-[52px] place-items-center rounded-full bg-surface text-blush-deep">
        <CircleAlert size={24} />
      </span>
      <span className="min-w-0">
        {title && (
          <b className="block truncate text-lg font-semibold tracking-[-0.015em] text-[#5e321f]">
            {title}
          </b>
        )}
        <small
          className={`block font-medium text-blush-deep ${title ? "mt-0.5 text-[15px]" : "py-1 pr-2 text-base leading-[1.4]"}`}
        >
          {sub}
        </small>
      </span>
      {action}
    </div>
  );
}

/** Daftar langkah bernomor (M01, M06); alamat admin ditebalkan seperti mockup. */
export function Ask({ items, small }: { items: readonly string[]; small?: boolean }) {
  return (
    <ol className={`grid max-w-[540px] ${small ? "mt-[22px] gap-2.5" : "mt-7 gap-3.5"}`}>
      {items.map((s, i) => (
        <li
          key={s}
          className={`grid grid-cols-[30px_1fr] gap-3.5 leading-[1.45] font-medium text-graphite-2 ${small ? "text-[15px]" : "text-base"}`}
        >
          <span className="-mt-[3px] grid size-[30px] place-items-center rounded-full bg-surface text-sm font-semibold text-graphite shadow-soft">
            {i + 1}
          </span>
          <p>
            {s.split(/(booth\.tetraphoto\.com\/admin)/).map((part, j) =>
              j % 2 ? (
                <b key={part} className="font-semibold text-graphite">
                  {part}
                </b>
              ) : (
                part
              ),
            )}
          </p>
        </li>
      ))}
    </ol>
  );
}

/** Kartu keypad di jangkauan jempol kanan (M01, M06, PIN crew). */
export function Pad({
  title,
  hint,
  children,
}: {
  title: string;
  hint: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="absolute top-32 right-10 w-[548px] rounded-[40px] bg-surface p-[26px] shadow-soft portrait:top-[400px] portrait:right-auto portrait:left-1/2 portrait:-translate-x-1/2">
      <div className="flex items-baseline justify-between gap-4 px-1.5">
        <b className="shrink-0 text-[21px] font-semibold tracking-[-0.02em]">{title}</b>
        <span className="flex min-w-0 items-center gap-[7px] text-[15px] font-medium text-graphite-2">
          {hint}
        </span>
      </div>
      {children}
    </div>
  );
}

/** Kotak satu angka; `now` = posisi ketik berikutnya (cincin sage + kursor). */
export function Slot({ ch, now }: { ch: string | undefined; now: boolean }) {
  return (
    <span
      className={`grid h-[86px] place-items-center rounded-[22px] text-[42px] font-semibold tracking-[-0.03em] ${now ? "bg-surface shadow-[inset_0_0_0_2.5px_var(--sage-deep),0_0_0_5px_var(--sage)]" : "bg-canvas"}`}
    >
      {now ? <i className="h-10 w-[3px] rounded-full bg-sage-deep" /> : ch}
    </span>
  );
}

/** Tombol keypad: angka, Hapus (garis hairline), dan OK (grafit + knob sage saat siap). */
export const KEY =
  "grid h-20 place-items-center rounded-full bg-canvas text-[30px] font-semibold transition-transform duration-100 active:scale-[0.96] active:bg-sage";
export const KEY_RING =
  "flex h-20 items-center justify-center gap-2.5 rounded-full text-[17px] font-semibold shadow-[inset_0_0_0_2px_var(--hairline)] active:scale-[0.96]";
export const keyOk = (ready: boolean) =>
  `flex h-20 items-center justify-center gap-3 rounded-full text-[22px] font-semibold transition-transform duration-100 active:scale-[0.96] ${ready ? "bg-graphite text-[#f6f7f3]" : "text-[#8d9397] shadow-[inset_0_0_0_2px_var(--hairline)]"}`;

/** Knob sage kecil di tombol OK keypad. */
export function KeyKnob({ children }: { children: ReactNode }) {
  return (
    <span className="grid size-10 place-items-center rounded-full bg-sage text-graphite">
      {children}
    </span>
  );
}
