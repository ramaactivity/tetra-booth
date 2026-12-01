import { printPaper } from "@tetra/shared";
import { ArrowLeft, Images, QrCode as QrCodeIcon } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { copy } from "../copy";
import { errText } from "../errors";
import type { BoothEvent } from "../event";
import { encode } from "../finalize";
import { GalleryQr } from "../GalleryQr";
import {
  clock,
  decodeWidth,
  GALLERY_IDLE_MS,
  GALLERY_PAGE,
  hourCursor,
  hourLabel,
  nextCursor,
} from "../gallery";
import { usePlatform } from "../PlatformContext";
import type { BoothStorage, SessionPiece } from "../platform";
import type { Photo } from "../session";
import { Tri, V4Button } from "../v4";
import { Hasil } from "./Hasil";

const t = copy.gallery;
type Thumb = { url: string; photo: boolean };
type PrintState = { jobId: string; copies: number; state: "pending" | "done" | "failed" };

/** Lebar foto di kartu (px kanvas 1920, grid 4 kolom), dasar ukuran decode thumbnail. */
const CARD_IMG_W = 420;
/** Lembar maks. sekali tekan Cetak lagi (= batas `copies` IPC). Cetak ulang per sesi tidak dibatasi (1 Des). */
const MAX_PER_PRESS = 10;

/**
 * Thumbnail tajam (#145): decode penuh sekali, lalu perkecil (resizeQuality high) ke ukuran tampil; file kecil
 * tidak diperbesar. JPEG 0.92 sebagai object URL supaya memori tetap kecil.
 */
async function sharpThumb(
  storage: BoothStorage,
  path: string,
  cssW: number,
  scale: number,
  dpr: number,
): Promise<string> {
  const full = await createImageBitmap(new Blob([await storage.readFile(path)]));
  let bmp = full;
  try {
    const w = decodeWidth(cssW, scale, dpr, full.width);
    if (w < full.width)
      bmp = await createImageBitmap(full, {
        resizeWidth: w,
        resizeHeight: Math.round((full.height * w) / full.width),
        resizeQuality: "high",
      });
    const jpeg = await encode(bmp, bmp.width, bmp.height, 0.92);
    return URL.createObjectURL(new Blob([jpeg], { type: "image/jpeg" }));
  } finally {
    if (bmp !== full) bmp.close();
    full.close();
  }
}

/**
 * Galeri (#145, mode event; seragam booth & Mingle 1 Des, mockup docs/design/galeri-v4/galeri-padu G1/G2): satu
 * galeri untuk tamu & crew. Grid sama besar 4 kolom, satu kartu per sesi = foto asli pertama sesi; judul = nama
 * acara; saklar jam = loncat ke jam itu. Ketuk kartu = layar hasil versi galeri (QR sesi + Cetak lagi tanpa batas).
 * Tanpa sentuhan 60 dtk → layar awal.
 */
