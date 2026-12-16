import { ArrowLeft, Camera as CameraIcon, CircleAlert, Images, UserCog } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { designPreviews, type MingleEvent } from "../bundle";
import { copy } from "../copy";
import { Btn, Tri } from "../ui";

const t = copy.attract;
/** Tamu pergi tanpa memilih desain → kembali ke layar awal (sama dengan LAYOUT_IDLE_MS booth desktop). */
const PICK_IDLE_MS = 60_000;

/**
 * Layar awal Mode Event (#397, pola attract booth desktop): live view kamera mati sampai tamu mulai, supaya baterai
 * kamera & tablet tidak terkuras saat booth sepi. Acara 2–5 desain: tamu memilih desain dulu (pola LayoutSelect
 * booth, ukuran kanvas tablet), sentuh kartu = langsung mulai.
 */
export function Attract({
  event,
  pick,
  alert,
  onStart,
  onPick,
  onBack,
  onCrew,
  onGallery,
}: {
  event: MingleEvent;
  /** Layar pilih desain terbuka. */
  pick: boolean;
  alert: string | null;
  onStart: () => void;
  onPick: (id: string) => void;
  onBack: () => void;
  onCrew: () => void;
  /** Galeri foto acara (sama dengan "Lihat foto" layar awal booth); null = belum ada sesi. */
  onGallery: (() => void) | null;
}) {
  const [previews, setPreviews] = useState<Record<string, string> | null>(null);
  useEffect(() => {
    let live = true;
    void designPreviews(event)
      .then((p) => live && setPreviews(p))
      .catch((e: unknown) => console.warn("pratinjau desain gagal", e));
    return () => {
      live = false;
    };
  }, [event]);

  const back = useRef(onBack);
  back.current = onBack;
  useEffect(() => {
    if (!pick) return;
    const id = setTimeout(() => back.current(), PICK_IDLE_MS);
    return () => clearTimeout(id);
  }, [pick]);

  const crew = (
    <button
      type="button"
      aria-label={copy.live.crew}
      onClick={onCrew}
      className="pointer-events-auto absolute top-6 right-6 z-10 grid size-16 place-items-center rounded-full bg-surface text-graphite shadow-soft transition-transform duration-150 ease-[var(--ease-soft)] active:scale-[0.97]"
    >
      <UserCog size={24} />
    </button>
  );
  const alertPill = alert && (
    <div
      role="alert"
      data-testid="live-alert"
      className="absolute top-[18px] left-1/2 z-10 flex h-[60px] -translate-x-1/2 items-center gap-3 rounded-full bg-surface pr-[26px] pl-2 text-[21px] font-semibold tracking-[-0.02em] whitespace-nowrap text-graphite shadow-over"
    >
      <span className="grid size-11 place-items-center rounded-full bg-blush-soft text-blush-deep">
        <CircleAlert size={22} strokeWidth={2.4} />
      </span>
      {alert}
    </div>
  );

  if (pick) {
    const many = event.designs.length > 3;
    return (
      <section
        className="absolute inset-0 flex flex-col bg-canvas px-12 pt-8 pb-10 text-graphite portrait:px-8"
        data-screen="attract-pick"
      >
        {crew}
        <Btn icon={<ArrowLeft size={22} />} onClick={onBack} className="self-start">
          {t.back}
        </Btn>
        <h1 className="mt-8 text-[52px] leading-[1.04] font-semibold tracking-[-0.035em]">
          {t.chooseTitle}
        </h1>
        <p className="mt-2 text-[22px] font-medium text-graphite-2">{t.tapHint}</p>
        <div
          className={`mt-8 flex min-h-0 flex-1 gap-6 ${many ? "snap-x overflow-x-auto" : ""} portrait:grid portrait:grid-cols-2 portrait:content-start portrait:overflow-y-auto`}
        >
          {event.designs.map((d, i) => {
            const double = d.layout.paper === "2x6x2" || d.layout.paper === "3x4x2";
            const src = previews?.[d.id];
            return (
              <button
                key={d.id}
                type="button"
                data-testid="design-card"
                onClick={() => onPick(d.id)}
                className={`flex min-h-0 shrink-0 snap-start flex-col rounded-[32px] bg-surface p-3 text-left shadow-soft transition-transform duration-150 ease-[var(--ease-soft)] active:scale-[0.985] ${many ? "w-[360px]" : "flex-1"} portrait:h-[440px] portrait:w-auto`}
              >
                <div
                  className={`flex min-h-0 flex-1 items-center justify-center gap-4 rounded-[24px] p-6 ${i % 2 ? "bg-blush-soft" : "bg-sage"}`}
                >
                  {src &&
                    (double ? [0, 1] : [0]).map((k) => (
                      <img
                        key={k}
                        src={src}
                        alt=""
                        className="max-h-full max-w-full min-w-0 rounded-md object-contain shadow-float"
                      />
                    ))}
                </div>
                <div className="px-3 pt-4 pb-2">
                  <b className="block text-[24px] font-semibold tracking-[-0.02em]">{d.name}</b>
                  <span className="mt-0.5 block text-lg font-medium text-graphite-2">
                    {d.info || t.gets(d.layout.slots.length, d.layout.paper)}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    );
  }

  const shown = event.designs.slice(0, 3);
  return (
    <section
      className="pointer-events-none absolute inset-0 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] bg-canvas text-graphite portrait:grid-cols-1 portrait:grid-rows-[auto_minmax(0,1fr)]"
      data-screen="attract"
    >
      {/* Seluruh layar = tombol mulai (Fitts): tamu boleh menyentuh di mana saja; fokus keyboard di tombol terlihat. */}
      <button
        type="button"
        tabIndex={-1}
        aria-hidden
        onClick={onStart}
        className="pointer-events-auto absolute inset-0"
      />
      {crew}
      {alertPill}
      <div className="flex flex-col justify-center px-16 portrait:px-12 portrait:pt-28 portrait:pb-8">
        <p className="text-[22px] font-medium text-graphite-2">{event.tagline ?? t.welcome}</p>
        <h1 className="mt-3 line-clamp-3 text-[64px] leading-[1.02] font-semibold tracking-[-0.035em] text-balance">
          {event.name}
        </h1>
        <p className="mt-4 text-[22px] font-medium text-graphite-2">{event.date}</p>
        <Tri className="mt-5" />
        <Btn
          primary
          knob={<CameraIcon size={24} />}
          onClick={onStart}
          className="pointer-events-auto relative mt-10 self-start"
          data-testid="attract-start"
        >
          {t.start}
        </Btn>
        {onGallery && (
          <Btn
            icon={<Images size={22} />}
            onClick={onGallery}
            className="pointer-events-auto relative mt-4 self-start"
          >
            {t.gallery}
          </Btn>
        )}
      </div>
      <div className="flex min-h-0 items-center justify-center gap-6 p-10 pl-0 portrait:p-12 portrait:pt-0">
        <div className="flex h-full max-h-[620px] min-h-0 w-full items-center justify-center gap-5 rounded-[40px] bg-sage p-10">
          {shown.map((d) =>
            previews?.[d.id] ? (
              <img
                key={d.id}
                src={previews[d.id]}
                alt=""
                className="max-h-full min-w-0 flex-1 rounded-md object-contain shadow-float"
                style={{ maxWidth: `${100 / shown.length}%` }}
              />
            ) : null,
          )}
        </div>
      </div>
    </section>
  );
}
