/**
 * Teks acara di kiri bawah live view (Backstage → Tampilan, masukan Rama 1 Des). Font = pilihan dari pustaka font
 * Tetra yang sama dengan editor template & booth (`packages/editor/src/fonts.ts`, OFL), file di `public/fonts/`
 * supaya jalan tanpa internet. `size` menyamakan tinggi huruf: font script butuh ukuran lebih besar.
 */
export type StickerFont = { id: string; name: string; family: string; file: string; size: number };

export const STICKER_FONTS: StickerFont[] = [
  {
    id: "jakarta",
    name: "Bersih",
    family: "Mingle Jakarta",
    file: "plus-jakarta-sans-800-normal",
    size: 34,
  },
  {
    id: "pinyon",
    name: "Pinyon Script",
    family: "Mingle Pinyon",
    file: "pinyon-script-400-normal",
    size: 46,
  },
  {
    id: "italianno",
    name: "Italianno",
    family: "Mingle Italianno",
    file: "italianno-400-normal",
    size: 56,
  },
  {
    id: "delafield",
    name: "Mrs Saint Delafield",
    family: "Mingle Delafield",
    file: "mrs-saint-delafield-400-normal",
    size: 56,
  },
  {
    id: "reenie",
    name: "Reenie Beanie",
    family: "Mingle Reenie",
    file: "reenie-beanie-400-normal",
    size: 50,
  },
  {
    id: "nothing",
    name: "Nothing You Could Do",
    family: "Mingle Nothing",
    file: "nothing-you-could-do-400-normal",
    size: 36,
  },
  {
    id: "fredoka",
    name: "Fredoka",
    family: "Mingle Fredoka",
    file: "fredoka-600-normal",
    size: 36,
  },
  {
    id: "cormorant",
    name: "Cormorant Italic",
    family: "Mingle Cormorant",
    file: "cormorant-garamond-600-italic",
    size: 42,
  },
];

export type StickerText = "name_date" | "name" | "off";

export const stickerFont = (id: string | undefined) =>
  STICKER_FONTS.find((f) => f.id === id) ?? (STICKER_FONTS[0] as StickerFont);

/** @font-face untuk semua pilihan; browser baru mengunduh file saat font dipakai. */
export function registerStickerFonts() {
  const css = STICKER_FONTS.map(
    (f) =>
      `@font-face{font-family:"${f.family}";src:url("/fonts/${f.file}.woff2") format("woff2");font-display:swap}`,
  ).join("");
  const el = document.createElement("style");
  el.textContent = css;
  document.head.append(el);
}
