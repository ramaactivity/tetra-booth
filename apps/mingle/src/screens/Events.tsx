import { kv } from "@tetra/platform-capacitor";
import type { BoothEventsResponse, PairResponse } from "@tetra/shared";
import { ArrowRight, CircleCheck, Printer, RefreshCw, WifiOff } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api";
import { downloadBundle, previewUrl, savedVersion } from "../bundle";
import { copy } from "../copy";
import { Btn, TopBar } from "../ui";

const t = copy.events;
type Ev = BoothEventsResponse["events"][number];
/** Status unduhan bundle per acara. */
type Dl =
  | { state: "ready" }
  | { state: "downloading"; p: number }
  | { state: "missing" }
  | { state: "failed" };

const day = (iso: string | undefined, opt: Intl.DateTimeFormatOptions) =>
  iso ? new Date(`${iso}T00:00:00Z`).toLocaleDateString("id-ID", { timeZone: "UTC", ...opt }) : "";

/** M02: pilih acara yang ditugaskan; frame diunduh ke tablet supaya acara jalan tanpa internet. */
export function Events({
  device,
  desk,
  onDesk,
  onUse,
}: {
  device: PairResponse;
  /** Nama meja cetak terpasang (MG5); null = belum. */
  desk: string | null;
  onDesk: () => void;
  onUse: (e: Ev) => void;
}) {
  const [events, setEvents] = useState<Ev[] | null>(null);
  const [dl, setDl] = useState<Record<string, Dl>>({});
  const [sel, setSel] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const running = useRef(false);

  const refresh = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    // Daftar terakhir dulu (offline), lalu yang terbaru dari server.
    let list: Ev[] = JSON.parse((await kv.get("events")) ?? "[]");
    try {
      list = (await api.events(device.token)).events;
      await kv.set("events", JSON.stringify(list));
      setOffline(false);
    } catch {
      setOffline(true);
    }
    // Hari ini & yang akan datang dulu (terdekat di atas), acara yang sudah lewat di bawah (terbaru dulu).
    const today = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10); // WIB
    const past = (e: Ev) => (e.date ?? "") < today;
    list.sort((a, b) =>
      past(a) !== past(b)
        ? Number(past(a)) - Number(past(b))
        : past(a)
          ? (b.date ?? "").localeCompare(a.date ?? "")
          : (a.date ?? "").localeCompare(b.date ?? ""),
    );
    setEvents(list);
    setSel((s) => s ?? list[0]?.id ?? null);
    const status: Record<string, Dl> = {};
    for (const e of list)
      status[e.id] =
        (await savedVersion(e.id)) === e.bundleVersion ? { state: "ready" } : { state: "missing" };
    setDl({ ...status });
    for (const e of list) {
      if (status[e.id]?.state === "ready") continue;
      try {
        setDl((d) => ({ ...d, [e.id]: { state: "downloading", p: 0 } }));
        await downloadBundle(device.token, e.id, (p) =>
          setDl((d) => ({ ...d, [e.id]: { state: "downloading", p } })),
        );
        setDl((d) => ({ ...d, [e.id]: { state: "ready" } }));
      } catch {
        setDl((d) => ({ ...d, [e.id]: { state: "failed" } }));
      }
    }
    running.current = false;
  }, [device.token]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const ready = sel ? dl[sel]?.state === "ready" : false;
  useEffect(() => {
    if (!sel || !ready) return setPreview(null);
    let url: string | null = null;
    let live = true;
    previewUrl(sel).then(
      (u) => {
        url = u;
        if (live) setPreview(u);
        else URL.revokeObjectURL(u);
      },
      () => live && setPreview(null),
    );
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [sel, ready]);

  const cur = events?.find((e) => e.id === sel);
  return (
    <section className="absolute inset-0 bg-canvas text-graphite tabular-nums" data-screen="events">
      <TopBar step={1} />
      <div className="absolute top-[104px] left-10 w-[560px]">
        <div className="flex items-baseline justify-between px-1">
          <h1 className="text-[42px] leading-[1.04] font-semibold tracking-[-0.042em]">
            {t.title}
          </h1>
          {events && (
            <span className="text-[15px] font-medium text-graphite-2">
              {t.count(events.length)}
            </span>
          )}
        </div>
        {events?.length === 0 && (
          <p className="mt-6 rounded-[30px] bg-surface px-6 py-5 text-base leading-[1.45] font-medium text-graphite-2 shadow-soft">
            {t.empty(device.name)}
          </p>
        )}
        <div
          className="-mx-4 mt-[18px] grid max-h-[500px] gap-3 overflow-y-auto overscroll-contain px-4 pt-1 pb-5"
          role="listbox"
          aria-label={t.title}
        >
          {events?.map((e) => {
            const s = dl[e.id] ?? { state: "missing" };
            const on = e.id === sel;
            return (
              <button
                key={e.id}
                type="button"
                role="option"
                aria-selected={on}
                onClick={() => setSel(e.id)}
                className={`grid h-[114px] shrink-0 grid-cols-[72px_minmax(0,1fr)] items-center gap-[18px] rounded-[30px] pr-[22px] pl-[18px] text-left transition-transform duration-150 ease-[var(--ease-soft)] active:scale-[0.98] ${on ? "bg-sage shadow-[inset_0_0_0_2.5px_var(--sage-deep)]" : "bg-surface shadow-soft"}`}
              >
                <span
                  className={`grid h-20 content-center justify-items-center rounded-[20px] leading-none ${on ? "bg-surface" : "bg-canvas"}`}
                >
                  <small className="text-[13px] font-semibold text-graphite-2">
                    {day(e.date, { weekday: "short" })}
                  </small>
                  <b className="mt-[3px] mb-0.5 text-[30px] font-semibold tracking-[-0.04em]">
                    {day(e.date, { day: "numeric" })}
                  </b>
                  <small className="text-[13px] font-semibold text-graphite-2">
                    {day(e.date, { month: "short" })}
                  </small>
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[21px] font-semibold tracking-[-0.025em]">
                    {e.name}
                  </span>
                  <span
                    className={`mt-0.5 block truncate text-[15px] font-medium ${on ? "text-[#4a5a51]" : "text-graphite-2"}`}
                  >
                    {[
                      e.location,
                      e.start &&
                        `${e.start.replace(":", ".")}${e.end ? `-${e.end.replace(":", ".")}` : ""}`,
                    ]
                      .filter(Boolean)
                      .join(". ")}
                  </span>
                  <span className="mt-[9px] flex items-center gap-2 text-[15px] font-semibold">
                    {s.state === "ready" && (
                      <>
                        <CircleCheck size={18} className="text-sage-deep" />
                        {t.ready}
                      </>
                    )}
                    {s.state === "downloading" && (
                      <>
                        {t.downloading}
                        <span className="ml-1 inline-block h-1.5 w-[120px] overflow-hidden rounded-full bg-[#eaece6]">
                          <i
                            className="block h-full rounded-full bg-sage-deep"
                            style={{ width: `${Math.round(s.p * 100)}%` }}
                          />
                        </span>
                        <span className="font-medium text-graphite-2">
                          {Math.round(s.p * 100)}%
                        </span>
                      </>
                    )}
                    {s.state === "missing" && (
                      <span className="flex items-center gap-2 text-graphite-2">
                        <WifiOff size={18} />
                        {t.missing}
                      </span>
                    )}
                    {s.state === "failed" && <span className="text-blush-deep">{t.failed}</span>}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
      <div className="absolute bottom-8 left-10 flex items-center gap-[18px]">
        <Btn icon={<RefreshCw size={21} />} onClick={() => void refresh()}>
          {t.reload}
        </Btn>
        <p className="flex max-w-[300px] items-center gap-2 text-[15px] leading-[1.4] font-medium text-graphite-2">
          <WifiOff size={18} className="shrink-0" />
          {t.offlineNote}
        </p>
      </div>
      <div className="absolute top-[88px] right-8 bottom-8 left-[632px] flex flex-col rounded-[44px] bg-sage px-8 pt-[30px] pb-6">
        {cur && (
          <>
            <div className="min-w-0">
              <b className="block truncate text-[30px] leading-[1.05] font-semibold tracking-[-0.035em]">
                {cur.name}
              </b>
              <small className="mt-1.5 block text-[15px] font-medium text-[#4a5a51]">
                {cur.date
                  ? t.detail(
                      day(cur.date, {
                        weekday: "long",
                        day: "numeric",
                        month: "long",
                        year: "numeric",
                      }),
                    )
                  : t.detailNoDate}
              </small>
            </div>
            <div className="grid min-h-0 flex-1 place-items-center py-4">
              {preview ? (
                <img
                  src={preview}
                  alt=""
                  className="max-h-[400px] max-w-[500px] rounded-md bg-print shadow-float"
                />
              ) : (
                <span className="text-base font-medium text-[#4a5a51]">{t.previewWait}</span>
              )}
            </div>
          </>
        )}
        <div className="mt-auto flex items-center justify-between gap-4">
          <Btn
            icon={<Printer size={21} className="shrink-0" />}
            onClick={onDesk}
            data-testid="open-desk"
            className="min-w-0"
          >
            <span className="truncate">{t.desk(desk)}</span>
          </Btn>
          <Btn
            primary
            className="shrink-0"
            knob={<ArrowRight size={22} />}
            disabled={!ready || !cur}
            onClick={() => cur && onUse(cur)}
          >
            {t.use}
          </Btn>
        </div>
      </div>
      {offline && (
        <span className="sr-only" role="status">
          {copy.pair.errors.offline}
        </span>
      )}
    </section>
  );
}
