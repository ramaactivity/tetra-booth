import { files } from "@tetra/platform-capacitor";
import { QrCode } from "@tetra/ui";
import { ArrowLeft, Images, Printer, QrCode as QrIcon, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { MingleEvent } from "../bundle";
import { copy } from "../copy";
import { type PrintState, sessionPrint } from "../desk";
import {
  galleryPaths,
  listSessions,
  piecePath,
  printMore,
  type SessionManifest,
  sheetCount,
} from "../sessions";
import { Tri, usePortrait } from "../ui";
import { GUEST_BASE, Queued, Result, Stepper } from "./Result";

const t = copy.gallery;
type Shot = { m: SessionManifest; print: PrintState };

/** URL gambar per path file data aplikasi (server lokal Capacitor), di-cache: file sesi tidak berubah. */
const srcCache = new Map<string, Promise<string>>();
export const src = (path: string) => {
  const hit = srcCache.get(path);
  if (hit) return hit;
  const p = files.src(path);
  srcCache.set(path, p);
  return p;
};

export function Pic({ path, className = "" }: { path: string; className?: string }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    let live = true;
    void src(path).then((u) => live && setUrl(u));
    return () => {
      live = false;
    };
  }, [path]);
  return url ? <img src={url} alt="" draggable={false} className={className} /> : null;
}

/** Galeri ditinggal terbuka: kembali sendiri ke kamera, sama dengan Selesai otomatis layar hasil (60 dtk). */
const IDLE_MS = 60_000;

const WIB = { timeZone: "Asia/Jakarta" } as const;
const clock = (iso: string) =>
  new Date(iso).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", ...WIB });
const hourOf = (iso: string) => `${clock(iso).slice(0, 2)}.00`;

/**
 * Galeri seragam (#355, mockup `docs/design/galeri-v4/galeri-padu.html` G4/G5): satu galeri untuk tamu dan crew.
 * Grid sama besar 3 kolom, satu kartu per sesi = foto asli pertama; saklar jam melompat ke jam itu (tanpa
 * pengelompokan). Ketuk kartu = layar hasil versi galeri: foto asli, Foto | Cetakan, QR sesi, Cetak lagi tanpa batas.
 */
