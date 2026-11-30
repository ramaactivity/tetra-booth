import { Check, Tablet } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import { copy } from "./copy";

/** Kanvas desain Mingle (Pad 6, satuan CSS), diskalakan ke layar tablet lain oleh Stage booth-core. */
export const MINGLE_CANVAS = { long: 1280, short: 800 };

/** Bar atas layar crew: logo, urutan persiapan Akun → Acara → Kamera, nama tablet (mockup M01–M03). */
export function TopBar({ step, device }: { step: 0 | 1 | 2; device?: string | undefined }) {
  return (
    <header className="absolute inset-x-0 top-0 z-10 grid h-[84px] grid-cols-[1fr_auto_1fr] items-center px-10">
      <div className="flex items-center gap-3">
        <span className="grid size-10 place-items-center rounded-xl border-[2.5px] border-ink bg-mint text-lg font-extrabold">
          T
        </span>
        <span className="text-[22px] font-extrabold tracking-[-0.02em]">tetra</span>
        <span className="ml-1 rounded-full border-2 border-ink bg-lavender px-[11px] py-1 text-sm font-bold">
          {copy.brand}
        </span>
      </div>
      <ol className="flex items-center gap-2.5">
        {copy.steps.map((label, i) => (
          <li key={label} className="flex items-center gap-2.5">
            {i > 0 && (
              <span
                className={`w-[30px] border-t-[2.5px] ${i <= step ? "border-ink" : "border-dashed border-line-soft"}`}
              />
            )}
            <span
              className={`flex items-center gap-[9px] text-base ${i === step ? "font-extrabold text-ink" : "font-bold text-text-2"}`}
            >
              <span
                className={`grid size-[30px] place-items-center rounded-full border-2 border-ink text-sm font-extrabold ${i < step ? "bg-green text-white" : i === step ? "bg-ink text-white" : "bg-white text-ink"}`}
              >
                {i < step ? <Check size={16} strokeWidth={3} /> : i + 1}
              </span>
              {label}
            </span>
          </li>
        ))}
      </ol>
      {device ? (
        <span className="flex items-center gap-2 justify-self-end text-[15px] font-bold">
          <Tablet size={18} strokeWidth={2.25} className="text-text-2" />
          {device}
        </span>
      ) : (
        <span />
      )}
    </header>
  );
}

/** Bar aksi bawah layar crew: kiri = kembali/sekunder, kanan = aksi utama (jangkauan jempol). */
export function BottomBar({ children }: { children: ReactNode }) {
  return (
    <footer className="absolute inset-x-0 bottom-0 z-10 flex h-[108px] items-center justify-between gap-6 border-t-2 border-line-soft bg-paper px-10">
      {children}
    </footer>
  );
}

/** Lingkaran pastel dekoratif v2 (A01/A10) dengan dua cincin putih. */
export function Disc({ className, style }: { className: string; style: CSSProperties }) {
  return (
    <div
      aria-hidden
      className={`pointer-events-none absolute overflow-hidden rounded-full ${className}`}
      style={style}
    >
      <span className="absolute inset-[16%] rounded-full border-2 border-white/85" />
      <span className="absolute inset-[32%] rounded-full border-2 border-white/85" />
    </div>
  );
}
