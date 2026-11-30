import type { ButtonHTMLAttributes } from "react";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** v4 (#349): primary = graphite (aksi utama), secondary = surface + garis hairline + bayangan lembut,
   *  plain = kanvas tanpa bayangan, destructive = blush putus-putus. Ukuran (tinggi, radius, font) lewat className. */
  variant?: "primary" | "secondary" | "plain" | "destructive";
};

// Label panjang boleh 2 baris (seimbang) daripada menabrak garis tombol (audit UX 30 Sep).
const base =
  "pressable inline-flex items-center justify-center gap-3 text-center leading-tight text-balance select-none disabled:opacity-40";
/** Jarak kiri-kanan bawaan; dilewati kalau pemanggil sudah memberi padding sendiri. */
const PAD = /(^|\s)(p|px|pl|pr|ps|pe)-/;
const variants = {
  primary: "border-2 border-transparent bg-graphite font-semibold text-[#f6f7f3]",
  secondary: "border-2 border-hairline bg-surface font-semibold text-graphite shadow-soft",
  plain: "border-2 border-hairline bg-canvas font-semibold text-graphite",
  destructive: "border-2 border-dashed border-blush-deep/40 bg-blush font-semibold text-blush-deep",
} as const;

export function Button({ variant = "primary", className = "", ...rest }: Props) {
  const pad = PAD.test(className) ? "" : "px-6";
  return (
    <button
      type="button"
      className={`${base} ${pad} ${variants[variant]} ${className}`}
      {...rest}
    />
  );
}
