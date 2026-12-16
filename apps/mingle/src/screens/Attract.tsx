import { columnItems, fitBox, fitWidth } from "@tetra/booth-core";
import { files } from "@tetra/platform-capacitor";
import {
  ArrowLeft,
  ArrowRight,
  Camera as CameraIcon,
  CircleAlert,
  Images,
  Maximize2,
  UserCog,
} from "lucide-react";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { designPreviews, type MingleEvent } from "../bundle";
import { copy } from "../copy";
import { listSessions, piecePath } from "../sessions";
import { Btn, Tri } from "../ui";

const t = copy.attract;
/** Tamu pergi tanpa memilih desain → kembali ke layar awal (sama dengan LAYOUT_IDLE_MS booth desktop). */
const PICK_IDLE_MS = 60_000;
/** Bagian tetap kartu desain (fitWidth): padding kartu 2×12 + pratinjau 2×16 + nama/keterangan 66 + tombol 60. */
const CARD_Y = 24 + 32 + 66 + 60;
const CARD_X = 24 + 32;
/** Galeri berjalan panel kanan (pola layar awal booth desktop #143): maks. sesi, lebar decode, px per detik. */
const MAX_PIECES = 16;
const PIECE_W = 360;
const DRIFT_PX_S = 20;
type Piece = { url: string; w: number; h: number };

/** Desain sesi → JPEG kecil (lebar PIECE_W) sebagai object URL: hasil GH5 utuh terlalu berat untuk memori tablet. */
async function pieceThumb(id: string): Promise<Piece> {
  const bmp = await createImageBitmap(new Blob([await files.read(await piecePath(id))]), {
    resizeWidth: PIECE_W,
    resizeQuality: "medium",
  });
  const c = new OffscreenCanvas(bmp.width, bmp.height);
  c.getContext("2d")?.drawImage(bmp, 0, 0);
  bmp.close();
  const blob = await c.convertToBlob({ type: "image/jpeg", quality: 0.82 });
  return { url: URL.createObjectURL(blob), w: c.width, h: c.height };
}

const PILL =
  "inline-flex h-12 items-center justify-center gap-1.5 rounded-full text-[17px] font-semibold whitespace-nowrap transition-transform duration-150 ease-[var(--ease-soft)] active:scale-[0.97]";

/**
 * Layar awal Mode Event (#397, pola attract booth desktop): live view kamera mati sampai tamu mulai, supaya baterai
 * kamera & tablet tidak terkuras saat booth sepi. Acara 2–5 desain: tamu memilih desain dulu (pola LayoutSelect
 * booth, ukuran kanvas tablet), sentuh kartu atau "Pilih" = langsung mulai, "Lihat" = pratinjau layar penuh.
 */
