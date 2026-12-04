import { Button } from "@tetra/ui";
import { X } from "lucide-react";
import { copy } from "./copy";
import { QrCode } from "./ui";

const t = copy.galleryQr;

/**
 * QR galeri online (#240): rekap & ringkasan crew (galeri klien) dan galeri tamu di booth (galeri publik), supaya tamu
 * atau klien bisa langsung scan dari layar. Link ikut ditampilkan; `onCopy` = tombol salin (crew saja).
 */
export function GalleryQr({
  url,
  title = t.title,
  onCopy,
  onClose,
}: {
  url: string;
  title?: string;
  onCopy?: (() => void) | undefined;
  onClose: () => void;
}) {
  return (
    <div
      role="dialog"
      aria-modal
      aria-label={title}
      data-testid="gallery-qr"
      className="fixed inset-0 z-30 flex items-center justify-center bg-graphite/45"
      onClick={onClose}
      onKeyDown={(e) => e.key === "Escape" && onClose()}
    >
      {/* biome-ignore lint/a11y/noStaticElementInteractions: hanya menahan klik agar tidak menutup dialog */}
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: idem */}
      <div
        className="relative flex w-[760px] flex-col items-center gap-6 rounded-[40px] bg-surface p-12 text-center text-graphite shadow-float"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          aria-label={t.close}
          onClick={onClose}
          className="absolute top-6 right-6 grid size-16 place-items-center rounded-full bg-press transition-transform duration-150 active:scale-[0.97]"
        >
          <X size={28} strokeWidth={2} />
        </button>
        <h2 className="text-[40px] leading-tight font-semibold tracking-[-0.015em]">{title}</h2>
        <p className="text-[24px] text-graphite-2">{t.hint}</p>
        <div className="rounded-[24px] bg-surface p-5 shadow-[inset_0_0_0_2px_var(--hairline)]">
          <QrCode url={url} size={420} />
        </div>
        <p
          className="max-w-full text-[24px] break-all text-graphite-2"
          data-testid="gallery-qr-url"
        >
          {url}
        </p>
        {onCopy && (
          <Button className="h-[76px] rounded-full px-10 text-[24px]" onClick={onCopy}>
            {t.copy}
          </Button>
        )}
      </div>
    </div>
  );
}
