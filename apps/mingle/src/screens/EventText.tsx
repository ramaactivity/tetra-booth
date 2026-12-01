import { type CSSProperties, type PointerEvent, useRef } from "react";
import type { MingleEvent } from "../bundle";
import { type Look, STICKER_COLORS, stickerStyle } from "../sticker";

/** "2026-12-12" → "Sabtu, 12 Desember 2026"; tanggal bebas dari admin ditampilkan apa adanya. */
export const longDate = (d: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(d)
    ? new Date(`${d}T00:00:00Z`).toLocaleDateString("id-ID", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      })
    : d;

type Ev = Pick<MingleEvent, "name" | "tagline" | "date">;

/** Isi teks: ketikan crew, kalau kosong ikut data acara dari dashboard. */
export const lookTexts = (event: Ev, look: Look) => ({
  tag: look.tag || event.tagline || "",
  name: look.name || event.name,
  date: look.date || longDate(event.date),
});

const font = (r: ReturnType<typeof stickerStyle>["tag"], k: number): CSSProperties => ({
  fontFamily: `"M-${r.font}", "Plus Jakarta Sans Variable", sans-serif`,
  fontSize: r.size * k,
  letterSpacing: `${r.ls ?? 0}em`,
  lineHeight: r.lh ?? 1.2,
  ...(r.caps && { textTransform: "uppercase" }),
});

/**
 * Lapisan teks acara di atas layar foto 1280×800 (M17): gradasi sudut + tagline / nama / tanggal. Dipakai live view
 * dan pratinjau Backstage (diperkecil dengan transform, jadi posisinya sama persis). `drag` = mode Geser di
 * pratinjau: satu jari menggeser, dua jari mencubit ukuran.
 */
export function EventLayer({
  event,
  look,
  drag,
  size = { W: 1280, H: 800 },
}: {
  event: Ev;
  look: Look;
  drag?: { scale: number; onChange: (o: Partial<Look>) => void };
  /** Ukuran layar foto (mendatar 1280×800, tegak 800×1280). */
  size?: { W: number; H: number };
}) {
  const { W, H } = size;
  const k = look.size / 100;
  const txt = lookTexts(event, look);
  const color = STICKER_COLORS[look.color];
  const center = look.pos === "center";
  const showTag = look.top === "tag" && look.tagOn && !!txt.tag;
  const showDate = look.dateOn && !!txt.date;

  const box: CSSProperties =
    look.pos === "free"
      ? { left: look.x * W, top: look.y * H }
      : center
        ? { left: "50%", bottom: 24, transform: "translateX(-50%)", textAlign: "center" }
        : { left: 24, bottom: 24 };
  const a = look.scrim === "strong" ? 0.7 : 0.48;
  // Gradasi mengikuti teks: sudut kiri bawah, tengah bawah, atau sekitar posisi geser.
  const at =
    look.pos === "free"
      ? `${Math.round(look.x * 100 + 12)}% ${Math.round(look.y * 100 + 8)}%`
      : center
        ? "50% 100%"
        : "0% 100%";

  // Geser & cubit (pratinjau saja). Pointer disimpan per id; dua jari = skala dari jarak awal.
  const pts = useRef(new Map<number, { x: number; y: number }>());
  const start = useRef<{ x: number; y: number; size: number; dist: number } | null>(null);
  const dist = () => {
    const [p, q] = [...pts.current.values()];
    return p && q ? Math.hypot(p.x - q.x, p.y - q.y) : 0;
  };
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (!drag) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    start.current = { x: look.x, y: look.y, size: look.size, dist: dist() };
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const p0 = pts.current.get(e.pointerId);
    if (!drag || !p0 || !start.current) return;
    if (pts.current.size >= 2) {
      pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const d = dist();
      if (start.current.dist > 0) {
        const size = Math.round((start.current.size * d) / start.current.dist / 5) * 5;
        drag.onChange({ size: Math.min(200, Math.max(60, size)) });
      }
      return;
    }
    const dx = (e.clientX - p0.x) / drag.scale / W;
    const dy = (e.clientY - p0.y) / drag.scale / H;
    drag.onChange({
      x: Math.min(0.95, Math.max(0, start.current.x + dx)),
      y: Math.min(0.95, Math.max(0, start.current.y + dy)),
    });
  };
  const up = (e: PointerEvent<HTMLDivElement>) => {
    pts.current.delete(e.pointerId);
    // Sisa satu jari: lanjut menggeser dari posisi sekarang.
    start.current = pts.current.size ? { x: look.x, y: look.y, size: look.size, dist: 0 } : null;
  };
  if (!showTag && !look.nameOn && !showDate) return null;

  return (
    <>
      {look.scrim !== "off" && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            background: `radial-gradient(${look.pos === "left" ? "75% 70%" : "60% 55%"} at ${at}, rgb(0 0 0 / ${a}) 0%, rgb(0 0 0 / ${a * 0.42}) 45%, transparent 75%)`,
          }}
        />
      )}
      <div
        data-testid="event-text"
        className={`absolute ${drag && look.pos === "free" ? "cursor-grab touch-none outline-2 outline-offset-8 outline-dashed outline-[#fcfcfa]/80" : "pointer-events-none"}`}
        style={{
          ...box,
          color,
          ...(look.color !== "ink" && {
            textShadow: "0 1px 2px rgb(0 0 0 / .3), 0 2px 14px rgb(0 0 0 / .25)",
          }),
        }}
        onPointerDown={look.pos === "free" ? down : undefined}
        onPointerMove={look.pos === "free" ? move : undefined}
        onPointerUp={up}
        onPointerCancel={up}
      >
        <Lines event={event} look={look} k={k} maxW={Math.min(700, W * 0.7)} />
      </div>
    </>
  );
}

/** Baris tagline / nama / tanggal dalam gaya terpilih; `k` = skala (1 = ukuran layar foto 100%). */
export function Lines({
  event,
  look,
  k,
  maxW = 700,
}: {
  event: Ev;
  look: Look;
  k: number;
  /** Lebar maksimal nama sebelum turun baris (px pada 100%). */
  maxW?: number;
}) {
  const s = stickerStyle(look.style);
  const txt = lookTexts(event, look);
  const center = look.pos === "center";
  const showTag = look.top === "tag" && look.tagOn && !!txt.tag;
  const showDate = look.dateOn && !!txt.date;
  return (
    <>
      {look.top === "date" && showDate && (
        <span className="block" style={{ ...font(s.date, k), marginBottom: look.gap * k }}>
          {txt.date}
        </span>
      )}
      {showTag && (
        <span className="block" style={{ ...font(s.tag, k), marginBottom: 6 * k }}>
          {txt.tag}
        </span>
      )}
      {look.nameOn && (
        <span
          className="block text-balance"
          style={{
            ...font(s.name, k),
            maxWidth: maxW * k,
            ...(center && { marginInline: "auto" }),
          }}
        >
          {txt.name}
        </span>
      )}
      {look.top === "tag" && showDate && (
        <span className="block" style={{ ...font(s.date, k), marginTop: look.gap * k }}>
          {txt.date}
        </span>
      )}
    </>
  );
}
