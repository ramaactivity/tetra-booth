import { STICKER_STYLES } from "@tetra/shared";

/**
 * Teks acara di layar foto (Backstage → Tampilan, #360). Gaya, warna, dan setelan `Look` satu sumber di
 * `packages/shared/src/look.ts` (dipakai juga layar mulai booth desktop, #361). File font ikut di `public/fonts/`.
 */
export {
  Look,
  STICKER_CATS,
  STICKER_COLORS,
  STICKER_STYLES,
  type StickerCat,
  type StickerStyle,
  stickerStyle,
} from "@tetra/shared";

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
