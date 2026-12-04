import { Clock } from "lucide-react";

/**
 * Saring jam galeri (#366): baris teks tipis dengan garis bawah sage, sengaja beda bentuk dari tab segmented di
 * atasnya supaya tidak terlihat dua baris chip bertumpuk (Rama 4 Des). Dipakai galeri klien & galeri tamu.
 */
export function HourTabs({
  hours,
  total,
  value,
  onChange,
  allLabel = "Semua",
}: {
  hours: [number, number][];
  total: number;
  value: number | null;
  onChange: (h: number | null) => void;
  allLabel?: string;
}) {
  const hh = (h: number) => `${String(h).padStart(2, "0")}.00`;
  return (
    <nav
      aria-label="Saring jam"
      className="-mx-3.5 -my-1 flex items-center gap-0.5 overflow-x-auto px-3.5 [scrollbar-width:none] md:mx-0 md:px-0"
    >
      <span className="mr-2 flex flex-none items-center gap-1.5 text-[13px] font-medium text-graphite-2">
        <Clock size={15} strokeWidth={2} aria-hidden />
        Jam
      </span>
      {[null, ...hours.map(([h]) => h)].map((h) => (
        <button
          key={h ?? "all"}
          type="button"
          aria-pressed={value === h}
          onClick={() => onChange(h)}
          className={`relative flex h-10 flex-none items-center gap-1 px-3 text-[15px] tabular-nums transition-colors after:absolute after:inset-x-3 after:bottom-1 after:h-[2.5px] after:rounded-full after:transition-colors ${value === h ? "font-semibold text-graphite after:bg-sage-deep" : "font-medium text-graphite-2 after:bg-transparent hover:text-graphite"}`}
        >
          {h === null ? allLabel : hh(h)}
          <sup className="text-[11px] font-medium text-graphite-2/70">
            {h === null ? total : hours.find(([x]) => x === h)?.[1]}
          </sup>
        </button>
      ))}
    </nav>
  );
}
