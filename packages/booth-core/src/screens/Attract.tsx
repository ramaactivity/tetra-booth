import type { LayoutSpec, Look } from "@tetra/shared";
import { ArrowRight, Camera, Images } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { copy } from "../copy";
import { CrewHotspot, useCrewKeys } from "../crew/CrewEntry";
import type { BoothEvent } from "../event";
import { encode } from "../finalize";
import { LookLines, registerLookFonts } from "../look";
import { usePlatform } from "../PlatformContext";
import type { BoothStorage, SessionPiece } from "../platform";
import { LogoV4, Tri, V4Button } from "../v4";

export const START_GUARD_MS = 800;
/** Tahan logo selama ini untuk membuka mode crew. */
export const LOGO_HOLD_MS = 2000;

/** Ukuran awal judul menurut panjang nama event, supaya kolom kiri muat di bawah logo (maks ±3 baris). */
function titleSize(name: string) {
  if (name.length <= 11) return 176;
  if (name.length <= 18) return 132;
  return 100;
}
const TITLE_MIN = 56;
/** Tampilan (#361): ukuran gaya Mingle (layar 1280×800) ke kolom kiri layar awal 1920×1080. */
const LOOK_SCALE = 1.6;
const TITLE_LINES = 3;

/**
 * Kecilkan judul sampai setiap kata muat utuh dan paling banyak 3 baris. Kata tidak pernah dipotong di
 * tengah (Rama 2026-09-30: "Captain barbersho/p"); ukuran dihitung ulang setelah font termuat.
 */
function useFitTitle(name: string) {
  const ref = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      let px = titleSize(name);
      const fits = () =>
        el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= px * 0.92 * TITLE_LINES + 2;
      for (;;) {
        el.style.fontSize = `${px}px`;
        if (px <= TITLE_MIN || fits()) break;
        px = Math.max(TITLE_MIN, px - 6);
      }
    };
    fit();
    let live = true;
    document.fonts?.ready.then(() => live && fit());
    return () => {
      live = false;
    };
  }, [name]);
  return ref;
}

// Kolom hasil di panel kanan: offset vertikal per kolom (A1).
const COLUMNS = [0, -180, -60];
/** Lebar total kolom (px kanvas 1920); kartu dibagi rata, jarak antar kolom 44. */
const AREA_W = 748;
const GAP = 44;
/** Tinggi minimum setengah isi kolom (loop drift -50%) supaya layar tidak pernah kosong. */
const HALF_MIN_H = 1300;
/** Kecepatan geser kolom, px per detik. */
const DRIFT_PX_S = 20;
/** Hasil sesi asli di layar awal (#143): maks. kartu, lebar decode, dan interval cek sesi baru. */
const MAX_PIECES = 24;
const PIECE_W = 400;
const REFRESH_MS = 15_000;

/** Strip 2R (tinggi) 3 kolom sempit; 4R/polaroid 2 kolom lebih lebar; potongan sangat lebar 1 kolom. */
export function columnsFor(aspect: number) {
  const n = aspect < 0.5 ? 3 : aspect < 2 ? 2 : 1;
  return { n, width: Math.floor((AREA_W - (n - 1) * GAP) / n) };
}

/**
 * Isi satu kolom: kartu ke-c, c+n, … (terbaru di atas kolom pertama); kolom tanpa kartu meminjam satu.
 * Diulang sampai setengah isi ≥ HALF_MIN_H lalu digandakan, supaya drift -50% berulang mulus.
 */
export function columnItems<T>(items: T[], c: number, n: number, height: (x: T) => number): T[] {
  if (!items.length) return [];
  const own = items.filter((_, i) => i % n === c);
  const col = own.length ? own : [items[c % items.length] as T];
  const h = col.reduce((a, x) => a + height(x) + 48, 0);
  const half = Array.from({ length: Math.ceil(HALF_MIN_H / h) }, () => col).flat();
  return [...half, ...half];
}

/** Layar awal dibangun bertahap (#105); v4: easing lembut tanpa overshoot (#342). */
const rise = (ms: number) =>
  ({
    animation: `rise 600ms var(--ease-soft) ${ms}ms both`,
  }) as const;

type Piece = { url: string; w: number; h: number; session?: SessionPiece };

