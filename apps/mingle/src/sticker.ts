import { z } from "zod";

/**
 * Teks acara di layar foto (Backstage → Tampilan, mockup `docs/design/mingle/v4-lembut/m17-tampilan.html` + kandidat
 * font M18). 16 gaya, 4 per jenis acara; tiap gaya mengatur tagline, nama, dan tanggal sekaligus, maksimal dua
 * keluarga font. Semua font Google Fonts (OFL) di `public/fonts/`, ikut di APK supaya jalan tanpa internet.
 * Ukuran dalam px layar foto 1280×800 pada Ukuran 100%.
 */
type Role = {
  /** Nama file di public/fonts tanpa .woff2. */
  font: string;
  size: number;
  caps?: boolean;
  /** letter-spacing dalam em. */
  ls?: number;
  lh?: number;
};
export type StickerCat = "wedding" | "corporate" | "birthday" | "event";
export type StickerStyle = { id: string; cat: StickerCat; tag: Role; name: Role; date: Role };

const st = (id: string, cat: StickerCat, tag: Role, name: Role, date: Role): StickerStyle => ({
  id,
  cat,
  tag,
  name,
  date,
});

export const STICKER_STYLES: StickerStyle[] = [
  // Pernikahan (M18 P1, P3, P4, P5)
  st(
    "p1",
    "wedding",
    { font: "cormorant-garamond-500-normal", size: 20, caps: true, ls: 0.26 },
    { font: "pinyon-script-400-normal", size: 92, lh: 1.05 },
    { font: "cormorant-garamond-500-normal", size: 20, caps: true, ls: 0.26 },
  ),
  st(
    "p3",
    "wedding",
    { font: "cormorant-300-italic", size: 31 },
    { font: "italiana-400-normal", size: 64, caps: true, ls: 0.06, lh: 0.95 },
    { font: "cormorant-garamond-500-normal", size: 18, caps: true, ls: 0.3 },
  ),
  st(
    "p4",
    "wedding",
    { font: "bodoni-moda-400-italic", size: 29 },
    { font: "bodoni-moda-400-normal", size: 72, ls: -0.01, lh: 1 },
    { font: "jost-400-normal", size: 17, caps: true, ls: 0.28 },
  ),
  st(
    "p5",
    "wedding",
    { font: "jost-300-normal", size: 18, caps: true, ls: 0.34 },
    { font: "great-vibes-400-normal", size: 88, lh: 1.05 },
    { font: "jost-300-normal", size: 18, caps: true, ls: 0.34 },
  ),
  // Korporat (K1, K2 dengan Hanken Grotesk pengganti Switzer, K3, K6)
  st(
    "k1",
    "corporate",
    { font: "hanken-grotesk-400-normal", size: 17, caps: true, ls: 0.2 },
    { font: "hanken-grotesk-600-normal", size: 66, ls: -0.035, lh: 0.98 },
    { font: "hanken-grotesk-400-normal", size: 20 },
  ),
  st(
    "k2",
    "corporate",
    { font: "playfair-display-400-italic", size: 30 },
    { font: "hanken-grotesk-600-normal", size: 64, ls: -0.03, lh: 0.98 },
    { font: "hanken-grotesk-400-normal", size: 18, caps: true, ls: 0.18 },
  ),
  st(
    "k3",
    "corporate",
    { font: "libre-caslon-text-400-italic", size: 26 },
    { font: "libre-caslon-display-400-normal", size: 74, ls: -0.01, lh: 0.98 },
    { font: "libre-caslon-text-400-normal", size: 17, caps: true, ls: 0.2 },
  ),
  st(
    "k6",
    "corporate",
    { font: "libre-baskerville-400-italic", size: 25 },
    { font: "playfair-display-sc-400-normal", size: 60, ls: 0.02, lh: 1 },
    { font: "libre-baskerville-400-normal", size: 18, ls: 0.02 },
  ),
  // Ulang tahun (U5 Fraunces pengganti Zodiak, U2, U3, U4)
  st(
    "u5",
    "birthday",
    { font: "fraunces-400-italic", size: 33 },
    { font: "fraunces-600-normal", size: 86, ls: -0.02, lh: 0.95 },
    { font: "fraunces-400-italic", size: 23 },
  ),
  st(
    "u2",
    "birthday",
    { font: "caveat-500-normal", size: 38 },
    { font: "bricolage-grotesque-700-normal", size: 84, ls: -0.03, lh: 0.95 },
    { font: "bricolage-grotesque-700-normal", size: 19 },
  ),
  st(
    "u3",
    "birthday",
    { font: "albert-sans-500-normal", size: 17, caps: true, ls: 0.24 },
    { font: "young-serif-400-normal", size: 86, ls: -0.01, lh: 0.95 },
    { font: "albert-sans-500-normal", size: 20 },
  ),
  st(
    "u4",
    "birthday",
    { font: "dm-sans-700-normal", size: 17, caps: true, ls: 0.24 },
    { font: "yellowtail-400-normal", size: 92, lh: 1 },
    { font: "dm-sans-500-normal", size: 20 },
  ),
  // Event: konser, festival, party, pentas (E1, E3, E4, E6 Syne + IBM Plex)
  st(
    "e1",
    "event",
    { font: "instrument-serif-400-italic", size: 36 },
    { font: "anton-400-normal", size: 80, caps: true, ls: 0.005, lh: 0.92 },
    { font: "instrument-serif-400-italic", size: 25 },
  ),
  st(
    "e3",
    "event",
    { font: "barlow-500-normal", size: 18, caps: true, ls: 0.3 },
    { font: "big-shoulders-display-800-normal", size: 86, caps: true, ls: 0.01, lh: 0.88 },
    { font: "barlow-500-normal", size: 18, caps: true, ls: 0.3 },
  ),
  st(
    "e4",
    "event",
    { font: "poppins-500-normal", size: 17, caps: true, ls: 0.26 },
    { font: "bebas-neue-400-normal", size: 92, caps: true, ls: 0.02, lh: 0.88 },
    { font: "poppins-500-normal", size: 17, caps: true, ls: 0.26 },
  ),
  st(
    "e6",
    "event",
    { font: "ibm-plex-sans-500-normal", size: 17, caps: true, ls: 0.24 },
    { font: "syne-700-normal", size: 68, ls: -0.03, lh: 0.95 },
    { font: "ibm-plex-sans-500-normal", size: 18 },
  ),
];

