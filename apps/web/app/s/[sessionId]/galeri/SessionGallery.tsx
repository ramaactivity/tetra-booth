"use client";
import { Images } from "lucide-react";
import { useMemo, useState } from "react";
import { PROMO_SAVED } from "@/components/GuestPromo";
import { HourTabs } from "@/components/HourTabs";
import { PhotoViewer } from "@/components/PhotoViewer";
import { useResignOnError } from "@/components/useResignOnError";
import { copy } from "@/lib/copy";
import type { GalleryPhoto } from "@/lib/gallery";

const t = copy.publicGallery;
const RANK = { strip: 0, original: 1, animation: 2, audio: 3 } as const;

/**
 * Galeri publik tamu (#355, sama dengan galeri booth & Mingle): satu kartu per sesi = foto asli pertama sesi (bukan
 * cetakan), grid sama besar, terbaru dulu; saklar jam menyaring tanpa memecah grid per jam. Ketuk kartu = semua
 * foto sesi itu di penampil (foto asli dulu, lalu cetakan & animasi) + simpan satuan.
 */
export function SessionGallery({ photos }: { photos: GalleryPhoto[] }) {
  const resign = useResignOnError();
  const sessions = useMemo(() => {
    const m = new Map<string, GalleryPhoto[]>();
    for (const p of photos)
      if (p.kind !== "audio") m.set(p.sessionId, [...(m.get(p.sessionId) ?? []), p]);
    return [...m.values()]
      .map((items) => items.sort((a, b) => RANK[a.kind] - RANK[b.kind] || a.idx - b.idx))
      .reverse();
  }, [photos]);
  const hours = useMemo(() => {
    const m = new Map<number, number>();
    for (const s of sessions) m.set(s[0]?.hour ?? 0, (m.get(s[0]?.hour ?? 0) ?? 0) + 1);
    return [...m.entries()];
  }, [sessions]);
  const [hour, setHour] = useState<number | null>(null);
  const shown = hour === null ? sessions : sessions.filter((s) => s[0]?.hour === hour);
  const [open, setOpen] = useState<{ s: number; i: number } | null>(null);
  const cur = open ? shown[open.s] : undefined;
  const item = open && cur ? cur[open.i] : undefined;

  const save = (p: GalleryPhoto) => {
    const a = document.createElement("a");
    a.href = p.download;
    a.download = "";
    a.rel = "noopener";
    document.body.append(a);
    a.click();
    a.remove();
    window.dispatchEvent(new Event(PROMO_SAVED));
  };

  return (
    <>
      {hours.length > 1 && (
        <HourTabs
          hours={hours}
          total={sessions.length}
          value={hour}
          onChange={setHour}
          allLabel={t.all}
        />
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {shown.map((items, s) => {
          const cover = items.find((x) => x.kind === "original") ?? items[0];
          if (!cover) return null;
          const n = items.filter((p) => p.kind === "original").length || items.length;
          return (
            <button
              key={cover.sessionId}
              type="button"
              data-testid="gallery-photo"
              aria-label={t.session(cover.time)}
              onClick={() => setOpen({ s, i: 0 })}
              className="group flex flex-col rounded-[22px] bg-surface px-2 pt-2 text-left shadow-soft transition-[transform,box-shadow] duration-200 active:scale-[0.98] motion-reduce:transition-none [@media(hover:hover)]:hover:-translate-y-0.5 [@media(hover:hover)]:hover:shadow-float"
            >
              <span className="block aspect-[3/2] w-full overflow-hidden rounded-[16px] bg-press">
                {/* Sampul selalu thumb (960 px), ukuran penuh hanya di penampil (audit 27 Nov). */}
                <img
                  onError={resign}
                  src={cover.thumb}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  className={`size-full transition-transform duration-500 ease-out motion-reduce:transition-none [@media(hover:hover)]:group-hover:scale-[1.03] ${cover.kind === "original" ? "object-cover" : "bg-print object-contain"}`}
                />
              </span>
              <span className="flex h-11 items-center justify-between px-1.5">
                <span className="text-[16px] font-semibold tracking-[-0.01em] tabular-nums">
                  {cover.time}
                </span>
                <span className="flex items-center gap-1 text-[13px] text-graphite-2">
                  <Images size={14} strokeWidth={2} />
                  {t.photos(n)}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {open && cur && item && (
        <PhotoViewer
          items={cur.map((p) => ({
            src: p.full,
            thumb: p.kind === "animation" ? p.full : p.thumb,
          }))}
          index={open.i}
          onIndex={(i) => setOpen({ s: open.s, i })}
          onClose={() => setOpen(null)}
        >
          <button
            type="button"
            onClick={() => save(item)}
            className="pressable h-11 rounded-[14px] bg-butter px-3 text-[14px] font-extrabold"
          >
            {t.save}
          </button>
        </PhotoViewer>
      )}
    </>
  );
}
