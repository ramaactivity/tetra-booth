import { useState } from "react";
import { copy } from "../copy";
import {
  loadPrintTone,
  PRINT_TONE_DEFAULT,
  PRINT_TONE_RANGE,
  type PrintTone,
  savePrintTone,
} from "../printTone";
import { Panel } from "./parts";

const t = copy.crew.printTone;
const ROWS = [
  ["brightness", t.brightness],
  ["contrast", t.contrast],
  ["saturation", t.saturation],
  ["sharpness", t.sharpness],
] as const;

/** Kalibrasi warna lembar cetak per laptop (#208): langsung tersimpan, dipakai Tes Cetak berikutnya. */
export function PrintToneCard({ remote = false }: { remote?: boolean }) {
  const [tone, setTone] = useState<PrintTone>(loadPrintTone);
  const set = (next: PrintTone) => {
    setTone(next);
    savePrintTone(next);
  };
  return (
    <Panel
      testId="print-tone"
      title={t.title}
      hint={remote ? copy.crew.dev.share.toneRemote : t.note}
      aside={
        <button
          type="button"
          disabled={remote}
          onClick={() => set(PRINT_TONE_DEFAULT)}
          className="pressable h-14 flex-none rounded-full border-2 border-hairline bg-surface px-5 text-lg font-bold disabled:opacity-40"
        >
          {t.reset}
        </button>
      }
    >
      {ROWS.map(([k, label]) => {
        const v = tone[k];
        // Ketajaman hanya 0–30 (mulai dari kiri); lainnya −30…+30 (tengah = 0).
        const lo = k === "sharpness" ? 0 : -PRINT_TONE_RANGE;
        const pos = ((v - lo) / (PRINT_TONE_RANGE - lo)) * 100;
        const mid = k === "sharpness" ? 0 : 50;
        return (
          <div key={k} className="flex items-center gap-5">
            <span className="w-40 flex-none text-xl font-bold">{label}</span>
            <div className="relative h-[34px] flex-1">
              <div className="absolute inset-x-0 top-[13px] h-2 rounded-full border-[1.5px] border-hairline bg-surface" />
              <div
                className="absolute top-[13px] h-2 border-y-[1.5px] border-hairline bg-sage"
                style={{ left: `${Math.min(mid, pos)}%`, width: `${Math.abs(pos - mid)}%` }}
              />
              {mid === 50 && (
                <div className="absolute top-1 left-1/2 -ml-px h-[26px] w-0.5 bg-line-soft" />
              )}
              <div
                className="absolute top-1 -ml-[13px] size-[26px] rounded-full border-2 border-hairline bg-surface"
                style={{ left: `${pos}%` }}
              />
              <input
                type="range"
                min={lo}
                max={PRINT_TONE_RANGE}
                step={1}
                value={v}
                aria-label={label}
                disabled={remote}
                onChange={(e) => set({ ...tone, [k]: Number(e.target.value) })}
                className="absolute inset-0 m-0 size-full cursor-pointer opacity-0"
              />
            </div>
            <span className="w-14 flex-none text-right font-mono text-xl">
              {v > 0 ? `+${v}` : v}
            </span>
          </div>
        );
      })}
    </Panel>
  );
}
