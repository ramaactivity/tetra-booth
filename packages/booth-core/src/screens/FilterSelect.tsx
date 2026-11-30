import { PHOTO_FILTERS } from "@tetra/shared";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { useState } from "react";
import { copy } from "../copy";
import { V4Button } from "../v4";

/**
 * Pilih filter foto (#116): foto pertama tamu dengan tiap filter yang ditawarkan event (+ Normal). Pratinjau
 * memakai CSS filter yang sama dengan template engine, jadi hasil cetak sama dengan yang dipilih.
 */
export function FilterSelect({
  photoUrl,
  filters,
  onPick,
  onChoose,
  onBack,
}: {
  photoUrl: string;
  filters: readonly string[];
  /** Pilihan terakhir tamu: dipakai kalau waktu layar habis sebelum tamu menekan lanjut. */
  onPick: (id: string) => void;
  onChoose: (id: string) => void;
  onBack: () => void;
}) {
  const options = PHOTO_FILTERS.filter((f) => f.id === "normal" || filters.includes(f.id));
  const [picked, setPicked] = useState("normal");
  const pick = (id: string) => {
    setPicked(id);
    onPick(id);
  };
  return (
    <main className="flex h-full w-full flex-col bg-canvas px-24 pt-14 pb-[200px] text-graphite portrait:px-12">
      {/* Baris setinggi tombol Batal kiri atas (SessionRunner), kerangka layar kertas v4. */}
      <div className="h-[72px] shrink-0" />
      <h1 className="mt-14 text-[84px] leading-[1.02] font-semibold tracking-[-0.035em]">
        {copy.filter.title}
      </h1>
      <div className="grid flex-1 grid-cols-3 content-center gap-10 portrait:grid-cols-2">
        {options.map((f) => {
          const on = picked === f.id;
          return (
            <button
              key={f.id}
              type="button"
              data-testid="filter-card"
              aria-pressed={on}
              onClick={() => pick(f.id)}
              className={`relative flex flex-col gap-5 rounded-[40px] p-5 text-left transition-transform duration-150 active:scale-[0.98] ${on ? "bg-sage shadow-[inset_0_0_0_3px_var(--sage-deep)]" : "bg-surface shadow-soft"}`}
            >
              {on && (
                <span className="absolute top-8 right-8 z-10 grid size-14 place-items-center rounded-full bg-sage-deep text-white">
                  <Check size={30} strokeWidth={2.5} />
                </span>
              )}
              <img
                src={photoUrl}
                alt=""
                style={{ filter: f.css }}
                className="aspect-[3/2] w-full rounded-3xl object-cover"
              />
              <span className="px-3 pb-2 text-[40px] font-semibold tracking-[-0.015em]">
                {f.label}
              </span>
            </button>
          );
        })}
      </div>
      <div className="absolute right-10 bottom-[72px] flex items-center gap-5">
        <V4Button kind="secondary" onClick={onBack}>
          <ArrowLeft size={32} strokeWidth={2} />
          {copy.filter.back}
        </V4Button>
        <V4Button onClick={() => onChoose(picked)}>
          {copy.filter.next}
          <ArrowRight size={36} strokeWidth={2} />
        </V4Button>
      </div>
    </main>
  );
}
