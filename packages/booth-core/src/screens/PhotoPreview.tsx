import { ShotProgress } from "./Countdown";

/** Hasil foto barusan, sebentar sebelum foto berikutnya. */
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
    <main className="relative flex h-full w-full items-center justify-center bg-canvas px-24 pt-44 pb-24">
      <ShotProgress
        index={index}
        total={total}
        taken
        className="absolute top-14 left-1/2 -translate-x-1/2"
      />
      {cheer && (
        <p className="absolute right-20 bottom-20 z-10 flex h-[120px] animate-[tick_300ms_ease-out] items-center rounded-full bg-cream px-14 text-[56px] font-semibold tracking-[-0.025em] text-graphite shadow-soft">
          {cheer}
        </p>
      )}
      <img
        src={url}
        alt=""
        className="max-h-full max-w-full animate-[fade_200ms_ease-out] rounded-3xl bg-surface shadow-float"
      />
    </main>
  );
}