/** Potongan desain sesi → JPEG kecil (lebar PIECE_W) sebagai object URL, supaya memori tetap kecil. */
async function pieceThumb(storage: BoothStorage, path: string): Promise<Piece> {
  const bmp = await createImageBitmap(new Blob([await storage.readFile(path)]), {
    resizeWidth: PIECE_W,
    resizeQuality: "high",
  });
  try {
    const jpeg = await encode(bmp, bmp.width, bmp.height);
    return {
      url: URL.createObjectURL(new Blob([jpeg], { type: "image/jpeg" })),
      w: bmp.width,
      h: bmp.height,
    };
  } finally {
    bmp.close();
  }
}

/**
 * Hasil desain sesi selesai event ini dari disk lokal (offline), terbaru dulu. Dicek ulang tiap REFRESH_MS
 * (output sesi terakhir selesai di belakang layar setelah layar QR); object URL dilepas saat diganti/unmount.
 * `eventId` kosong = tidak memuat (photobox: foto tamu lain tidak ditampilkan di tempat umum).
 */
function useRecentPieces(eventId: string | undefined, thumbs: boolean) {
  const { events, storage } = usePlatform();
  const [pieces, setPieces] = useState<Piece[]>([]);
  const [total, setTotal] = useState(0);
  useEffect(() => {
    if (!eventId) return;
    let live = true;
    let busy = false;
    let key = "";
    let urls: string[] = [];
    const load = async () => {
      const page = await events.recentPieces(eventId, MAX_PIECES);
      if (live) setTotal(page.total);
      const paths = thumbs ? page.pieces.map((x) => x.path) : [];
      if (!live || paths.join("|") === key) return;
      key = paths.join("|");
      const next = (
        await Promise.all(
          (thumbs ? page.pieces : []).map((x) =>
            pieceThumb(storage, x.path).then(
              (t): Piece => ({ ...t, session: x }),
              () => null,
            ),
          ),
        )
      ).filter((x): x is Piece => x !== null);
      for (const u of live ? urls : next.map((x) => x.url)) URL.revokeObjectURL(u);
      if (!live) return;
      urls = next.map((x) => x.url);
      setPieces(next);
    };
    const run = () => {
      if (busy) return;
      busy = true;
      load()
        .catch((e: unknown) => console.warn("[attract] hasil sesi tidak terbaca", e))
        .finally(() => {
          busy = false;
        });
    };
    run();
    const t = setInterval(run, REFRESH_MS);
    return () => {
      live = false;
      clearInterval(t);
      for (const u of urls) URL.revokeObjectURL(u);
    };
  }, [eventId, thumbs, events, storage]);
  return { pieces, total };
}

/**
 * Contoh sebelum ada sesi: bentuk = kanvas kertas event, kotak foto bergaris di posisi slot desain.
 * Juga pratinjau kecil di daftar event (StartScreen), tanpa nama.
 */
export function SampleCard({ name, layout }: { name?: string; layout: LayoutSpec }) {
  const { width: cw, height: ch } = layout.canvas;
  const pct = (v: number, of: number) => `${(v / of) * 100}%`;
  return (
    <div style={{ aspectRatio: `${cw} / ${ch}` }} className="relative bg-print">
      {layout.slots.map((s) => (
        <div
          key={s.id}
          className="absolute rounded-lg bg-press"
          style={{
            left: pct(s.x, cw),
            top: pct(s.y, ch),
            width: pct(s.w, cw),
            height: pct(s.h, ch),
          }}
        />
      ))}
      {name && (
        <div className="absolute bottom-3 left-1/2 max-w-[88%] -translate-x-1/2 truncate text-[16px] font-semibold tracking-[-0.01em] text-graphite">
          {name}
        </div>
      )}
    </div>
  );
}