export function Attract({
  event,
  pick,
  alert,
  onStart,
  onPick,
  onBack,
  onHome,
  onCrew,
  onGallery,
}: {
  event: MingleEvent;
  /** Layar pilih desain terbuka. */
  pick: boolean;
  alert: string | null;
  onStart: () => void;
  onPick: (id: string) => void;
  onBack: () => void;
  /** Ke Pilih acara (halaman utama tablet): tombol samar untuk crew, tamu tidak tergoda menekannya. */
  onHome: () => void;
  onCrew: () => void;
  /** Galeri foto acara (sama dengan "Lihat foto" layar awal booth); null = belum ada sesi. */
  onGallery: (() => void) | null;
}) {
  const [previews, setPreviews] = useState<Record<string, string> | null>(null);
  useEffect(() => {
    let live = true;
    void designPreviews(event)
      .then((p) => live && setPreviews(p))
      .catch((e: unknown) => console.warn("pratinjau desain gagal", e));
    return () => {
      live = false;
    };
  }, [event]);

  // Hasil sesi acara ini, terbaru dulu; dimuat sekali tiap layar awal muncul (sesudah tiap tamu).
  const [pieces, setPieces] = useState<Piece[]>([]);
  useEffect(() => {
    let live = true;
    const made: Piece[] = [];
    void (async () => {
      const done = (await listSessions(event.id)).filter((m) => !m.test).slice(0, MAX_PIECES);
      for (const m of done) {
        const p = await pieceThumb(m.id).catch(() => null);
        if (!live) break;
        if (p) made.push(p);
      }
      if (live) setPieces(made);
    })().catch((e: unknown) => console.warn("galeri layar awal gagal", e));
    return () => {
      live = false;
      for (const p of made) URL.revokeObjectURL(p.url);
    };
  }, [event.id]);

  const back = useRef(onBack);
  back.current = onBack;
  // Desain yang dibuka layar penuh (Rama 16 Des): tamu melihat detailnya dulu, lalu pilih dari sana.
  const [zoom, setZoom] = useState<string | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: buka/tutup pratinjau = tamu masih memilih, hitung ulang
  useEffect(() => {
    if (!pick) {
      setZoom(null);
      return;
    }
    const id = setTimeout(() => back.current(), PICK_IDLE_MS);
    return () => clearTimeout(id);
  }, [pick, zoom]);
  const z = event.designs.find((d) => d.id === zoom);
  const zsrc = z && previews?.[z.id];

  const crew = (
    <button
      type="button"
      aria-label={copy.live.crew}
      onClick={onCrew}
      className="pointer-events-auto absolute top-6 right-6 z-10 grid size-16 place-items-center rounded-full bg-surface text-graphite shadow-soft transition-transform duration-150 ease-[var(--ease-soft)] active:scale-[0.97]"
    >
      <UserCog size={24} />
    </button>
  );
  const alertPill = alert && (
    <div
      role="alert"
      data-testid="live-alert"
      className="absolute top-[18px] left-1/2 z-10 flex h-[60px] -translate-x-1/2 items-center gap-3 rounded-full bg-surface pr-[26px] pl-2 text-[21px] font-semibold tracking-[-0.02em] whitespace-nowrap text-graphite shadow-over"
    >
      <span className="grid size-11 place-items-center rounded-full bg-blush-soft text-blush-deep">
        <CircleAlert size={22} strokeWidth={2.4} />
      </span>
      {alert}
    </div>
  );

  if (pick) {
    return (
      <section
        className="absolute inset-0 flex flex-col bg-canvas px-12 pt-8 pb-10 text-graphite portrait:px-8"
        data-screen="attract-pick"
      >
        {crew}
        <Btn icon={<ArrowLeft size={22} />} onClick={onBack} className="self-start">
          {t.back}
        </Btn>
        <h1 className="mt-8 text-[52px] leading-[1.04] font-semibold tracking-[-0.035em]">
          {t.chooseTitle}
        </h1>
        <p className="mt-2 text-[22px] font-medium text-graphite-2">{t.tapHint}</p>
        <div
          style={{ containerType: "size" }}
          className="mt-8 flex min-h-0 flex-1 snap-x items-center gap-6 overflow-x-auto"
        >
          {event.designs.map((d, i) => {
            const src = previews?.[d.id];
            return (
              <div
                key={d.id}
                style={{ width: fitWidth(d.layout, CARD_Y, CARD_X, 228) }}
                className="flex shrink-0 snap-start flex-col rounded-[32px] bg-surface p-3 shadow-soft"
              >
                <button
                  type="button"
                  data-testid="design-card"
                  onClick={() => setZoom(d.id)}
                  className="flex flex-col text-left transition-transform duration-150 ease-[var(--ease-soft)] active:scale-[0.985]"
                >
                  <div
                    style={fitBox(d.layout, CARD_Y - 32)}
                    className={`flex w-full items-center justify-center rounded-[24px] p-4 ${i % 2 ? "bg-blush-soft" : "bg-sage"}`}
                  >
                    {src && (
                      <img
                        src={src}
                        alt=""
                        className="max-h-full max-w-full min-w-0 rounded-md object-contain shadow-float"
                      />
                    )}
                  </div>
                  <div className="w-full px-2 pt-3">
                    <b className="block truncate text-[24px] leading-[30px] font-semibold tracking-[-0.02em]">
                      {d.name}
                    </b>
                    <span className="block truncate text-lg leading-6 font-medium text-graphite-2">
                      {d.info || t.gets(d.layout.slots.length, d.layout.paper)}
                    </span>
                  </div>
                </button>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    data-testid="design-zoom"
                    onClick={() => setZoom(d.id)}
                    className={`${PILL} bg-canvas text-graphite`}
                  >
                    <Maximize2 size={18} />
                    {t.view}
                  </button>
                  <button
                    type="button"
                    onClick={() => onPick(d.id)}
                    className={`${PILL} bg-graphite text-[#f6f7f3]`}
                  >
                    {t.pick}
                    <ArrowRight size={18} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
        {z && (
          <div
            data-testid="design-zoom-view"
            className="absolute inset-0 z-20 flex flex-col bg-canvas px-12 pt-8 pb-10 portrait:px-8"
          >
            <Btn
              icon={<ArrowLeft size={22} />}
              onClick={() => setZoom(null)}
              className="self-start"
            >
              {t.others}
            </Btn>
            <div
              style={
                {
                  containerType: "size",
                  // Mendatar: teks & tombol di kanan (340 + jarak 40); tegak: di bawah (±206 px).
                  "--wl": fitWidth(z.layout, 64, 64, 228, 380),
                  "--wp": fitWidth(z.layout, 64 + 206, 64, 228),
                } as CSSProperties
              }
              className="mt-6 flex min-h-0 flex-1 items-center gap-10 portrait:flex-col portrait:gap-6"
            >
              <div
                style={{ aspectRatio: `${z.layout.canvas.width} / ${z.layout.canvas.height}` }}
                className="flex max-h-full w-(--wl) shrink-0 items-center justify-center rounded-[32px] bg-sage p-8 portrait:max-h-[calc(100cqh-206px)] portrait:w-(--wp)"
              >
                {zsrc && (
                  <img
                    src={zsrc}
                    alt={z.name}
                    className="max-h-full max-w-full min-w-0 rounded-md object-contain shadow-float"
                  />
                )}
              </div>
              <div className="flex w-[340px] shrink-0 flex-col items-start justify-end portrait:w-full portrait:items-center portrait:text-center">
                <h2 className="text-[40px] leading-[1.05] font-semibold tracking-[-0.03em]">
                  {z.name}
                </h2>
                <p className="mt-2 text-[20px] font-medium text-graphite-2">
                  {z.info || t.gets(z.layout.slots.length, z.layout.paper)}
                </p>
                <Btn
                  primary
                  knob={<ArrowRight size={24} />}
                  onClick={() => onPick(z.id)}
                  data-testid="design-zoom-pick"
                  className="mt-8"
                >
                  {t.pickThis}
                </Btn>
              </div>
            </div>
          </div>
        )}
      </section>
    );
  }

  const shown = event.designs.slice(0, 3);
  return (
    <section
      className="pointer-events-none absolute inset-0 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] bg-canvas text-graphite portrait:grid-cols-1 portrait:grid-rows-[auto_minmax(0,1fr)]"
      data-screen="attract"
    >
      {/* Seluruh layar = tombol mulai (Fitts): tamu boleh menyentuh di mana saja; fokus keyboard di tombol terlihat. */}
      <button
        type="button"
        tabIndex={-1}
        aria-hidden
        onClick={onStart}
        className="pointer-events-auto absolute inset-0"
      />
      {crew}
      {alertPill}
      <button
        type="button"
        onClick={onHome}
        data-testid="attract-home"
        className="pointer-events-auto absolute top-6 left-6 z-10 inline-flex h-12 items-center gap-1.5 rounded-full px-4 text-[17px] font-medium text-graphite-2 opacity-55 transition-transform duration-150 ease-[var(--ease-soft)] active:scale-[0.97]"
      >
        <ArrowLeft size={20} />
        {t.back}
      </button>
      <div className="flex flex-col justify-center px-16 portrait:px-12 portrait:pt-28 portrait:pb-8">
        <p className="text-[22px] font-medium text-graphite-2">{event.tagline ?? t.welcome}</p>
        {/* pb: line-clamp memotong di batas baris, ekor g/y/p di baris terakhir ikut hilang (uji Huawei 16 Des). */}
        <h1 className="mt-3 line-clamp-3 pb-[0.12em] text-[64px] leading-[1.02] font-semibold tracking-[-0.035em] text-balance">
          {event.name}
        </h1>
        <p className="mt-4 text-[22px] font-medium text-graphite-2">{event.date}</p>
        <Tri className="mt-5" />
        <Btn
          primary
          knob={<CameraIcon size={24} />}
          onClick={onStart}
          className="pointer-events-auto relative mt-10 self-start"
          data-testid="attract-start"
        >
          {t.start}
        </Btn>
        {onGallery && (
          <Btn
            icon={<Images size={22} />}
            onClick={onGallery}
            className="pointer-events-auto relative mt-4 self-start"
          >
            {t.gallery}
          </Btn>
        )}
      </div>
      {pieces.length > 0 ? (
        // Hasil sesi asli sampai ujung atas-bawah layar, tanpa kotak latar (Rama 17 Des).
        <div className="relative min-h-0 overflow-hidden">
          <Drift pieces={pieces} />
        </div>
      ) : (
        <div className="flex min-h-0 items-center justify-center gap-6 p-10 pl-0 portrait:p-12 portrait:pt-0">
          <div className="relative flex h-full max-h-[620px] min-h-0 w-full items-center justify-center gap-5 overflow-hidden rounded-[40px] bg-sage p-10">
            {shown.map((d) =>
              previews?.[d.id] ? (
                <img
                  key={d.id}
                  src={previews[d.id]}
                  alt=""
                  className="max-h-full min-w-0 flex-1 rounded-md object-contain shadow-float"
                  style={{ maxWidth: `${100 / shown.length}%` }}
                />
              ) : null,
            )}
          </div>
        </div>
      )}
    </section>
  );
}

/** Offset vertikal kolom supaya kartu tidak sejajar (pola A1 booth desktop). */
const OFFSETS = [-60, -200, -110];
const AREA_W = 600;
const GAP = 24;

/** Kolom hasil sesi yang bergeser pelan ke atas tanpa henti (drift -50% di tokens.css, sama dengan booth desktop). */
function Drift({ pieces }: { pieces: Piece[] }) {
  const a = (pieces[0]?.w ?? 1) / (pieces[0]?.h ?? 1);
  const n = a < 0.5 ? 3 : a < 2 ? 2 : 1;
  const w = Math.floor((AREA_W - (n - 1) * GAP) / n);
  const h = (x: Piece) => w * (x.h / x.w);
  return (
    <div
      data-testid="attract-columns"
      className="absolute inset-y-0 left-1/2 flex w-max -translate-x-1/2 gap-6"
    >
      {OFFSETS.slice(0, n).map((offset, c) => {
        const items = columnItems(pieces, c, n, h);
        const half = items.reduce((sum, x) => sum + h(x) + GAP, 0) / 2;
        return (
          <div key={offset} style={{ marginTop: offset }}>
            <div
              style={{ animationDuration: `${Math.round(half / DRIFT_PX_S)}s` }}
              className="flex animate-[drift_linear_infinite] flex-col gap-6 pb-6 motion-reduce:animate-none"
            >
              {items.map((x, i) => (
                <img
                  // biome-ignore lint/suspicious/noArrayIndexKey: daftar diulang (loop), urutan tetap
                  key={i}
                  src={x.url}
                  alt=""
                  draggable={false}
                  style={{ width: w, aspectRatio: `${x.w} / ${x.h}` }}
                  className="block max-w-none shrink-0 rounded-md shadow-float"
                />
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
