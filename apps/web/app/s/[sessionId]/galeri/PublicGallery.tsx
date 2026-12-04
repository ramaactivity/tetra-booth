import { CalendarDays, Download, Images, MapPin, Pointer } from "lucide-react";
import { CoverSlides } from "@/components/CoverSlides";
import { GuestPromo } from "@/components/GuestPromo";
import { MetaList } from "@/components/MetaList";
import { copy } from "@/lib/copy";
import { coverPicks } from "@/lib/cover";
import type { Gallery } from "@/lib/gallery";
import { dayDate } from "@/lib/guest";
import type { GuestPromo as Promo } from "@/lib/promo";
import { SessionGallery } from "./SessionGallery";

const t = copy.publicGallery;

/** Galeri publik read-only (DECISIONS #72, tampilan per sesi #355); `back` = link kembali ke halaman foto tamu. */
export function PublicGallery({
  g,
  back,
  promo,
}: {
  g: Gallery;
  back?: string;
  promo?: Promo | null;
}) {
  const booth = g.state === "ok" ? g.photos.filter((p) => p.kind !== "audio") : [];
  const sessions = new Set(booth.map((p) => p.sessionId)).size;
  return (
    <main className="mx-auto flex min-h-dvh max-w-[1440px] flex-col gap-5 bg-canvas px-3.5 pt-4 pb-16 text-graphite md:px-12 md:pt-6">
      {back && (
        <a
          href={back}
          className="inline-flex h-10 items-center self-start rounded-full bg-surface px-4 text-[14px] font-medium no-underline shadow-[inset_0_0_0_1.5px_var(--hairline)]"
        >
          {t.back}
        </a>
      )}
      {g.state === "gone" ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
          <h1 className="text-2xl font-semibold tracking-[-0.025em]">{t.gone}</h1>
          <p className="max-w-sm text-sm text-graphite-2">{t.goneBody}</p>
        </div>
      ) : (
        <>
          {/* Kepala galeri (#366): sampul berganti (foto asli) + nama acara, senada dengan galeri klien. */}
          <header className="grid grid-cols-1 gap-5 rounded-[32px] bg-surface p-3 shadow-soft md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] md:gap-8 md:p-4">
            <CoverSlides
              photos={coverPicks(booth)}
              className="aspect-[3/2] w-full rounded-[24px]"
            />
            <div className="flex min-w-0 flex-col justify-between gap-6 px-2 pb-2 md:px-0 md:py-3 md:pr-3">
              <div className="flex flex-col items-start gap-4">
                <span className="rounded-full bg-sage px-3 py-1 text-[12px] font-medium md:text-[13px]">
                  {t.title}
                </span>
                <h1 className="text-[34px] leading-[1.04] font-semibold tracking-[-0.035em] text-balance md:text-[52px] md:leading-[1.02]">
                  {g.name}
                </h1>
                <MetaList
                  items={[
                    { icon: CalendarDays, text: dayDate(g.date) },
                    ...(g.location ? [{ icon: MapPin, text: g.location }] : []),
                    { icon: Images, text: t.sessions(sessions) },
                  ]}
                />
              </div>
              {/* Cara pakai untuk tamu di kaki kolom kanan (Rama 4 Des: ruang kosong kartu atas). */}
              <ol className="grid gap-4 border-t border-hairline pt-5 sm:grid-cols-2">
                {t.steps.map(([title, body], i) => {
                  const Icon = i === 0 ? Pointer : Download;
                  return (
                    <li key={title} className="flex items-start gap-3">
                      <span className="flex size-10 flex-none items-center justify-center rounded-full bg-sage">
                        <Icon size={18} strokeWidth={2} aria-hidden />
                      </span>
                      <span className="flex flex-col gap-0.5">
                        <span className="text-[15px] font-semibold">{title}</span>
                        <span className="text-[13px] leading-snug text-pretty text-graphite-2">
                          {body}
                        </span>
                      </span>
                    </li>
                  );
                })}
              </ol>
            </div>
          </header>
          <SessionGallery photos={g.photos} />
          {promo && (
            <div className="mx-auto w-full max-w-[480px]">
              <GuestPromo promo={promo} />
            </div>
          )}
        </>
      )}
    </main>
  );
}
