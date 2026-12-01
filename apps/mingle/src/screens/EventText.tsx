import type { MingleEvent } from "../bundle";
import { type StickerText, stickerFont } from "../sticker";

/** "2026-12-12" → "12 Desember 2026"; tanggal bebas dari admin ditampilkan apa adanya. */
export const longDate = (d: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(d)
    ? new Date(`${d}T00:00:00Z`).toLocaleDateString("id-ID", {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      })
    : d;

/**
 * Nama acara di kiri bawah live view: teks putih tanpa kartu (masukan Rama 1 Des), font & isi diatur di
 * Backstage → Tampilan. Bayangan lembut supaya terbaca di atas foto terang maupun gelap.
 */
export function EventText({
  event,
  text,
  font,
  className = "",
}: {
  event: Pick<MingleEvent, "name" | "tagline" | "date">;
  text: StickerText;
  font: string;
  className?: string;
}) {
  if (text === "off") return null;
  const f = stickerFont(font);
  const shadow = "[text-shadow:0_1px_2px_rgb(0_0_0/0.35),0_2px_14px_rgb(0_0_0/0.3)]";
  return (
    <div className={`text-[#fcfcfa] ${shadow} ${className}`}>
      {event.tagline && (
        <small className="block text-sm font-semibold opacity-90">{event.tagline}</small>
      )}
      <b
        className="block max-w-[560px] truncate leading-[1.15] font-normal"
        style={{
          fontFamily: `"${f.family}", "Plus Jakarta Sans Variable", sans-serif`,
          fontSize: f.size,
        }}
      >
        {event.name}
      </b>
      {text === "name_date" && (
        <span className="mt-1 block text-[15px] font-semibold opacity-90">
          {longDate(event.date)}
        </span>
      )}
    </div>
  );
}
