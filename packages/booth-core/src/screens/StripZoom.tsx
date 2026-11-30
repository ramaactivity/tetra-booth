import { X, ZoomIn } from "lucide-react";
import { type ReactNode, useState } from "react";
import { copy } from "../copy";
import { V4Button } from "../v4";

/**
 * Hasil foto berframe di layar pilih cetak & QR: ketuk → layar penuh (masukan Rama 27 Nov 2026).
 * Overlay sama dengan zoom foto mentah di Review.
 */
export function StripZoom({
  src,
  className,
  frameClass = "",
  onZoom,
  children,
}: {
  src: string;
  /** Kelas ukuran gambar kecilnya (sama seperti sebelum bisa diperbesar). */
  className: string;
  /** Kelas tambahan tombol pembungkus, mis. `portrait:h-full` supaya `max-h-full` gambar tetap terhitung. */
  frameClass?: string;
  onZoom?: ((open: boolean) => void) | undefined;
  /** Pemicu sendiri (mis. kartu foto layar akhir) menggantikan gambar kecil + label. */
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const toggle = (v: boolean) => {
    setOpen(v);
    onZoom?.(v);
  };
  return (
    <>
      <button
        type="button"
        aria-label={copy.stripZoom.open}
        onClick={() => toggle(true)}
        className={`relative inline-flex min-h-0 shrink-0 cursor-zoom-in items-center p-0 ${frameClass}`}
      >
        {children ?? (
          <>
            <img src={src} alt="" className={className} />
            <span className="pointer-events-none absolute -bottom-6 left-1/2 flex h-12 -translate-x-1/2 items-center gap-2 rounded-full bg-surface px-5 text-[24px] font-medium whitespace-nowrap text-graphite shadow-soft portrait:px-3">
              <ZoomIn size={22} strokeWidth={2} />
              {/* Layar berdiri: strip sempit di tepi kiri, label teks terpotong → ikon saja. */}
              <span className="portrait:hidden">{copy.stripZoom.hint}</span>
            </span>
          </>
        )}
      </button>
      {open && (
        <div
          data-testid="strip-zoom"
          className="fixed inset-0 z-40 flex items-center justify-center p-12"
        >
          <button
            type="button"
            aria-label={copy.stripZoom.back}
            className="absolute inset-0 bg-graphite/85"
            onClick={() => toggle(false)}
          />
          <img
            src={src}
            alt=""
            className="pointer-events-none relative max-h-full max-w-full rounded-md bg-print object-contain shadow-float"
          />
          <V4Button kind="live" className="absolute top-10 right-10" onClick={() => toggle(false)}>
            <X size={28} strokeWidth={2} />
            {copy.stripZoom.close}
          </V4Button>
        </div>
      )}
    </>
  );
}
