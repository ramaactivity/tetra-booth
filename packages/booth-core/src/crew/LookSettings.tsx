import {
  DEFAULT_STICKER_STYLE,
  type Look,
  STICKER_CATS,
  STICKER_COLORS,
  STICKER_STYLES,
  stickerStyle,
} from "@tetra/shared";
import { useState } from "react";
import { copy } from "../copy";
import type { BoothEvent } from "../event";
import { LookLines, lookStore, newLook, registerLookFonts } from "../look";
import { Panel, ToggleRow } from "./parts";

const t = copy.crew.look;
const chip = (on: boolean) =>
  `h-14 rounded-full px-6 text-xl font-medium transition-transform duration-150 active:scale-[0.97] ${on ? "bg-sage-deep text-[#f6f7f3]" : "bg-surface text-graphite-2 shadow-[inset_0_0_0_2px_var(--hairline)]"}`;
const stepBtn =
  "pressable size-16 shrink-0 rounded-full border-2 border-hairline bg-surface text-3xl font-bold disabled:opacity-30";
const input =
  "h-16 min-w-0 flex-1 rounded-full border-2 border-hairline bg-surface px-5 text-xl font-semibold text-graphite outline-none placeholder:text-muted focus:shadow-[0_0_0_3px_var(--mint)]";

/**
 * Backstage → Tampilan layar awal (DECISIONS #361, gaya Mingle #360): chip jenis acara di atas, kartu polos berisi
 * nama acara dalam gaya itu (tanpa nama gaya, tanpa foto), lalu baris atas, teks, ukuran, warna. Tersimpan langsung di
 * laptop ini; layar awal memakainya saat mode crew ditutup.
 */
export function LookSettings({ event }: { event: BoothEvent }) {
  const [look, setLookState] = useState<Look | null>(() => lookStore.get(event.id));
  const [cat, setCat] = useState(() => stickerStyle(look?.style ?? DEFAULT_STICKER_STYLE).cat);
  registerLookFonts();
  const set = (next: Look | null) => {
    lookStore.set(event.id, next);
    setLookState(next);
  };
  const patch = (o: Partial<Look>) => look && set({ ...look, ...o });
  const ev = { name: event.name, tagline: event.tagline, date: event.date };

  return (
    <Panel
      title={t.title}
      hint={t.hint}
      testId="look-settings"
      className="col-span-2 portrait:col-span-1"
    >
      <ToggleRow
        testId="look-on"
        label={t.use}
        hint={t.useHint}
        on={!!look}
        onLabel={copy.crew.on}
        offLabel={copy.crew.off}
        onClick={() => set(look ? null : newLook(DEFAULT_STICKER_STYLE))}
      />
      {look && (
        <>
          {/* Pratinjau kolom kiri layar awal (skala ±0,34 dari 1920 px). */}
          <div className="rounded-[20px] border-2 border-hairline bg-[var(--canvas)] p-8">
            <LookLines ev={ev} look={look} k={(1.6 * 0.34 * look.size) / 100} width={760 * 0.34} />
          </div>

          <div className="flex flex-wrap gap-3">
            {STICKER_CATS.map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={cat === c}
                className={chip(cat === c)}
                onClick={() => setCat(c)}
              >
                {t.cats[c]}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-4 gap-4 portrait:grid-cols-2">
            {STICKER_STYLES.filter((s) => s.cat === cat).map((s) => {
              const on = look.style === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  data-testid="look-style"
                  aria-pressed={on}
                  aria-label={t.styleN((STICKER_STYLES.indexOf(s) % 4) + 1)}
                  onClick={() => patch({ style: s.id })}
                  className={`flex min-h-[150px] items-center rounded-[20px] border-2 p-5 text-left ${on ? "border-hairline bg-sage" : "border-hairline bg-surface"}`}
                >
                  <LookLines
                    ev={ev}
                    look={{ ...look, style: s.id, size: 100 }}
                    k={0.42}
                    width={240}
                  />
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span className="mr-2 text-xl font-bold">{t.top}</span>
            {(["tag", "date"] as const).map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={look.top === v}
                className={chip(look.top === v)}
                onClick={() => patch({ top: v })}
              >
                {t.topOpts[v]}
              </button>
            ))}
          </div>

          {(["tag", "name", "date"] as const).map((f) => {
            const onKey = `${f}On` as const;
            return (
              <div key={f} className="flex items-center gap-3">
                <span className="w-40 shrink-0 text-xl font-bold">{t.fields[f]}</span>
                <input
                  aria-label={t.fields[f]}
                  value={look[f]}
                  maxLength={80}
                  placeholder={t.placeholder(ev[f === "tag" ? "tagline" : f] ?? "")}
                  onChange={(e) => patch({ [f]: e.target.value })}
                  className={input}
                />
                <button
                  type="button"
                  aria-pressed={look[onKey]}
                  aria-label={t.show(t.fields[f])}
                  className={chip(look[onKey])}
                  onClick={() => patch({ [onKey]: !look[onKey] })}
                >
                  {look[onKey] ? t.shown : t.hidden}
                </button>
              </div>
            );
          })}

          <div className="flex flex-wrap items-center gap-8">
            <div className="flex items-center gap-3">
              <span className="mr-2 text-xl font-bold">{t.size}</span>
              <button
                type="button"
                aria-label={`${t.size} −`}
                className={stepBtn}
                disabled={look.size <= 60}
                onClick={() => patch({ size: Math.max(60, look.size - 10) })}
              >
                −
              </button>
              <span className="w-24 text-center text-3xl font-bold tabular-nums">{look.size}%</span>
              <button
                type="button"
                aria-label={`${t.size} +`}
                className={stepBtn}
                disabled={look.size >= 200}
                onClick={() => patch({ size: Math.min(200, look.size + 10) })}
              >
                +
              </button>
            </div>
            <div className="flex items-center gap-3">
              <span className="mr-2 text-xl font-bold">{t.color}</span>
              {(Object.keys(STICKER_COLORS) as Look["color"][]).map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-pressed={look.color === c}
                  aria-label={t.colors[c]}
                  onClick={() => patch({ color: c })}
                  style={{ background: STICKER_COLORS[c] }}
                  className={`size-14 rounded-full border-2 ${look.color === c ? "border-hairline shadow-[0_0_0_3px_var(--mint)]" : "border-hairline"}`}
                />
              ))}
            </div>
          </div>
        </>
      )}
    </Panel>
  );
}