export function Attract({
  eventName,
  tagline,
  date,
  theme,
  layout,
  photosOf,
  onStart,
  onGallery,
  onCrew,
  look,
}: {
  eventName: string;
  tagline?: string | undefined;
  date: string;
  /** Layar awal per event (#102): warna/gambar latar, teks tombol, strip contoh. */
  theme?: BoothEvent["attract"];
  /** Desain utama event: bentuk kartu contoh & jumlah kolom. */
  layout: LayoutSpec;
  /** ID event yang hasil sesinya boleh tampil (#143); kosong = hanya contoh (photobox). */
  photosOf?: string | undefined;
  onStart: () => void;
  /** Galeri tamu (#145), mode event saja; dengan sesi = langsung buka foto itu. */
  onGallery?: ((at?: SessionPiece) => void) | undefined;
  /** `"exit"` = Ctrl+Shift+Q: setelah PIN langsung konfirmasi Tutup Aplikasi. */
  onCrew?: ((intent?: "exit") => void) | undefined;
  /** Tampilan dari Backstage (#361): nama/tagline/tanggal memakai gaya terpilih; null = tipografi bawaan v4. */
  look?: Look | null;
}) {
  // Tombol mulai baru aktif sebentar setelah layar muncul: sentuhan ganda dari layar QR ("Selesai") atau
  // input tertunda setelah reload tidak boleh langsung memulai sesi baru (catatan W-016).
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setReady(true), START_GUARD_MS);
    return () => clearTimeout(t);
  }, []);
  const titleRef = useFitTitle(eventName);
  if (look) registerLookFonts();
  // Hasil asli sesi event ini (#143); sebelum ada sesi: kartu contoh berbentuk kertas event.
  const { pieces, total } = useRecentPieces(photosOf, theme?.samples !== false);
  const cols = columnsFor(layout.canvas.width / layout.canvas.height);
  const sample = { url: "", w: layout.canvas.width, h: layout.canvas.height };
  const cards: Piece[] = pieces.length ? pieces : [sample];

  // Jalan lain ke mode crew selain 5 ketukan pojok (UX, masukan Rama): tahan logo 2 detik, atau Ctrl+Shift+M
  // di keyboard laptop. Hanya di layar ini (dan layar kamera bermasalah, #170), jadi sesi tamu tidak terpotong.
  const hold = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdStart = () => {
    if (hold.current) clearTimeout(hold.current);
    hold.current = setTimeout(() => onCrew?.(), LOGO_HOLD_MS);
  };
  const holdEnd = () => {
    if (hold.current) clearTimeout(hold.current);
    hold.current = null;
  };
  useEffect(
    () => () => {
      if (hold.current) clearTimeout(hold.current);
    },
    [],
  );
  useCrewKeys(onCrew);

  // Petunjuk cara masuk crew hanya selama PIN belum dibuat (setup pertama).
  const { crew } = usePlatform();
  const [needsSetup, setNeedsSetup] = useState(false);
  useEffect(() => {
    crew.pinStatus().then(
      (s) => setNeedsSetup(!s.hasPin),
      () => {},
    );
  }, [crew]);

  const media = theme?.imageUrl;
  const amp = eventName.indexOf(" & ");
  return (
    <main
      className="relative h-full w-full overflow-hidden bg-canvas text-graphite"
      style={theme?.background ? { background: theme.background } : undefined}
    >
      {/* Panel kanan (mockup v4 01): gambar layar awal acara, atau hasil sesi asli yang bergerak pelan. */}
      <div
        style={rise(200)}
        className="absolute top-10 right-10 bottom-10 w-[860px] overflow-hidden rounded-[40px] bg-sage portrait:hidden"
      >
        {media && theme.video ? (
          <video
            src={media}
            autoPlay
            loop
            muted
            playsInline
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : media ? (
          <img src={media} alt="" className="absolute inset-0 h-full w-full object-cover" />
        ) : (
          <div
            hidden={theme?.samples === false}
            data-testid="attract-columns"
            className="absolute -top-[60px] -bottom-[60px] left-1/2 flex -translate-x-1/2 gap-11"
          >
            {COLUMNS.slice(0, cols.n).map((offset, c) => {
              const items = columnItems(cards, c, cols.n, (x) => cols.width * (x.h / x.w));
              const half = items.reduce((a, x) => a + cols.width * (x.h / x.w) + 48, 0) / 2;
              return (
                <div key={offset} style={{ marginTop: offset }} className="overflow-visible">
                  <div
                    style={{ animationDuration: `${Math.round(half / DRIFT_PX_S)}s` }}
                    className="flex animate-[drift_linear_infinite] flex-col gap-12 pb-12 motion-reduce:animate-none"
                  >
                    {items.map((x, i) => (
                      <div
                        // biome-ignore lint/suspicious/noArrayIndexKey: daftar diulang (loop), urutan tetap
                        key={i}
                        style={{ width: cols.width }}
                        className="shrink-0 overflow-hidden rounded-md bg-print shadow-float"
                      >
                        {x.url ? (
                          <button
                            type="button"
                            aria-label={copy.attract.openPiece}
                            disabled={!onGallery}
                            className="block w-full"
                            onClick={() => ready && onGallery?.(x.session)}
                          >
                            <img
                              src={x.url}
                              alt=""
                              decoding="async"
                              draggable={false}
                              data-testid="attract-piece"
                              style={{ aspectRatio: `${x.w} / ${x.h}` }}
                              className="block w-full"
                            />
                          </button>
                        ) : (
                          <SampleCard name={eventName} layout={layout} />
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <button
        type="button"
        aria-label="logo (tahan untuk Backstage)"
        data-testid="crew-logo"
        style={rise(0)}
        className="absolute top-14 left-36 select-none portrait:left-16"
        onPointerDown={holdStart}
        onPointerUp={holdEnd}
        onPointerLeave={holdEnd}
        onPointerCancel={holdEnd}
        onContextMenu={(e) => e.preventDefault()}
      >
        <LogoV4 />
      </button>
      {/* Setup pertama (PIN belum dibuat): tombol jelas ke Mode Crew, plus cara masuk lagi nanti. */}
      {needsSetup && (
        <div className="absolute right-14 bottom-14 z-10 flex max-w-[780px] items-center gap-6 rounded-[40px] bg-surface p-6 pl-8 shadow-float">
          <p className="text-[24px] text-graphite-2">{copy.attract.crewHint}</p>
          <V4Button className="h-24! shrink-0 text-[32px]!" onClick={() => onCrew?.()}>
            {copy.attract.setup} <ArrowRight size={30} strokeWidth={2} />
          </V4Button>
        </div>
      )}
      <CrewHotspot onCrew={onCrew} />

      {/* Kolom kiri: nama acara (pecah wajar, maks. 3 baris), tanggal, tanda tiga warna, satu ajakan. */}
      <div className="absolute top-[150px] bottom-24 left-36 flex w-[800px] flex-col justify-center portrait:right-16 portrait:left-16 portrait:w-auto">
        {look ? (
          <div style={rise(80)} data-testid="attract-look">
            <LookLines
              ev={{ name: eventName, tagline, date }}
              look={look}
              k={(LOOK_SCALE * look.size) / 100}
              width={760}
            />
            {theme?.brand && <p className="mt-6 text-[32px] text-graphite-2">{theme.brand}</p>}
          </div>
        ) : (
          <>
            {tagline && (
              <p style={rise(80)} className="mb-5 text-[32px] font-medium text-graphite-2">
                {tagline}
              </p>
            )}
            <h1
              ref={titleRef}
              style={rise(150)}
              className="max-w-[760px] overflow-hidden leading-[0.94] font-semibold tracking-[-0.045em] [overflow-wrap:normal]"
            >
              {/* Pasangan dipecah di "&" (mockup v4 01: "Arif / & Anne"). */}
              {amp > 0 ? (
                <>
                  {eventName.slice(0, amp)}
                  <br />
                  {eventName.slice(amp + 1)}
                </>
              ) : (
                eventName
              )}
            </h1>
            <p style={rise(220)} className="mt-10 text-[32px] text-graphite-2">
              {date}
              {theme?.brand && <span className="text-graphite"> · {theme.brand}</span>}
            </p>
          </>
        )}
        <div style={rise(240)} className="mt-10">
          <Tri />
        </div>
        <div style={rise(300)} className="mt-24 flex flex-wrap items-center gap-5">
          <V4Button
            onClick={() => ready && onStart()}
            knob={
              <span className="grid size-[84px] shrink-0 place-items-center rounded-full bg-sage text-graphite">
                <Camera size={36} strokeWidth={2} />
              </span>
            }
          >
            {theme?.cta ?? copy.attract.cta}
          </V4Button>
          {onGallery && total > 0 && (
            <V4Button kind="secondary" onClick={() => ready && onGallery()}>
              <Images size={32} strokeWidth={2} />
              {copy.attract.gallery}
              <span data-testid="gallery-count" className="text-graphite-2">
                {copy.attract.galleryCount(total)}
              </span>
            </V4Button>
          )}
        </div>
      </div>
    </main>
  );
}
