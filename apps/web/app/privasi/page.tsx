import { Mail, MessageCircle } from "lucide-react";
import type { Metadata } from "next";
import { waLink } from "@/lib/contact";
import { copy } from "@/lib/copy";

const t = copy.privacy;

export const metadata: Metadata = {
  title: `${t.title} · Tetra Photobooth`,
  description: t.intro,
};

type Section = { h: string; items: readonly string[]; note?: string };

function Block({ s, tone }: { s: Section; tone?: "card" | undefined }) {
  return (
    <section
      className={`flex flex-col gap-3 ${tone ? "rounded-[24px] bg-surface p-6 shadow-soft md:p-7" : ""}`}
    >
      <h2 className="text-[20px] font-semibold tracking-[-0.015em]">{s.h}</h2>
      <ul className="flex max-w-[68ch] flex-col gap-2.5">
        {s.items.map((x) => (
          <li key={x} className="flex gap-3 text-[16px] leading-[1.65] text-pretty text-graphite-2">
            <span aria-hidden className="mt-[0.7em] size-1.5 flex-none rounded-full bg-sage-deep" />
            <span>{x}</span>
          </li>
        ))}
      </ul>
      {s.note && (
        <p
          className={`max-w-[68ch] rounded-[16px] px-4 py-3 text-[15px] leading-[1.6] font-medium text-pretty ${tone ? "bg-canvas" : "bg-sage/50"}`}
        >
          {s.note}
        </p>
      )}
    </section>
  );
}

/**
 * Kebijakan privasi (#373). Dibutuhkan layar izin Google untuk Simpan ke Google Drive; ditautkan dari kaki beranda.
 * Halaman baca: judul di kiri (melekat di layar lebar), isi di kanan selebar ±68 karakter supaya enak dibaca.
 */
export default function PrivacyPage() {
  return (
    <main className="min-h-dvh bg-canvas text-graphite">
      <div className="mx-auto grid max-w-[1120px] gap-10 px-5 py-10 md:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-16 lg:py-16">
        <header className="flex flex-col gap-4 lg:sticky lg:top-16 lg:self-start">
          <a href="/" className="flex items-center gap-2.5 no-underline">
            <span className="flex size-[34px] items-center justify-center rounded-[9px] border-[1.5px] border-hairline bg-sage text-[15px] font-semibold">
              T
            </span>
            <span className="text-lg font-semibold tracking-[-0.02em]">tetra</span>
          </a>
          <h1 className="text-[34px] leading-[1.1] font-semibold tracking-[-0.03em] md:text-[44px]">
            {t.title}
          </h1>
          <p className="text-[14px] text-graphite-2">{t.updated}</p>
          <p className="max-w-[60ch] text-[16px] leading-[1.65] text-pretty text-graphite-2">
            {t.intro}
          </p>
        </header>
        <div className="flex flex-col gap-10">
          {t.sections.map((s) => (
            <Block key={s.h} s={s} tone={s.h === "Simpan ke Google Drive" ? "card" : undefined} />
          ))}
          <Block s={t.googleEn} tone="card" />
          <section className="flex flex-col gap-4">
            <h2 className="text-[20px] font-semibold tracking-[-0.015em]">{t.contactH}</h2>
            <div className="flex flex-wrap gap-3">
              <a
                href={waLink("Halo Tetra, saya mau tanya soal data/foto saya.")}
                className="pressable flex h-12 items-center gap-2.5 rounded-full bg-graphite px-5 text-[15px] font-semibold whitespace-nowrap text-[#f6f7f3] no-underline"
              >
                <MessageCircle size={18} strokeWidth={2} aria-hidden />
                WhatsApp
              </a>
              <a
                href={`mailto:${t.email}`}
                className="pressable flex h-12 items-center gap-2.5 rounded-full bg-sage px-5 text-[15px] font-semibold whitespace-nowrap no-underline"
              >
                <Mail size={18} strokeWidth={2} aria-hidden />
                {t.email}
              </a>
            </div>
            <p className="max-w-[68ch] text-[15px] leading-[1.6] text-pretty text-graphite-2">
              {t.changes}
            </p>
          </section>
        </div>
      </div>
    </main>
  );
}
