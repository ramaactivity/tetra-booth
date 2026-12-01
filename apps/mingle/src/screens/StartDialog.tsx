import { Camera, Sparkles } from "lucide-react";
import { copy } from "../copy";
import type { Run } from "../run";

const t = copy.start;

/**
 * "Acara sudah mulai?" (mockup M14e, pola booth #152): muncul saat kembali ke kamera dari Backstage sebelum acara
 * berjalan. Mulai acara = timer menunggu tamu pertama; Tes dulu = mode tes (foto tidak dihitung).
 */
export function StartDialog({
  state,
  onStart,
  onTest,
  onBackstage,
}: {
  state: Run["state"];
  onStart: () => void;
  onTest: () => void;
  onBackstage: () => void;
}) {
  const again = state === "paused" || state === "finished";
  const choice =
    "grid content-start gap-2 rounded-[26px] p-[22px] text-left transition-transform duration-150 ease-[var(--ease-soft)] active:scale-[0.98]";
  return (
    <div
      className="absolute inset-0 z-20 grid place-items-center bg-graphite/50"
      data-testid="start-dialog"
    >
      <div className="grid w-[720px] gap-[18px] rounded-[36px] portrait:w-[680px] bg-surface p-8 text-graphite shadow-float">
        <b className="text-[30px] font-semibold tracking-[-0.03em]">
          {state === "finished" ? t.titleFinished : state === "paused" ? t.titlePaused : t.title}
        </b>
        <p className="-mt-2.5 text-lg font-medium text-graphite-2">{again ? t.subAgain : t.sub}</p>
        <div className="grid grid-cols-2 gap-3.5">
          <button
            type="button"
            onClick={onStart}
            className={`${choice} bg-graphite text-[#f6f7f3]`}
          >
            <b className="flex items-center gap-2.5 text-[23px] font-semibold tracking-[-0.02em]">
              <Camera size={22} />
              {again ? t.resume : t.start}
            </b>
            <small className="text-base leading-snug font-medium text-[#f6f7f3]/70">
              {again ? t.resumeNote : t.startNote}
            </small>
          </button>
          <button type="button" onClick={onTest} className={`${choice} bg-canvas`}>
            <b className="flex items-center gap-2.5 text-[23px] font-semibold tracking-[-0.02em]">
              <Sparkles size={22} />
              {t.test}
            </b>
            <small className="text-base leading-snug font-medium text-graphite-2">
              {t.testNote}
            </small>
          </button>
        </div>
        <button
          type="button"
          onClick={onBackstage}
          className="h-16 justify-self-start rounded-full px-6 text-lg font-semibold shadow-[inset_0_0_0_2px_var(--hairline)] active:scale-[0.97]"
        >
          {t.backstage}
        </button>
      </div>
    </div>
  );
}