export const STICKER_CATS: StickerCat[] = ["wedding", "corporate", "birthday", "event"];

export const stickerStyle = (id: string) =>
  STICKER_STYLES.find((s) => s.id === id) ?? (STICKER_STYLES[0] as StickerStyle);

/** Warna teks pilihan crew; tinta gelap untuk backdrop terang (tanpa bayangan). */
export const STICKER_COLORS = {
  white: "#fcfcfa",
  cream: "#f3e9d2",
  gold: "#d9b26a",
  ink: "#23272b",
} as const;

/** Setelan Tampilan per acara per tablet (disimpan di override:{eventId}.look). Teks kosong = ikut data acara. */
export const Look = z.object({
  style: z.string().max(40).default("p1"),
  /** Baris di atas nama: tagline, atau tanggal (tagline disembunyikan). */
  top: z.enum(["tag", "date"]).default("tag"),
  tagOn: z.boolean().default(true),
  nameOn: z.boolean().default(true),
  dateOn: z.boolean().default(true),
  tag: z.string().max(80).default(""),
  name: z.string().max(80).default(""),
  date: z.string().max(80).default(""),
  pos: z.enum(["left", "center", "free"]).default("left"),
  /** Posisi bebas: pojok kiri atas teks, pecahan lebar/tinggi layar. */
  x: z.number().min(0).max(1).default(0.04),
  y: z.number().min(0).max(1).default(0.62),
  /** Persen; 100 = ukuran gaya. */
  size: z.number().int().min(60).max(200).default(100),
  /** Jarak nama ke tanggal (px pada 100%). */
  gap: z.number().int().min(0).max(40).default(8),
  color: z.enum(["white", "cream", "gold", "ink"]).default("white"),
  scrim: z.enum(["off", "soft", "strong"]).default("soft"),
});
export type Look = z.infer<typeof Look>;

/** @font-face untuk semua file gaya; browser baru memuat file saat font dipakai. */
export function registerStickerFonts() {
  const files = new Set(STICKER_STYLES.flatMap((s) => [s.tag.font, s.name.font, s.date.font]));
  const el = document.createElement("style");
  el.textContent = [...files]
    .map(
      (f) =>
        `@font-face{font-family:"M-${f}";src:url("/fonts/${f}.woff2") format("woff2");font-display:swap}`,
    )
    .join("");
  document.head.append(el);
}
