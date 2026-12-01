import {
  Look,
  STICKER_COLORS,
  STICKER_STYLES,
  type StickerStyle,
  stickerStyle,
} from "@tetra/shared";
import type { CSSProperties } from "react";

/**
 * "Tampilan" layar awal booth (DECISIONS #361, gaya sama dengan Mingle #360): nama acara, tagline, dan tanggal memakai
 * salah satu dari 16 gaya, diatur crew di Backstage. Disimpan per laptop per acara di localStorage renderer (seperti
 * pilihan kursor); belum diatur = layar awal bawaan v4. Layout layar awal tidak berubah, kamera tetap mati.
 */
const key = (eventId: string) => `tetra.look:${eventId}`;

export const lookStore = {
  get(eventId: string): Look | null {
    try {
      const raw = typeof localStorage !== "undefined" ? localStorage.getItem(key(eventId)) : null;
      if (!raw) return null;
      const r = Look.safeParse(JSON.parse(raw));
      return r.success ? r.data : null;
    } catch {
      return null;
    }
  },
  set(eventId: string, look: Look | null) {
    try {
      if (look) localStorage.setItem(key(eventId), JSON.stringify(look));
      else localStorage.removeItem(key(eventId));
    } catch {
      // localStorage penuh/terkunci: setelan tidak tersimpan, layar awal tetap bawaan.
    }
  },
};

/** Booth: latar layar awal terang, jadi gaya baru dimulai dengan teks gelap (Mingle mulai putih di atas live view). */
export const newLook = (style: string): Look => Look.parse({ style, color: "ink" });

let registered = false;
/** @font-face untuk semua file gaya (`public/fonts/<nama>.woff2`); file baru dimuat saat dipakai. */
export function registerLookFonts() {
  if (registered || typeof document === "undefined") return;
  registered = true;
  const files = new Set(STICKER_STYLES.flatMap((s) => [s.tag.font, s.name.font, s.date.font]));
  const el = document.createElement("style");
  el.textContent = [...files]
    .map(
      (f) =>
        `@font-face{font-family:"M-${f}";src:url("fonts/${f}.woff2") format("woff2");font-display:swap}`,
    )
    .join("");
  document.head.append(el);
}

const font = (r: StickerStyle["tag"], k: number): CSSProperties => ({
  fontFamily: `"M-${r.font}", "Plus Jakarta Sans Variable", sans-serif`,
  fontSize: r.size * k,
  letterSpacing: `${r.ls ?? 0}em`,
  lineHeight: r.lh ?? 1.2,
  ...(r.caps && { textTransform: "uppercase" }),
});

/** Isi teks: ketikan crew; kosong = data acara. */
export const lookTexts = (
  ev: { name: string; tagline?: string | undefined; date: string },
  look: Look,
) => ({
  tag: look.tag || ev.tagline || "",
  name: look.name || ev.name,
  date: look.date || ev.date,
});

/**
 * Tagline / nama / tanggal dalam gaya terpilih. `k` = skala terhadap ukuran gaya (layar awal booth ±1,6; kartu pilihan
 * di Backstage lebih kecil). `width` = lebar maksimum nama pada skala itu.
 */
export function LookLines({
  ev,
  look,
  k,
  width,
}: {
  ev: { name: string; tagline?: string | undefined; date: string };
  look: Look;
  k: number;
  width: number;
}) {
  const s = stickerStyle(look.style);
  const txt = lookTexts(ev, look);
  const showTag = look.top === "tag" && look.tagOn && !!txt.tag;
  const showDate = look.dateOn && !!txt.date;
  const date = (
    <span
      className="block"
      style={{
        ...font(s.date, k),
        [look.top === "date" ? "marginBottom" : "marginTop"]: look.gap * k,
      }}
    >
      {txt.date}
    </span>
  );
  return (
    <span className="block" style={{ color: STICKER_COLORS[look.color] }}>
      {look.top === "date" && showDate && date}
      {showTag && (
        <span className="block" style={{ ...font(s.tag, k), marginBottom: 6 * k }}>
          {txt.tag}
        </span>
      )}
      {look.nameOn && (
        <span
          data-testid="look-name"
          className="block text-balance"
          style={{ ...font(s.name, k), maxWidth: width }}
        >
          {txt.name}
        </span>
      )}
      {look.top === "tag" && showDate && date}
    </span>
  );
}
