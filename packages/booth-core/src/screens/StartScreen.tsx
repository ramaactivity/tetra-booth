import { type EventBundle, type LayoutSpec, paperLabel } from "@tetra/shared";
import { dateVars } from "@tetra/template-engine";
import {
  ArrowLeft,
  ArrowRight,
  ExternalLink,
  Heart,
  Pencil,
  QrCode,
  RefreshCw,
  TriangleAlert,
} from "lucide-react";
import { useState } from "react";
import { copy } from "../copy";
import { errText } from "../errors";
import { DEFAULT_EVENT } from "../event";
import { LogoV4, V4Button } from "../v4";
import { DesignThumb } from "./DesignThumb";

type Mode = "event" | "photobox";
type Row = Pick<EventBundle, "id" | "name" | "date" | "layout" | "designs" | "photobox" | "info">;
const t = copy.start;

type Sort = "newest" | "soonest" | "name";
const iso = (b: Row) => (b.date ? dateVars(b.date).date_iso : "");
/** Urutan daftar event (#242): bawaan acara terbaru di atas; event default bawaan selalu paling bawah. */
const sorted = (rows: Row[], sort: Sort, today: string) =>
  [...rows].sort((a, b) => {
    if (a.id === "local" || b.id === "local") return a.id === "local" ? 1 : -1;
    if (sort === "name") return a.name.localeCompare(b.name, "id");
    const x = iso(a);
    const y = iso(b);
    if (!x || !y) return x ? -1 : y ? 1 : 0;
    if (sort === "newest") return y.localeCompare(x);
    // Terdekat: yang akan datang paling dekat dulu, lalu yang sudah lewat (terbaru dulu).
    const ax = x >= today;
    const by = y >= today;
    return ax !== by ? (ax ? -1 : 1) : ax ? x.localeCompare(y) : y.localeCompare(x);
  });
/** Layout desain event yang punya gambar (overlay/latar dari klien); kosong = belum ada desain. */
const layoutsOf = (b: Row): LayoutSpec[] =>
  b.photobox
    ? b.photobox.layouts.map((l) => l.layout)
    : b.designs
      ? b.designs.map((d) => d.layout)
      : [b.layout];
const hasArt = (l: LayoutSpec) => !!(l.overlay?.assetId || l.background?.assetId);

/** Urutan persiapan crew; `at` = langkah yang sedang dikerjakan di layar ini. */
function SetupSteps({ at }: { at: number }) {
  return (
    <ol className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[24px] font-medium">
      {t.steps.map((label, i) => (
        <li key={label} className="flex items-center gap-4">
          {i > 0 && <span className="h-0.5 w-10 rounded-full bg-hairline" />}
          <span
            className={`grid size-11 place-items-center rounded-full text-[20px] tabular-nums ${i === at ? "bg-graphite text-[#f6f7f3]" : i < at ? "bg-sage" : "bg-press text-graphite-2"}`}
          >
            {i + 1}
          </span>
          <span className={i === at ? "" : "text-graphite-2"}>{label}</span>
        </li>
      ))}
    </ol>
  );
}

/**
 * Layar awal (DECISIONS #86): pilih mode dulu (Event / Photobox), lalu event dengan mode itu.
 * Muncul saat app dibuka manual dan dari mode crew → Ganti Event.
 */
