import type { GalleryPhoto } from "./gallery";

const MAX = 8;

/**
 * Foto sampul galeri (CoverSlides): foto asli pertama per sesi, maksimal 8 sesi yang tersebar rata sepanjang acara.
 * Foto tamu Guest Cam bukan sampul (bisa buram/acak). Tanpa foto asli = cetakan/foto apa pun yang ada.
 */
export function coverPicks(photos: GalleryPhoto[]): GalleryPhoto[] {
  const first = new Map<string, GalleryPhoto>();
  for (const p of photos)
    if (p.kind === "original" && p.source !== "guest") {
      const cur = first.get(p.sessionId);
      if (!cur || p.idx < cur.idx) first.set(p.sessionId, p);
    }
  const all = [...first.values()];
  if (!all.length) {
    const any =
      photos.find((p) => p.kind === "strip" && p.source !== "guest") ??
      photos.find((p) => p.kind !== "audio");
    return any ? [any] : [];
  }
  if (all.length <= MAX) return all;
  return Array.from(
    { length: MAX },
    (_, i) => all[Math.floor((i * all.length) / MAX)] as GalleryPhoto,
  );
}