export function Gallery({
  event,
  print,
  publicUrl,
  maxPrints = 1,
  onBack,
  onPrinted,
}: {
  event: MingleEvent;
  /** Paket dengan cetak (#353): tanpa cetak = tanpa tombol Cetak lagi. */
  print: boolean;
  /** Galeri semua foto acara `/l/{slug}`; null = galeri publik belum aktif. */
  publicUrl: string | null;
  /** Mode Event: Cetak lagi memilih jumlah lembar − n + (pola galeri booth desktop); 1 = satu lembar per ketukan. */
  maxPrints?: number;
  onBack: () => void;
  /** Cetak diantrekan: App menyuruh meja cetak mengirim sekarang. */
  onPrinted: () => void;
}) {
  const [shots, setShots] = useState<Shot[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [qr, setQr] = useState(false);
  const [hour, setHour] = useState<string | null>(null);
  const grid = useRef<HTMLDivElement>(null);
  const back = useRef(onBack);
  back.current = onBack;
  useEffect(() => {
    let id = setTimeout(() => back.current(), IDLE_MS);
    const touch = () => {
      clearTimeout(id);
      id = setTimeout(() => back.current(), IDLE_MS);
    };
    window.addEventListener("pointerdown", touch);
    return () => {
      clearTimeout(id);
      window.removeEventListener("pointerdown", touch);
    };
  }, []);

  // Dibaca ulang tiap 5 dtk: sesi baru dan hasil cetak datang dari belakang layar.
  const load = useCallback(async () => {
    const list = (await listSessions(event.id)).filter((m) => !m.open && !m.test);
    setShots(await Promise.all(list.map(async (m) => ({ m, print: await sessionPrint(m) }))));
  }, [event.id]);
  useEffect(() => {
    void load();
    const id = setInterval(() => void load(), 5000);
    return () => clearInterval(id);
  }, [load]);

  const hours = useMemo(() => {
    const out: [string, number][] = [];
    for (const s of shots) {
      const h = hourOf(s.m.createdAt);
      const last = out.at(-1);
      if (last?.[0] === h) last[1]++;
      else out.push([h, 1]);
    }
    return out;
  }, [shots]);

  const jump = (h: string | null) => {
    setHour(h);
    const box = grid.current;
    const el = h ? box?.querySelector<HTMLElement>(`[data-hour="${h}"]`) : null;
    box?.scrollTo({ top: el ? el.offsetTop - box.offsetTop : 0, behavior: "smooth" });
  };

  const shot = shots.find((s) => s.m.id === open);
  if (shot)
    return (
      <Detail
        key={shot.m.id}
        shot={shot}
        event={event}
        print={print}
        max={maxPrints}
        onBack={() => setOpen(null)}
        onReprint={async (n) => {
          // Belum pernah dicetak = cetakan pertama (job = id sesi); sesudahnya tiap tekan = job cetak lagi baru.
          await printMore(shot.m, n);
          onPrinted();
          await load();
        }}
      />
    );

  const chip = (on: boolean) =>
    `flex h-12 items-center gap-2 rounded-full px-[18px] text-lg font-semibold transition-[background-color,box-shadow] duration-200 ${
      on ? "bg-surface text-graphite shadow-soft" : "text-graphite-2"
    }`;
  return (
    <section
      className="absolute inset-0 bg-canvas text-graphite tabular-nums"
      data-screen="gallery"
    >
      <div className="absolute top-10 right-10 left-10 flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="flex h-[72px] items-center gap-3 rounded-full bg-surface pr-7 pl-6 text-[22px] font-semibold shadow-soft transition-transform duration-150 ease-[var(--ease-soft)] active:scale-[0.97]"
        >
          <ArrowLeft size={24} />
          {t.back}
        </button>
        {publicUrl && (
          <button
            type="button"
            onClick={() => setQr(true)}
            className="flex h-[72px] items-center gap-3 rounded-full bg-graphite pr-8 pl-6 text-[22px] font-semibold text-[#f6f7f3] transition-transform duration-150 ease-[var(--ease-soft)] active:scale-[0.97]"
          >
            <QrIcon size={24} />
            {t.all}
          </button>
        )}
      </div>

      <div className="absolute top-[124px] right-10 left-10 flex h-[60px] items-center gap-5">
        <h1 className="min-w-0 truncate text-[40px] font-semibold tracking-[-0.04em]">
          {event.name}
        </h1>
        <span className="flex-none text-[22px] font-medium whitespace-nowrap text-graphite-2">
          {t.count(shots.length)}
        </span>
        <Tri className="flex-none portrait:hidden" />
        <span className="flex-1" />
        {hours.length > 1 && (
          <div className="flex flex-none gap-1 rounded-full bg-press p-1.5 portrait:absolute portrait:top-[76px] portrait:left-0">
            <button type="button" onClick={() => jump(null)} className={chip(hour === null)}>
              {t.allHours}
              <small className="text-lg font-medium text-graphite-2">{shots.length}</small>
            </button>
            {hours.slice(0, 4).map(([h, n]) => (
              <button key={h} type="button" onClick={() => jump(h)} className={chip(hour === h)}>
                {h}
                <small className="text-lg font-medium text-graphite-2">{n}</small>
              </button>
            ))}
          </div>
        )}
      </div>

      {shots.length === 0 ? (
        <p className="absolute top-[212px] right-10 bottom-10 left-10 grid portrait:top-[300px] place-items-center rounded-[32px] bg-surface text-xl font-medium text-graphite-2 shadow-soft">
          {t.empty}
        </p>
      ) : (
        <div
          ref={grid}
          className="absolute top-[212px] right-0 bottom-0 left-0 grid grid-cols-3 content-start gap-5 overflow-y-auto px-10 pb-10 portrait:top-[300px] portrait:grid-cols-2"
        >
          {shots.map((s, k) => {
            const h = hourOf(s.m.createdAt);
            const firstOfHour = k === 0 || hourOf(shots[k - 1]?.m.createdAt ?? "") !== h;
            return (
              <button
                key={s.m.id}
                type="button"
                data-hour={firstOfHour ? h : undefined}
                onClick={() => setOpen(s.m.id)}
                className="rounded-[26px] bg-surface p-2.5 text-left shadow-soft transition-transform duration-150 ease-[var(--ease-soft)] active:scale-[0.98]"
              >
                <span className="block aspect-[3/2] overflow-hidden rounded-[18px] bg-press portrait:aspect-[4/5]">
                  <Pic
                    path={galleryPaths(s.m).thumb}
                    className="size-full object-cover object-[50%_30%]"
                  />
                </span>
                <span className="flex items-center justify-between px-2 pt-2.5 pb-1">
                  <b className="text-2xl font-semibold">{clock(s.m.createdAt)}</b>
                  <span className="flex items-center gap-2 text-lg font-medium text-graphite-2">
                    <Images size={19} />
                    {t.photos(s.m.shots)}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      )}

      {qr && publicUrl && (
        <div className="absolute inset-0 grid place-items-center bg-graphite/55">
          <div className="grid w-[600px] justify-items-center gap-4 rounded-[40px] bg-surface px-10 pt-9 pb-8 text-center shadow-float">
            <b className="text-[32px] font-semibold tracking-[-0.03em]">{t.allTitle}</b>
            <p className="text-lg font-medium text-graphite-2">{t.allSub}</p>
            <QrCode url={publicUrl} size={300} />
            <button
              type="button"
              onClick={() => setQr(false)}
              className="mt-2 flex h-16 items-center gap-2.5 rounded-full bg-canvas pr-7 pl-6 text-lg font-semibold active:scale-[0.97]"
            >
              <X size={21} />
              {t.close}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

/** Sama dengan tombol Cetak layar hasil (#385): bergaris tepi, bukan blok abu yang tampak mati. */
const reprintCls =
  "flex h-[72px] items-center gap-3 rounded-full bg-surface px-8 text-[21px] font-semibold shadow-[inset_0_0_0_2px_var(--hairline)] transition-transform duration-150 ease-[var(--ease-soft)] active:scale-[0.97] disabled:opacity-50";

/** Detail sesi = layar hasil M13 tanpa hitung mundur & Ulang; panel kanan = QR sesi + Cetak lagi (#355). */
function Detail({
  shot,
  event,
  print,
  max,
  onBack,
  onReprint,
}: {
  shot: Shot;
  event: MingleEvent;
  print: boolean;
  max: number;
  onBack: () => void;
  onReprint: (copies: number) => Promise<void>;
}) {
  const [n, setN] = useState(1);
  const ask = (
    <div className="grid justify-items-center gap-3">
      <p className="text-xl font-semibold">
        {shot.m.print === "queued" ? t.howManyAgain : t.howMany}
      </p>
      <Stepper value={n} max={max} onChange={setN} />
    </div>
  );
  const [urls, setUrls] = useState<{ photos: string[]; piece: string } | null>(null);
  const [busy, setBusy] = useState(false);
  // Baru masuk antrean: tombol diganti tanda hijau sebentar supaya tidak ditekan berulang (tiap tekan = 1 lembar).
  const [queued, setQueued] = useState(false);
  useEffect(() => {
    if (!queued) return;
    const id = setTimeout(() => setQueued(false), 4000);
    return () => clearTimeout(id);
  }, [queued]);
  const reprint = () => {
    setBusy(true);
    void onReprint(n)
      .then(() => {
        setQueued(true);
        setN(1);
      })
      .finally(() => setBusy(false));
  };
  const portrait = usePortrait();
  useEffect(() => {
    let live = true;
    const p = galleryPaths(shot.m);
    void Promise.all([Promise.all(p.photos.map(src)), piecePath(shot.m.id).then(src)]).then(
      ([photos, piece]) => live && setUrls({ photos, piece }),
    );
    return () => {
      live = false;
    };
  }, [shot.m]);

  const p = shot.print;
  // Belum pernah dicetak = tanpa keterangan (dulu "Ambil di meja cetak" padahal belum ada yang dicetak).
  const status =
    queued || p.kind === "none"
      ? null
      : p.kind === "done"
        ? t.done(sheetCount(shot.m))
        : p.kind === "failed"
          ? t.failedSub(p.error)
          : p.kind === "sent"
            ? t.sent
            : t.waiting;
  if (!urls) return <section className="absolute inset-0 bg-canvas" />;
  return (
    <Result
      sessionId={shot.m.id}
      pieceUrl={urls.piece}
      layout={event.layout}
      photos={urls.photos}
      start={0}
      reveal
      panel={
        portrait ? (
          // M19: panel mendatar di bawah kotak foto — QR, keterangan + status cetak, Cetak lagi & kembali.
          <div className="absolute right-8 bottom-8 left-8 flex h-[188px] items-center gap-5 rounded-[32px] bg-surface py-[18px] pr-[18px] pl-[22px] shadow-soft">
            <QrCode url={`${GUEST_BASE}${shot.m.id}`} size={150} />
            <div className="grid min-w-0 flex-1 content-center gap-2">
              {print && max > 1 && !queued ? (
                ask
              ) : (
                <h1 className="text-[22px] leading-[1.25] font-semibold tracking-[-0.025em]">
                  {t.scanSession}
                </h1>
              )}
              {print && status && (
                <p
                  className={`text-base font-medium ${p.kind === "failed" ? "text-blush-deep" : "text-graphite-2"}`}
                >
                  {status}
                </p>
              )}
            </div>
            <div className="grid flex-none gap-2.5">
              {print &&
                (queued ? (
                  <Queued next={t.pickup} />
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={reprint}
                    data-testid="gallery-reprint"
                    className={reprintCls}
                  >
                    <Printer size={22} />
                    {shot.m.print === "queued" ? t.reprint : t.print}
                  </button>
                ))}
              <button
                type="button"
                onClick={onBack}
                className="flex h-14 items-center justify-center gap-2.5 rounded-full px-6 text-lg font-semibold shadow-[inset_0_0_0_2px_var(--hairline)] active:scale-[0.97]"
              >
                <ArrowLeft size={21} />
                {t.backGrid}
              </button>
            </div>
          </div>
        ) : (
          <div className="absolute top-8 right-8 bottom-8 left-[968px] flex flex-col items-center rounded-[32px] bg-surface px-6 pt-6 pb-6 text-center shadow-soft">
            <button
              type="button"
              onClick={onBack}
              className="flex h-14 items-center gap-2.5 self-start rounded-full pr-6 pl-5 text-lg font-semibold shadow-[inset_0_0_0_2px_var(--hairline)] active:scale-[0.97]"
            >
              <ArrowLeft size={21} />
              {t.backGrid}
            </button>
            <h1 className="mt-6 text-2xl leading-[1.25] font-semibold tracking-[-0.025em]">
              {t.scanSession}
            </h1>
            <div className="mt-4">
              <QrCode url={`${GUEST_BASE}${shot.m.id}`} size={196} />
            </div>
            {print && (
              <>
                <span className="mt-6 h-px w-full bg-hairline" />
                {max > 1 && !queued && <div className="mt-5">{ask}</div>}
                <div className="mt-6">
                  {queued ? (
                    <Queued next={t.pickup} />
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={reprint}
                      data-testid="gallery-reprint"
                      className={reprintCls}
                    >
                      <Printer size={22} />
                      {shot.m.print === "queued" ? t.reprint : t.print}
                    </button>
                  )}
                </div>
                {status && (
                  <p
                    className={`mt-3 text-base font-medium ${p.kind === "failed" ? "text-blush-deep" : "text-graphite-2"}`}
                  >
                    {status}
                  </p>
                )}
              </>
            )}
          </div>
        )
      }
    />
  );
}
