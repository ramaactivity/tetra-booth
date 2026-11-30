import { ShotProgress } from "./Countdown";

/**
 * Hasil foto barusan, sebentar sebelum foto berikutnya. Layar penuh (Rama 30 Nov: versi berbingkai v4 terlalu kecil):
 * foto utuh tanpa dipotong, sisa layar graphite; pill & sorakan di atasnya.
 */
export function PhotoPreview({
  url,
  index,
  total,
  cheer = "",
}: {
  url: string;
  index: number;
  total: number;
  /** Sorakan setelah foto, mis. "Mantap!" (#103). */
  cheer?: string;
}) {
  return (
    <main data-testid="photo-preview" className="relative h-full w-full bg-graphite">
      <img
        src={url}
        alt=""
        className="absolute inset-0 h-full w-full animate-[fade_200ms_ease-out] object-contain"
      />
      <ShotProgress
        index={index}
        total={total}
        taken
        className="absolute top-14 left-1/2 z-10 -translate-x-1/2"
      />
      {cheer && (
        <p className="absolute bottom-10 left-10 z-10 flex h-[120px] animate-[tick_300ms_ease-out] items-center rounded-full bg-cream px-14 text-[56px] font-semibold tracking-[-0.025em] text-graphite shadow-soft">
          {cheer}
        </p>
      )}
    </main>
  );
}