export function StartScreen({
  bundles,
  activeId,
  onPick,
  onSync,
  onCrew,
  onAdmin,
  onEditEvent,
  crewLabel = t.crew,
}: {
  bundles: EventBundle[];
  activeId: string;
  onPick: (id: string) => void;
  /** Ada = booth sudah dipasangkan & crew sudah masuk: tombol Ambil event terbaru. */
  onSync?: () => Promise<number>;
  /** Buka mode crew (PIN) dari layar awal. */
  onCrew: () => void;
  /** Ada = mode crew: tombol Edit per event cloud, buka pengaturan event itu di admin (browser). */
  onEditEvent?: (id: string) => void;
  /** Buka dashboard admin di browser (di luar mode crew: minta PIN dulu). */
  onAdmin?: () => void;
  /** Label tautan ke mode crew (dari mode crew: "Kembali ke Mode Crew"). */
  crewLabel?: string;
}) {
  const [mode, setMode] = useState<Mode | null>(null);
  const [sort, setSort] = useState<Sort>("newest");
  const today = new Date().toISOString().slice(0, 10);
  const [note, setNote] = useState<string>();
  const of = (m: Mode) => bundles.filter((b) => (b.mode ?? "event") === m);
  // Event default (lokal) hanya untuk mode event.
  const list: Row[] =
    mode === "event"
      ? [
          { id: "local", name: copy.crew.defaultEvent, date: "", layout: DEFAULT_EVENT.layout },
          ...of("event"),
        ]
      : of("photobox");
  const empty = !!mode && !of(mode).length;

  const sync = async () => {
    if (!onSync) return;
    setNote(copy.crew.syncing);
    try {
      setNote(copy.crew.synced(await onSync()));
    } catch (e) {
      setNote(errText(e));
    }
  };

  return (
    <main className="flex h-full w-full flex-col gap-10 bg-canvas px-10 pt-14 pb-10 text-graphite portrait:px-8">
      <header className="flex items-center justify-between gap-6">
        <LogoV4 />
        <div className="flex items-center gap-4">
          {onAdmin && (
            <V4Button kind="secondary" small onClick={onAdmin}>
              <ExternalLink size={24} strokeWidth={2} />
              {t.admin}
            </V4Button>
          )}
          {/* Tombol jelas (masukan Rama 9 Okt), bukan tautan teks. */}
          <V4Button
            data-testid="to-crew"
            className="h-[72px]! pr-[30px]! pl-6! text-[24px]!"
            onClick={onCrew}
          >
            <ArrowLeft size={26} strokeWidth={2} />
            {crewLabel}
          </V4Button>
        </div>
      </header>
      <SetupSteps at={mode ? 1 : 0} />

      {!mode ? (
        <section className="flex flex-1 flex-col justify-center gap-10">
          <div>
            <h1 className="text-[56px] leading-[1.08] font-semibold tracking-[-0.025em]">
              {t.title}
            </h1>
            <p className="mt-3 text-[32px] text-graphite-2">{t.sub}</p>
          </div>
          <div className="grid grid-cols-2 gap-8 portrait:grid-cols-1">
            {(
              [
                ["event", Heart, "var(--sage)"],
                ["photobox", QrCode, "var(--cream)"],
              ] as const
            ).map(([m, Icon, fill]) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className="flex min-h-[320px] flex-col justify-between gap-6 rounded-[40px] bg-surface p-10 text-left shadow-soft transition-transform duration-150 ease-[var(--ease-soft)] active:scale-[0.98]"
              >
                <span
                  className="grid size-20 place-items-center rounded-full"
                  style={{ background: fill }}
                >
                  <Icon size={36} strokeWidth={2} />
                </span>
                <span>
                  <span className="block text-[40px] leading-tight font-semibold tracking-[-0.015em]">
                    {t.mode[m]}
                  </span>
                  <span className="mt-2 block text-[24px] text-graphite-2">{t.modeWhen[m]}</span>
                  <span className="mt-3 block text-[24px] font-medium">{t.modeNext[m]}</span>
                </span>
                <span className="flex items-center justify-between text-[24px] font-medium text-graphite-2">
                  {t.count(of(m).length + (m === "event" ? 1 : 0))}
                  <ArrowRight size={28} strokeWidth={2.5} />
                </span>
              </button>
            ))}
          </div>
        </section>
      ) : (
        <section className="flex min-h-0 flex-1 flex-col gap-6">
          <div className="flex items-end justify-between gap-6">
            <div>
              <V4Button kind="secondary" small onClick={() => setMode(null)}>
                <ArrowLeft size={26} strokeWidth={2} /> {t.back}
              </V4Button>
              <h1 className="mt-6 text-[56px] leading-[1.08] font-semibold tracking-[-0.025em]">
                {t.mode[mode]} · {t.pickEvent}
              </h1>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-4">
              <fieldset
                aria-label={t.sortLabel}
                className="m-0 flex min-w-0 gap-1 rounded-full border-0 bg-press p-1.5"
              >
                {(["newest", "soonest", "name"] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={sort === k}
                    onClick={() => setSort(k)}
                    className={`h-[60px] rounded-full px-6 text-[24px] font-medium transition-transform duration-150 active:scale-[0.97] ${sort === k ? "bg-surface text-graphite shadow-soft" : "text-graphite-2"}`}
                  >
                    {t.sort[k]}
                  </button>
                ))}
              </fieldset>
              {onSync && (
                <V4Button kind="secondary" small onClick={sync}>
                  <RefreshCw size={24} strokeWidth={2} /> {copy.crew.syncEvents}
                </V4Button>
              )}
            </div>
          </div>
          {note && <p className="text-[24px] font-medium text-graphite-2">{note}</p>}
          <div className="flex min-h-0 flex-col gap-5 overflow-y-auto pb-2">
            <ul className="grid grid-cols-2 gap-5 portrait:grid-cols-1">
              {sorted(list, sort, today).map((b) => {
                const local = b.id === "local";
                const layouts = layoutsOf(b);
                const art = layouts.filter(hasArt).length;
                const active = b.id === activeId;
                const d = iso(b);
                return (
                  <li
                    key={b.id}
                    data-testid={`event-${b.id}`}
                    className={`relative rounded-[32px] shadow-soft ${active ? "bg-sage" : "bg-surface"}`}
                  >
                    <button
                      type="button"
                      onClick={() => onPick(b.id)}
                      className="flex w-full items-stretch gap-6 p-5 pr-6 text-left"
                    >
                      <span
                        aria-hidden
                        className={`flex h-[210px] w-[160px] shrink-0 items-center justify-center rounded-[20px] p-3 ${active ? "bg-sage-2" : "bg-press"}`}
                      >
                        <span className="block h-full max-w-full overflow-hidden rounded-[6px] shadow-float">
                          <DesignThumb eventId={b.id} layout={b.layout} />
                        </span>
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col gap-2.5 py-1">
                        {active && (
                          <span className="self-start rounded-full bg-surface px-3.5 py-1 text-[18px] font-semibold text-sage-deep">
                            {t.active}
                          </span>
                        )}
                        <span className="line-clamp-2 text-[32px] leading-tight font-semibold tracking-[-0.015em]">
                          {b.name}
                        </span>
                        {b.date && (
                          <span className="text-[24px] text-graphite-2 tabular-nums">
                            {b.date}
                            {d && d >= today && d === today ? ` · ${t.today}` : ""}
                          </span>
                        )}
                        <span className="mt-auto flex flex-wrap gap-2">
                          {b.info?.unit && (
                            <span
                              data-testid={`unit-${b.id}`}
                              className="rounded-full bg-cream px-3.5 py-1 text-[18px] font-semibold"
                            >
                              {t.unit(b.info.unit)}
                            </span>
                          )}
                          <span className="rounded-full bg-press px-3.5 py-1 text-[18px] font-medium">
                            {paperLabel(b.layout.paper, b.layout.canvas)}
                          </span>
                          {local ? (
                            <span className="rounded-full bg-press px-3.5 py-1 text-[18px] font-medium">
                              {t.defaultDesign}
                            </span>
                          ) : art ? (
                            <span className="rounded-full bg-sage-2 px-3.5 py-1 text-[18px] font-medium">
                              {b.photobox ? t.layouts(layouts.length) : t.designs(layouts.length)}
                            </span>
                          ) : (
                            <span
                              data-testid={`no-design-${b.id}`}
                              className="flex items-center gap-1.5 rounded-full bg-blush-soft px-3.5 py-1 text-[18px] font-semibold text-blush-deep"
                            >
                              <TriangleAlert size={18} strokeWidth={2} />
                              {t.noDesign}
                            </span>
                          )}
                        </span>
                      </span>
                    </button>
                    {onEditEvent && !local && (
                      <button
                        type="button"
                        data-testid={`edit-${b.id}`}
                        onClick={() => onEditEvent(b.id)}
                        className="absolute top-4 right-4 flex h-12 items-center gap-1.5 rounded-full bg-surface px-4 text-[20px] font-medium shadow-[inset_0_0_0_2px_var(--hairline)] transition-transform duration-150 active:scale-[0.97]"
                      >
                        <Pencil size={18} strokeWidth={2} />
                        {t.edit}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
            {onEditEvent && list.some((b) => b.id !== "local") && (
              <p className="text-[24px] text-graphite-2">{t.editHint}</p>
            )}
            {empty ? (
              <p className="rounded-[32px] bg-press px-8 py-8 text-[24px] text-graphite-2">
                {t.empty}
                {!onSync && (
                  <span className="mt-2 block font-medium text-graphite">{t.emptyCrew}</span>
                )}
              </p>
            ) : (
              onSync && <p className="text-[24px] text-graphite-2">{t.missingHint}</p>
            )}
          </div>
        </section>
      )}
    </main>
  );
}
