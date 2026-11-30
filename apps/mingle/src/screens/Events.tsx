import { kv } from "@tetra/platform-capacitor";
import type { BoothEventsResponse, PairResponse } from "@tetra/shared";
import { ArrowRight, CircleCheck, Printer, RefreshCw, WifiOff } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api";
import { downloadBundle, previewUrl, savedVersion } from "../bundle";
import { copy } from "../copy";
import { BottomBar, Disc, TopBar } from "../ui";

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
    <section className="absolute inset-0 bg-paper" data-screen="events">
      <TopBar step={1} device={device.name} />
      <Disc className="bg-sky" style={{ left: -120, bottom: -300, width: 520, height: 520 }} />
      <div className="absolute top-[108px] left-10 w-[528px]">
        <div className="flex items-baseline justify-between">
          <h1 className="text-[44px] leading-none font-extrabold tracking-[-0.04em]">{t.title}</h1>
          {events && (
            <span className="text-base font-semibold text-text-2">{t.count(events.length)}</span>
          )}
        </div>
        {events?.length === 0 && (
          <p className="mt-6 rounded-[18px] border-2 border-dashed border-ink bg-sky px-5 py-4 text-[17px] leading-[1.45] font-semibold text-text-3">
            {t.empty(device.name)}
          </p>
        )}
        <div
          className="-mr-3 mt-[22px] grid max-h-[496px] gap-3.5 overflow-y-auto overscroll-contain pr-3 pb-3"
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
                className={`grid h-[112px] grid-cols-[70px_1fr] items-center gap-[18px] rounded-[26px] border-[2.5px] border-ink pr-[22px] pl-4 text-left ${on ? "layered bg-mint-soft [--lx:7px] [--under:var(--mint)]" : "bg-white"}`}
              >
                <span
                  className={`grid h-[76px] content-center justify-items-center rounded-2xl border-2 border-ink leading-none ${on ? "bg-white" : "bg-paper"}`}
                >
                  <small className="text-xs font-extrabold text-text-2 uppercase">
                    {day(e.date, { weekday: "short" })}
                  </small>
                  <b className="my-0.5 text-[30px] font-extrabold tracking-[-0.03em]">
                    {day(e.date, { day: "numeric" })}
                  </b>
                  <small className="text-xs font-extrabold text-text-2 uppercase">
                    {day(e.date, { month: "short" })}
                  </small>
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[21px] font-extrabold tracking-[-0.02em]">
                    {e.name}
                  </span>
                  <span className="mt-0.5 block truncate text-[15px] font-medium text-text-2">
                    {[
                      e.location,
                      e.start &&
                        `${e.start.replace(":", ".")}${e.end ? `-${e.end.replace(":", ".")}` : ""}`,
                    ]
                      .filter(Boolean)
                      .join(". ")}
                  </span>
                  <span className="mt-[9px] flex items-center gap-[7px] text-[15px] font-bold">
                    {s.state === "ready" && (
                      <>
                        <CircleCheck size={18} strokeWidth={2.5} className="text-green" />
                        {t.ready}
                      </>
                    )}
                    {s.state === "downloading" && (
                      <>
                        {t.downloading}
                        <span className="ml-1 inline-block h-2.5 w-[110px] overflow-hidden rounded-full border-2 border-ink bg-white">
                          <i
                            className="block h-full bg-mint"
                            style={{ width: `${Math.round(s.p * 100)}%` }}
                          />
                        </span>
                        <span className="font-mono text-sm">{Math.round(s.p * 100)}%</span>
                      </>
                    )}
                    {s.state === "missing" && (
                      <>
                        <WifiOff size={18} strokeWidth={2.5} />
                        {t.missing}
                      </>
                    )}
                    {s.state === "failed" && <span className="text-coral-strong">{t.failed}</span>}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
      {cur && (
        <div className="absolute top-[108px] left-[608px] w-[632px]">
          <div className="text-[34px] leading-[1.05] font-extrabold tracking-[-0.035em]">
            {cur.name}
          </div>
          <div className="mt-1 text-base font-medium text-text-2">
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
          </div>
          <div className="layered relative mt-[18px] grid aspect-[3/2] place-items-center overflow-hidden rounded-md border-[2.5px] border-ink bg-white [--lx:10px]">
            {preview ? (
              <img src={preview} alt="" className="absolute inset-0 size-full object-contain" />
            ) : (
              <span className="text-base font-semibold text-text-2">{t.previewWait}</span>
            )}
          </div>
        </div>
      )}
      <BottomBar>
        <button
          type="button"
          onClick={() => void refresh()}
          className="layered flex h-16 items-center gap-3 rounded-[20px] border-[2.5px] border-ink bg-white px-6 text-[19px] font-extrabold [--lx:6px]"
        >
          <RefreshCw size={20} strokeWidth={2.5} />
          {t.reload}
        </button>
        <button
          type="button"
          onClick={onDesk}
          data-testid="open-desk"
          className={`flex h-16 items-center gap-3 rounded-[20px] border-[2.5px] border-ink px-6 text-[19px] font-extrabold ${desk ? "bg-mint-soft" : "border-dashed bg-white"}`}
        >
          <Printer size={20} strokeWidth={2.5} />
          {t.desk(desk)}
        </button>
        <button
          type="button"
          disabled={!ready || !cur}
          onClick={() => cur && onUse(cur)}
          className={`flex h-[72px] items-center gap-3 rounded-[22px] border-[2.5px] border-ink pr-4 pl-[30px] text-[22px] font-extrabold ${ready ? "layered bg-butter [--lx:7px]" : "border-dashed bg-neutral text-muted"}`}
        >
          {t.use}
          <span className="grid size-[46px] place-items-center rounded-full border-[2.5px] border-ink bg-mint text-ink">
            <ArrowRight size={24} strokeWidth={2.5} />
          </span>
        </button>
      </BottomBar>
      {offline && (
        <span className="sr-only" role="status">
          {copy.pair.errors.offline}
        </span>
      )}
    </section>
  );
}
