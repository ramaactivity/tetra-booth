import { CalendarDays, FolderOpen, Hourglass, Images, MapPin } from "lucide-react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { after } from "next/server";
import { HelpLink } from "@/app/s/[sessionId]/HelpLink";
import { CoverSlides } from "@/components/CoverSlides";
import { GuestPromo } from "@/components/GuestPromo";
import { MetaList } from "@/components/MetaList";
import { isBot, trackClient } from "@/lib/client-track";
import { coverPicks } from "@/lib/cover";
import { driveConfigured, driveStatus } from "@/lib/drive";
import { type KeptPhoto, loadGallery } from "@/lib/gallery";
import { dayDate, dayTs, lastDay, shortDate } from "@/lib/guest";
import { loadPromo } from "@/lib/promo";
import { createUserClient } from "@/lib/supabase/server";
import { DriveBackup } from "./DriveBackup";
import { GallerySettings } from "./GallerySettings";
import { GalleryView } from "./GalleryView";

export const metadata: Metadata = {
  title: "Galeri · Tetra Photobooth",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

/** Galeri klien (FSD §3, desain v2 C1–C2). Privat: hanya dengan link ber-token. */
export default async function GalleryPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ drive?: string }>;
}) {
  const { token } = await params;
  // Simpan ke Google Drive (#367): selama app Google belum diverifikasi hanya akun uji yang bisa login, jadi tombolnya
  // hanya tampil lewat `?drive=uji` (atau DRIVE_BACKUP_PUBLIC=1 setelah verifikasi), bukan untuk semua klien.
  const driveOn =
    driveConfigured() && (process.env.DRIVE_BACKUP_PUBLIC === "1" || !!(await searchParams).drive);
  const g = await loadGallery(token);
  const promo = g.state === "ok" ? await loadPromo(g.eventId) : null;
  // Galeri berakhir, belum ada di Drive, tapi ada foto pilihan yang tetap disimpan (#379).
  if (g.state === "gone" && g.kept?.photos.length)
    return <KeptGallery name={g.kept.name} date={g.kept.date} photos={g.kept.photos} />;
  if (g.state === "gone")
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
              Masa simpan di Tetra sudah berakhir, tapi semua fotonya sudah disimpan ke Google
              Drive.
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
            <h1 className="text-2xl font-semibold tracking-[-0.025em] text-balance">
              Mohon maaf, galeri ini sudah tidak tersedia
            </h1>
            <p className="max-w-sm text-sm leading-[1.55] text-pretty text-graphite-2">
              Link-nya sudah dicabut, atau masa simpan galeri sudah berakhir. Kalau masih butuh
              fotonya, chat kami, nanti kami bantu cek.
            </p>
          </>
        )}
        <HelpLink className="w-full max-w-xs" />
      </main>
    );
  // "Dibuka klien" di ringkasan event: bukan robot pratinjau link, bukan tim yang sedang login admin.
  if (!isBot((await headers()).get("user-agent"))) {
    const { data } = await (await createUserClient()).auth.getUser();
    if (!data.user) after(() => trackClient(g.eventId, "gallery_open"));
  }
  // Sampul berganti sendiri (Rama 4 Des): foto asli pertama beberapa sesi, bukan cetakan berbingkai (Rama 30 Sep).
  const covers = coverPicks(g.photos);
  const left = g.expiresAt
    ? Math.max(0, Math.ceil((new Date(g.expiresAt).getTime() - Date.now()) / 86_400_000))
    : null;
  // Jumlah sesi foto, bukan jumlah file (dulu "178 foto" di atas vs "89 foto" di toolbar, audit 27 Nov).
  const count = new Set(g.photos.map((p) => p.sessionId)).size.toLocaleString("id-ID");
  const settings = (
    <GallerySettings
      token={token}
      enabled={g.publicGallery}
      deleteOn={g.expiresAt ? shortDate(lastDay(g.expiresAt)) : null}
    />
  );
  return (
    <main className="mx-auto flex min-h-dvh max-w-[1440px] flex-col gap-4 bg-canvas px-3.5 pt-4 pb-16 text-graphite md:gap-5 md:px-12 md:pt-6">
      <header className="hidden items-center justify-between md:flex">
        <div className="flex items-center gap-2.5">
          <span className="flex size-[34px] items-center justify-center rounded-[10px] bg-sage text-[15px] font-semibold">
            T
          </span>
          <span className="text-lg font-semibold tracking-[-0.02em]">tetra</span>
        </div>
        <span className="text-[13px] font-medium text-graphite-2">
          Galeri privat · hanya dengan link
        </span>
      </header>
      {/* Kepala galeri (#366): sampul besar berganti + judul & info, masa simpan & bagikan di kaki kolom kanan. */}
      <section className="grid grid-cols-1 gap-5 rounded-[32px] bg-surface p-3 shadow-soft md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] md:gap-8 md:p-4">
        <CoverSlides photos={covers} className="aspect-[3/2] w-full rounded-[24px]" />
        <div className="flex min-w-0 flex-col justify-between gap-6 px-2 pb-2 md:px-0 md:py-3 md:pr-3">
          <div className="flex flex-col items-start gap-4">
            {g.tagline && (
              <span className="rounded-full bg-sage px-3 py-1 text-[12px] font-medium whitespace-nowrap md:text-[13px]">
                {g.tagline}
              </span>
            )}
            <h1 className="text-[34px] leading-[1.04] font-semibold tracking-[-0.035em] text-balance break-words md:text-[52px] md:leading-[1.02]">
              {g.name}
            </h1>
            <MetaList
              items={[
                { icon: CalendarDays, text: dayDate(g.date) },
                ...(g.location ? [{ icon: MapPin, text: g.location }] : []),
                { icon: Images, text: `${count} sesi foto`, testId: "photo-count" },
              ]}
            />
          </div>
          <div className="flex flex-col gap-4 border-t border-hairline pt-5">
            {left !== null && g.daysTotal && g.expiresAt ? (
              <div className="flex min-w-0 items-center gap-3.5">
                <DaysRing left={left} total={g.daysTotal} />
                <div className="flex min-w-0 flex-col">
                  <span className="flex items-center gap-1.5 text-[13px] font-medium text-graphite-2">
                    <Hourglass size={14} strokeWidth={2} aria-hidden />
                    Galeri tersedia sampai
                  </span>
                  <span className="text-[16px] font-semibold tracking-[-0.01em]">
                    {dayTs(lastDay(g.expiresAt))}
                  </span>
                  <span className="text-[12px] leading-snug text-graphite-2">
                    Simpan fotonya sampai tanggal ini, setelah itu dihapus.
                  </span>
                </div>
              </div>
            ) : (
              <span className="text-[14px] text-graphite-2">Galeri privat · hanya dengan link</span>
            )}
            {driveOn ? (
              <DriveBackup token={token} initial={await driveStatus(g.eventId)}>
                {settings}
              </DriveBackup>
            ) : (
              settings
            )}
          </div>
        </div>
      </section>
      <GalleryView token={token} photos={g.photos} stripRatio={g.stripRatio} />
      {promo && <GuestPromo promo={promo} client />}
    </main>
  );
}

/** Cincin sisa hari: angka besar di tengah, lingkar blush menyusut mendekati hari hapus. */
function DaysRing({ left, total }: { left: number; total: number }) {
  const r = 30;
  const c = 2 * Math.PI * r;
  const frac = Math.min(1, Math.max(0, left / total));
  return (
    <div className="relative size-[68px] flex-none">
      <svg viewBox="0 0 76 76" className="size-full -rotate-90" aria-hidden>
        <circle cx="38" cy="38" r={r} fill="none" stroke="var(--blush-soft)" strokeWidth="7" />
        <circle
          cx="38"
          cy="38"
          r={r}
          fill="none"
          stroke="var(--blush-deep)"
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={`${c * frac} ${c}`}
        />
      </svg>
      <span className="absolute inset-0 flex flex-col items-center justify-center leading-none">
        <span className="text-[21px] font-semibold tabular-nums">{left}</span>
        <span className="mt-0.5 text-[10px] font-medium text-graphite-2">hari</span>
      </span>
    </div>
  );
}

/** Galeri yang masa simpannya berakhir: pemberitahuan + foto pilihan yang tetap disimpan (#379). */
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
