import type { ButtonHTMLAttributes, ReactNode } from "react";

/**
 * Komponen desain v4 "Lembut" untuk layar tamu (docs/design/v4/DESIGN.md, DECISIONS #342). Satu bentuk tombol pill,
 * tanpa garis tinta tebal / bayangan berlapis v2. Ukuran mengikuti skala 24/32/40/56/84/128/176.
 */

type Kind = "primary" | "secondary" | "live";

const SECONDARY = "bg-surface text-graphite shadow-[inset_0_0_0_2px_var(--hairline)]";

const KIND: Record<Kind, string> = {
  // Aksi utama: selalu kanan bawah layar kertas.
  primary: "h-[120px] bg-graphite px-14 text-[40px] tracking-[-0.01em] text-[#f6f7f3]",
  // Tombol kedua di atas kertas: garis dalam tipis.
  secondary: `h-24 px-10 text-[32px] ${SECONDARY}`,
  // Kendali di atas live view: permukaan padat + bayangan (tanpa tembus pandang).
  live: "h-20 bg-surface pr-9 pl-7 text-[32px] text-graphite shadow-over",
};

export function V4Button({
  kind = "primary",
  small = false,
  knob,
  className = "",
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  kind?: Kind;
  /** Tombol kedua kecil (Batal/Kembali di kiri atas). */
  small?: boolean;
  /** Lencana hitung mundur di ujung kanan tombol: aksi yang terjadi kalau waktu habis. */
  knob?: ReactNode;
}) {
  const size =
    small && kind === "secondary" ? `h-[72px] pr-[30px] pl-6 text-[24px] ${SECONDARY}` : KIND[kind];
  return (
    <button
      type="button"
      className={`inline-flex items-center justify-center gap-4 rounded-full font-medium whitespace-nowrap transition-transform duration-150 ease-[var(--ease-soft)] select-none active:scale-[0.97] disabled:opacity-40 ${size} ${knob ? "pr-4!" : ""} ${className}`}
      {...rest}
    >
      {children}
      {knob}
    </button>
  );
}

/**
 * Lencana hitung mundur: angka + busur tipis yang menyusut (sisa/total). Di tombol utama berlatar sage, di tombol
 * kedua berlatar press.
 */
export function Knob({
  left,
  total,
  quiet = false,
}: {
  left: number;
  total: number;
  /** Di tombol kedua. */
  quiet?: boolean;
}) {
  const c = 2 * Math.PI * 16.5;
  const frac = total > 0 ? Math.max(0, Math.min(1, left / total)) : 0;
  return (
    <span
      data-testid="knob"
      className={`relative grid shrink-0 place-items-center rounded-full font-medium text-graphite tabular-nums ${quiet ? "size-[68px] bg-press text-[24px]" : "size-[84px] bg-sage text-[32px]"}`}
    >
      <svg viewBox="0 0 36 36" aria-hidden className="absolute inset-[5px] -rotate-90">
        <circle
          cx="18"
          cy="18"
          r="16.5"
          fill="none"
          strokeWidth="1.4"
          strokeLinecap="round"
          className={`transition-[stroke-dashoffset] duration-1000 ease-linear ${quiet ? "stroke-graphite-2" : "stroke-sage-deep"}`}
          strokeDasharray={c}
          strokeDashoffset={c * (1 - frac)}
        />
      </svg>
      {left}
    </span>
  );
}

/** Pill info padat di atas live view (tanpa blur/tembus pandang). */
export function Pill({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={`inline-flex h-[72px] items-center gap-4 rounded-full bg-surface pr-8 pl-7 text-[32px] font-medium whitespace-nowrap text-graphite shadow-over ${className}`}
    >
      {children}
    </span>
  );
}

/** Tanda tangan tiga warna Tetra (garis kecil sage · cream · blush). */
export function Tri({ className = "" }: { className?: string }) {
  return (
    <span aria-hidden className={`flex gap-2 ${className}`}>
      <i className="h-1.5 w-14 rounded-full bg-sage-2" />
      <i className="h-1.5 w-7 rounded-full bg-cream" />
      <i className="h-1.5 w-4 rounded-full bg-blush" />
    </span>
  );
}

/** Wordmark v4 (sementara, sampai logo resmi): kotak sage lembut + "tetra". */
export function LogoV4() {
  return (
    <div className="flex items-center gap-3.5 text-graphite">
      <span className="grid size-12 place-items-center rounded-2xl bg-sage text-[24px] font-semibold">
        T
      </span>
      <span className="text-[28px] font-semibold tracking-[-0.02em]">tetra</span>
    </div>
  );
}
