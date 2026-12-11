import { CalendarDays, FolderOpen } from "lucide-react";
import { HelpLink } from "@/app/s/[sessionId]/HelpLink";
import type { Gallery, KeptPhoto } from "@/lib/gallery";
import { dayDate } from "@/lib/guest";

/**
 * Galeri klien `/g` atau galeri publik tamu yang tidak bisa dibuka lagi: folder Google Drive klien (#371) → arahkan
 * ke sana; ada foto pilihan (#379) → pemberitahuan + foto pilihan; selain itu pesan tidak tersedia.
 */
export function EndedGallery({
  g,
  title,
  body,
}: {
  g: Extract<Gallery, { state: "gone" }>;
  title: string;
  body: string;
}) {
  if (!g.drive && g.kept?.photos.length)
    return <KeptGallery name={g.kept.name} date={g.kept.date} photos={g.kept.photos} />;
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-canvas px-8 text-center">
      <span className="flex items-center gap-2.5">
        <span className="flex size-[34px] items-center justify-center rounded-[9px] border-[1.5px] border-hairline bg-sage text-[15px] font-semibold">
          T
        </span>
        <span className="text-lg font-semibold tracking-[-0.02em]">tetra</span>
      </span>
      {g.drive ? (
        // Klien sudah menyimpan galeri ke Google Drive-nya (#371): link lama tetap berguna.
        <>
          <h1 className="text-2xl font-semibold tracking-[-0.025em] text-balance">
            Galeri ini sekarang ada di Google Drive
          </h1>
          <p className="max-w-sm text-sm leading-[1.55] text-pretty text-graphite-2">
            Masa simpan di Tetra sudah berakhir, tapi semua fotonya sudah disimpan ke Google Drive.
          </p>
          <a
            href={g.drive.folderUrl}
            data-testid="drive-folder"
            className="pressable flex h-12 w-full max-w-xs items-center justify-center gap-2.5 rounded-full bg-graphite px-5 text-[15px] font-semibold whitespace-nowrap text-[#f6f7f3] no-underline"
          >
            <FolderOpen size={18} strokeWidth={2} aria-hidden />
            Buka di Google Drive
          </a>
        </>
      ) : (
        <>
          <h1 className="text-2xl font-semibold tracking-[-0.025em] text-balance">{title}</h1>
          <p className="max-w-sm text-sm leading-[1.55] text-pretty text-graphite-2">{body}</p>
        </>
      )}
      <HelpLink className="w-full max-w-xs" />
    </main>
  );
}

/** Masa simpan berakhir: pemberitahuan + foto pilihan yang tetap disimpan (#379). */
function KeptGallery({ name, date, photos }: { name: string; date: string; photos: KeptPhoto[] }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-[1440px] flex-col gap-7 bg-canvas px-3.5 pt-5 pb-16 text-graphite md:gap-9 md:px-12 md:pt-8">
      <span className="flex items-center gap-2.5">
        <span className="flex size-[34px] items-center justify-center rounded-[10px] bg-sage text-[15px] font-semibold">
          T
        </span>
        <span className="text-lg font-semibold tracking-[-0.02em]">tetra</span>
      </span>
      <header className="flex max-w-[62ch] flex-col gap-3 px-1">
        <h1 className="text-[32px] leading-[1.06] font-semibold tracking-[-0.03em] text-balance break-words md:text-[46px]">
          {name}
        </h1>
        <span className="flex items-center gap-1.5 text-[14px] font-medium text-graphite-2">
          <CalendarDays size={15} strokeWidth={2} aria-hidden />
          {dayDate(date)}
        </span>
        <p
          data-testid="kept-notice"
          className="mt-1 rounded-[20px] bg-surface px-4 py-3.5 text-[15px] leading-[1.6] text-pretty text-graphite-2 shadow-soft"
        >
          <span className="font-semibold text-graphite">Masa simpan galeri ini sudah berakhir</span>
          , jadi semua fotonya sudah kami hapus dari server. {photos.length} foto pilihan di bawah
          tetap kami simpan sebagai kenang-kenangan. Ketuk foto untuk membuka ukuran penuh.
        </p>
      </header>
      <ul
        className="columns-2 gap-2.5 md:columns-3 md:gap-3.5 lg:columns-4"
        data-testid="kept-photos"
      >
        {photos.map((p, i) => (
          <li key={p.id} className="mb-2.5 break-inside-avoid md:mb-3.5">
            <a
              href={p.full}
              target="_blank"
              rel="noopener"
              className="pressable block overflow-hidden rounded-[18px] bg-surface"
            >
              {/* biome-ignore lint/performance/noImgElement: URL R2 bertanda tangan, bukan aset statis */}
              <img
                src={p.thumb}
                alt={`Foto pilihan ${i + 1}`}
                loading={i < 8 ? "eager" : "lazy"}
                className="block h-auto w-full"
              />
            </a>
          </li>
        ))}
      </ul>
      <div className="flex flex-col items-start gap-3 px-1">
        <p className="text-[14px] text-graphite-2">
          Butuh foto lainnya? Chat kami, nanti kami bantu cek.
        </p>
        <HelpLink className="w-full max-w-xs" />
      </div>
    </main>
  );
}