export function Gallery({
  event,
  guestBaseUrl,
  at,
  onClose,
}: {
  event: BoothEvent;
  guestBaseUrl: string;
  /** Dibuka dari kartu di layar awal: langsung detail sesi ini. */
  at?: SessionPiece | undefined;
  onClose: () => void;
}) {
  const p = usePlatform();
  const [showQr, setShowQr] = useState(false);
  const publicUrl = event.slug && event.publicGallery ? `${guestBaseUrl}/l/${event.slug}` : null;
  const root = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const [list, setList] = useState<SessionPiece[]>(at ? [at] : []);
  const [meta, setMeta] = useState<{ total: number; hours: { hour: string; n: number }[] }>({
    total: 0,
    hours: [],
  });
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [thumbs, setThumbs] = useState<Record<string, Thumb>>({});
  const [open, setOpen] = useState<string | null>(at?.sessionId ?? null);
  const [chip, setChip] = useState<string | null>(null);
  const urls = useRef<string[]>([]);
  const busy = useRef(false);

  // Kembali ke layar awal kalau tidak disentuh (cadangan; tombol kembali selalu ada).
  const close = useRef(onClose);
  close.current = onClose;
  const idle = useRef<ReturnType<typeof setTimeout>>(undefined);
  const touch = useCallback(() => {
    clearTimeout(idle.current);
    idle.current = setTimeout(() => close.current(), GALLERY_IDLE_MS);
  }, []);
  useEffect(() => {
    touch();
    return () => clearTimeout(idle.current);
  }, [touch]);

  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      for (const u of urls.current) URL.revokeObjectURL(u);
    };
  }, []);

  /** Muat satu halaman; `replace` = mulai daftar baru dari kursor (saklar jam). */
  const load = useCallback(
    async (before: string | undefined, replace: boolean) => {
      if (busy.current) return;
      busy.current = true;
      setLoading(true);
      try {
        const page = await p.events.recentPieces(event.id, GALLERY_PAGE, before);
        setMeta({ total: page.total, hours: page.hours });
        setCursor(nextCursor(page.pieces, GALLERY_PAGE));
        setList((prev) => {
          const base = replace ? [] : prev;
          const seen = new Set(base.map((x) => x.sessionId));
          return [...base, ...page.pieces.filter((x) => !seen.has(x.sessionId))];
        });
      } catch (e) {
        console.warn(`[gallery] gagal memuat: ${errText(e)}`);
      } finally {
        busy.current = false;
        setLoading(false);
      }
    },
    [p, event.id],
  );
  useEffect(() => {
    void load(undefined, true);
  }, [load]);

  // Thumbnail = foto asli pertama sesi (sesi lama tanpa file asli: potongan desain), ukuran = piksel layar × 2.
  // Cache per sesi selama galeri terbuka; dilepas semua saat galeri ditutup.
  const requested = useRef(new Set<string>());
  useEffect(() => {
    const el = root.current;
    const scale = el?.offsetWidth ? el.getBoundingClientRect().width / el.offsetWidth : 1;
    for (const x of list) {
      if (requested.current.has(x.sessionId)) continue;
      requested.current.add(x.sessionId);
      const photo = x.photos[0];
      sharpThumb(p.storage, photo ?? x.path, CARD_IMG_W, scale, window.devicePixelRatio || 1).then(
        (url) => {
          if (!alive.current) return URL.revokeObjectURL(url);
          urls.current.push(url);
          setThumbs((m) => ({ ...m, [x.sessionId]: { url, photo: !!photo } }));
        },
        (e: unknown) => console.warn(`[gallery] thumb ${x.sessionId}: ${errText(e)}`),
      );
    }
  }, [list, p]);

  // Gulir ke bawah → halaman berikutnya.
  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const s = sentinel.current;
    if (!s || !cursor) return;
    const io = new IntersectionObserver(
      (e) => {
        if (e.some((x) => x.isIntersecting)) void load(cursor, false);
      },
      { root: scroller.current, rootMargin: "600px" },
    );
    io.observe(s);
    return () => io.disconnect();
  }, [cursor, load]);

  const jump = (hour: string | null) => {
    setChip(hour);
    scroller.current?.scrollTo({ top: 0 });
    void load(hour === null ? undefined : hourCursor(hour), true);
  };

  const current = open ? list.find((x) => x.sessionId === open) : undefined;

  return (
    <div
      ref={root}
      className="relative h-full w-full overflow-hidden bg-canvas text-graphite"
      onPointerDownCapture={touch}
      onWheelCapture={touch}
    >
      <main inert={current !== undefined} className="flex h-full w-full flex-col">
        <header className="flex shrink-0 flex-col gap-6 px-10 pt-10 pb-8">
          <div className="flex items-center justify-between gap-6">
            <V4Button kind="secondary" small onClick={onClose}>
              <ArrowLeft size={26} strokeWidth={2} />
              {t.home}
            </V4Button>
            {/* Galeri online acara (#240): hanya galeri publik, jadi galeri klien tidak terbuka ke tamu. Offline pun QR tampil. */}
            {publicUrl && (
              <V4Button
                className="h-[72px]! pr-[30px]! pl-6! text-[24px]!"
                onClick={() => setShowQr(true)}
              >
                <QrCodeIcon size={26} strokeWidth={2} />
                {copy.galleryQr.guestButton}
              </V4Button>
            )}
          </div>
          <div className="flex items-center justify-between gap-10">
            <div className="flex min-w-0 items-baseline gap-5">
              <h1 className="truncate text-[56px] leading-[1.1] font-semibold tracking-[-0.025em]">
                {event.name}
              </h1>
              <p className="shrink-0 text-[32px] text-graphite-2">
                {meta.total > 0 && (
                  <span className="tabular-nums">{t.sessions(meta.total)} · </span>
                )}
                {t.sub}
              </p>
              <Tri className="shrink-0 self-center" />
            </div>
            {meta.hours.length > 1 && (
              <nav className="flex shrink-0 gap-1 rounded-full bg-press p-1.5">
                {[null, ...meta.hours.map((h) => h.hour)].map((h) => (
                  <button
                    key={h ?? "all"}
                    type="button"
                    onClick={() => jump(h)}
                    aria-pressed={chip === h}
                    className={`flex h-[68px] items-center gap-2.5 rounded-full px-[26px] text-[24px] font-medium tabular-nums transition-transform duration-150 ease-[var(--ease-soft)] active:scale-[0.97] ${chip === h ? "bg-surface text-graphite shadow-soft" : "text-graphite-2"}`}
                  >
                    {h === null ? t.all : hourLabel(h)}
                    <span
                      className={`font-normal ${chip === h ? "text-graphite-2" : "text-[#8b9196]"}`}
                    >
                      {h === null ? meta.total : meta.hours.find((x) => x.hour === h)?.n}
                    </span>
                  </button>
                ))}
              </nav>
            )}
          </div>
        </header>

        <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto px-10 pb-16">
          {list.length === 0 ? (
            <Empty loading={loading} />
          ) : (
            <div className="grid grid-cols-4 gap-6">
              {list.map((x) => {
                const th = thumbs[x.sessionId];
                return (
                  <button
                    key={x.sessionId}
                    type="button"
                    data-testid="gallery-card"
                    aria-label={t.session(clock(x.completedAt))}
                    onClick={() => setOpen(x.sessionId)}
                    className="flex flex-col rounded-[32px] bg-surface px-3 pt-3 text-left shadow-soft transition-transform duration-150 ease-[var(--ease-soft)] active:scale-[0.98]"
                  >
                    <span className="block aspect-[3/2] w-full overflow-hidden rounded-[22px] bg-press">
                      {th && (
                        <img
                          src={th.url}
                          alt=""
                          draggable={false}
                          className={`h-full w-full animate-[fade_200ms_ease-out] motion-reduce:animate-none ${th.photo ? "object-cover" : "bg-print object-contain"}`}
                        />
                      )}
                    </span>
                    <span className="flex h-16 items-center justify-between px-3">
                      <span className="text-[32px] font-semibold tracking-[-0.015em] tabular-nums">
                        {clock(x.completedAt)}
                      </span>
                      <span className="flex items-center gap-2 text-[24px] text-graphite-2">
                        <Images size={24} strokeWidth={2} />
                        {t.count(Math.max(1, x.photos.length))}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}
          <div ref={sentinel} />
          {cursor && list.length > 0 && (
            <p className="py-6 text-center text-[24px] text-graphite-2">{t.more}</p>
          )}
        </div>
      </main>

      {current && (
        <div className="absolute inset-0 z-20 animate-[fade_180ms_ease-out] motion-reduce:animate-none">
          <Detail
            key={current.sessionId}
            event={event}
            guestBaseUrl={guestBaseUrl}
            piece={current}
            onUpdate={(s) =>
              setList((l) => l.map((x) => (x.sessionId === s.sessionId ? { ...x, ...s } : x)))
            }
            onAll={() => setOpen(null)}
          />
        </div>
      )}
      {showQr && publicUrl && <GalleryQr url={publicUrl} onClose={() => setShowQr(false)} />}
    </div>
  );
}

function Empty({ loading }: { loading: boolean }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-5 text-center">
      <span className="flex size-[120px] items-center justify-center rounded-full bg-sage">
        <Images size={56} strokeWidth={2} />
      </span>
      <p className="text-[56px] font-semibold tracking-[-0.025em]">
        {loading ? t.loading : t.empty}
      </p>
      {!loading && <p className="text-[32px] text-graphite-2">{t.emptyBody}</p>}
    </div>
  );
}

const noop = () => {};

/** Detail satu sesi = layar hasil versi galeri: foto asli (geser), cetakan, QR sesi, Cetak lagi tanpa batas. */
function Detail({
  event,
  guestBaseUrl,
  piece,
  onUpdate,
  onAll,
}: {
  event: BoothEvent;
  guestBaseUrl: string;
  piece: SessionPiece;
  onUpdate: (s: Pick<SessionPiece, "sessionId" | "printCount" | "reprinted">) => void;
  onAll: () => void;
}) {
  const p = usePlatform();
  // Sesi lama tanpa file asli: potongan desain jadi satu-satunya "foto".
  const paths = piece.photos.length > 0 ? piece.photos : [piece.full];
  const [photos, setPhotos] = useState<(Photo | null)[]>(() => paths.map(() => null));
  const [strip, setStrip] = useState<string | null>(null);
  const [print, setPrint] = useState<PrintState | null>(null);
  const [sending, setSending] = useState(false);
  const layout = event.designs?.find((d) => d.layout.id === piece.layoutId)?.layout ?? event.layout;

  // biome-ignore lint/correctness/useExhaustiveDependencies: Detail di-key per sesi, path tetap selama hidupnya
  useEffect(() => {
    const made: string[] = [];
    let live = true;
    const read = (path: string) =>
      p.storage.readFile(path).then((b) => {
        const url = URL.createObjectURL(new Blob([b], { type: "image/jpeg" }));
        made.push(url);
        if (!live) URL.revokeObjectURL(url);
        return url;
      });
    paths.forEach((path, i) => {
      read(path).then(
        (url) =>
          live &&
          setPhotos((xs) => xs.map((x, k) => (k === i ? { path, url, width: 0, height: 0 } : x))),
        (e: unknown) => console.warn(`[gallery] foto ${piece.sessionId}#${i + 1}: ${errText(e)}`),
      );
    });
    read(piece.full).then(
      (url) => live && setStrip(url),
      (e: unknown) => console.warn(`[gallery] cetakan ${piece.sessionId}: ${errText(e)}`),
    );
    return () => {
      live = false;
      for (const u of made) URL.revokeObjectURL(u);
    };
  }, [p]);

  // Hasil akhir cetak (event Camera Service) → "Sudah tercetak" atau pesan tertunda.
  useEffect(
    () =>
      p.crew.onPrintUpdated((u) =>
        setPrint((s) => (s && u.jobId === s.jobId ? { ...s, state: u.ok ? "done" : "failed" } : s)),
      ),
    [p],
  );

  const reprint = async (copies: number) => {
    if (sending) return;
    setSending(true);
    try {
      const r = await p.printer.reprint({
        sessionId: piece.sessionId,
        copies,
        max: null,
        scope: "reprint",
        paper: printPaper(layout.paper),
      });
      onUpdate({
        sessionId: piece.sessionId,
        reprinted: r.reprinted,
        printCount: piece.printCount + Math.max(0, r.reprinted - piece.reprinted),
      });
      if (r.jobId) setPrint({ jobId: r.jobId, copies, state: "pending" });
    } catch (e) {
      console.warn(`[gallery] cetak lagi gagal: ${errText(e)}`);
      setPrint({ jobId: "", copies, state: "failed" });
    } finally {
      setSending(false);
    }
  };

  return (
    <Hasil
      kind="gallery"
      photos={photos}
      layout={layout}
      stripUrl={strip}
      qrUrl={`${guestBaseUrl}/s/${piece.sessionId}`}
      seconds={0}
      counting={false}
      onActivity={noop}
      label={t.session(clock(piece.completedAt))}
      printed={piece.printCount}
      maxPrints={MAX_PER_PRESS}
      print={print}
      sending={sending}
      onPrint={(n) => void reprint(n)}
      onAgain={() => setPrint(null)}
      onBack={onAll}
    />
  );
}
