import { Check, Maximize2, Printer } from "lucide-react";
import { useEffect, useState } from "react";
import { copy } from "../copy";
import { QrCode } from "../ui";
import { Knob, V4Button } from "../v4";
import { StripZoom } from "./StripZoom";

/** Perkiraan waktu keluar per lembar (DNP ±8–15 s). ponytail: konstanta, ganti dengan status spooler kalau ada. */
export const PRINT_SEC_PER_SHEET = 12;

/**
 * Layar cetak + QR ke halaman tamu (A8). Tampil sejak fase printing; QR langsung muncul walau offline
 * (FSD §1.11). Cetak gagal → A11: cetakan tertunda, tamu tetap scan QR (tanpa tombol, selesai lewat timer).
 */
export function Qr({
  url,
  stripUrl,
  sheets,
  counting,
  seconds,
  print,
  onDone,
  brand,
  onZoom,
  photoUrl,
  photoFilter,
  eventName,
  date,
}: {
  url: string;
  /** Tanpa strip (compose gagal) = tanpa cetak, hanya QR. */
  stripUrl: string | undefined;
  sheets: number;
  /** Hitung mundur kembali ke awal berjalan (fase qr). */
  counting: boolean;
  seconds: number;
  print: "pending" | "done" | "failed";
  onDone: () => void;
  /** Brand label event (#115), mis. "@tetraphoto". */
  brand?: string | undefined;
  /** Foto diperbesar dibuka/ditutup: sesi ditahan supaya tidak kembali ke awal saat tamu melihat. */
  onZoom?: (open: boolean) => void;
  /** Foto rombongan di kartu pulang (mockup v4 09): foto pertama sesi, dengan warna pilihan tamu. */
  photoUrl?: string | undefined;
  photoFilter?: string | undefined;
  eventName: string;
  date: string;
}) {
  const [left, setLeft] = useState(seconds);
  useEffect(() => {
    if (!counting) return;
    setLeft(seconds);
    const t = setInterval(() => setLeft((n) => Math.max(0, n - 1)), 1000);
    return () => clearInterval(t);
  }, [counting, seconds]);

  const done = (
    <V4Button onClick={onDone} knob={<Knob left={left} total={seconds} />}>
      {copy.qr.done}
    </V4Button>
  );
  const qrCard = (title: string) => (
    <div className="flex flex-col items-center gap-6 rounded-[40px] bg-surface px-10 pt-9 pb-10 shadow-soft">
      <h2 className="text-[32px] font-semibold tracking-[-0.015em] whitespace-nowrap">{title}</h2>
      <QrCode url={url} size={340} />
    </div>
  );

  // Cetakan tertunda (A11, mockup v4 10): tenang, jujur, tetap ada jalan keluar.
  if (stripUrl && print === "failed") {
    return (
      <main className="relative h-full w-full bg-canvas text-graphite">
        <section className="absolute top-10 bottom-10 left-10 flex w-[1040px] flex-col justify-center rounded-[40px] bg-blush-soft px-20 portrait:static portrait:m-10 portrait:w-auto portrait:py-16">
          <h1 className="text-[84px] leading-[1.02] font-semibold tracking-[-0.035em] text-balance">
            {copy.print.delayed}
          </h1>
          <p className="mt-6 max-w-[820px] text-[32px] leading-[1.4] text-graphite-2">
            {copy.print.delayedBody}
          </p>
          <dl className="mt-12 flex gap-16 text-[32px]">
            <div>
              <dt className="text-[24px] text-graphite-2">{copy.print.queue}</dt>
              <dd className="mt-1 font-semibold tabular-nums">{copy.print.sheets(sheets)}</dd>
            </div>
            <div>
              <dt className="text-[24px] text-graphite-2">{copy.print.status}</dt>
              <dd className="mt-1 font-semibold text-blush-deep">{copy.print.waitCrew}</dd>
            </div>
          </dl>
        </section>
        <section className="absolute top-10 right-10 left-[1120px] portrait:static portrait:px-10">
          {qrCard(copy.print.scanWhile)}
          <p className="mt-5 text-center text-[24px] text-graphite-2">{copy.print.digital}</p>
        </section>
        <div className="absolute right-10 bottom-[72px]">{done}</div>
      </main>
    );
  }

  const printing = sheets > 0;
  // Kartu pulang: foto rombongan + pita nama; diketuk = strip utuh layar penuh (strip-zoom).
  const card = (
    <div className="flex h-full w-full flex-col overflow-hidden rounded-[40px] bg-surface text-left shadow-soft">
      <div className="relative min-h-0 flex-1 bg-press">
        {photoUrl && (
          <img
            src={photoUrl}
            alt=""
            style={{ filter: photoFilter }}
            className="h-full w-full object-cover"
          />
        )}
        {stripUrl && (
          <span className="absolute right-6 bottom-6 grid size-16 place-items-center rounded-full bg-surface text-graphite shadow-soft">
            <Maximize2 size={26} strokeWidth={2} />
          </span>
        )}
      </div>
      <div className="flex h-[120px] shrink-0 items-center justify-between gap-8 px-12">
        <span className="truncate text-[40px] font-semibold tracking-[-0.015em]">{eventName}</span>
        <span className="shrink-0 text-[24px] text-graphite-2">{date}</span>
      </div>
    </div>
  );
  return (
    <main className="relative h-full w-full bg-canvas text-graphite">
      <section className="absolute top-10 bottom-10 left-10 flex w-[1120px] portrait:static portrait:m-10 portrait:h-[40%] portrait:w-auto">
        {stripUrl ? (
          <StripZoom src={stripUrl} onZoom={onZoom} className="" frameClass="h-full w-full">
            {card}
          </StripZoom>
        ) : (
          card
        )}
      </section>
      <section className="absolute top-10 right-10 bottom-[72px] left-[1200px] flex flex-col gap-6 portrait:static portrait:px-10">
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-6 rounded-[40px] bg-surface px-10 shadow-soft">
          <h2 className="text-[32px] font-medium whitespace-nowrap">{copy.qr.title}</h2>
          <QrCode url={url} size={340} />
          {brand && <p className="text-[24px] text-graphite-2">{copy.qr.brand(brand)}</p>}
        </div>
        {/* Status cetak apa adanya (bukan bar progres tebakan). */}
        <div className="flex items-center gap-6 rounded-[40px] bg-sage px-9 py-8">
          <span className="grid size-[72px] shrink-0 place-items-center rounded-full bg-surface">
            {printing && print === "done" ? (
              <Check size={30} strokeWidth={2.25} className="text-sage-deep" />
            ) : (
              <Printer size={30} strokeWidth={2} />
            )}
          </span>
          <div className="min-w-0">
            <p className="text-[32px] font-medium">
              {!printing
                ? copy.print.skipped
                : print === "done"
                  ? copy.print.done
                  : copy.print.busy}
            </p>
            <p className="text-[24px] text-graphite-2">
              {!printing
                ? copy.print.skippedBody
                : print === "done"
                  ? copy.print.take(sheets)
                  : copy.print.eta(sheets, sheets * PRINT_SEC_PER_SHEET)}
            </p>
          </div>
        </div>
        <V4Button
          onClick={onDone}
          knob={<Knob left={left} total={seconds} />}
          className="w-full shrink-0 justify-between! pl-14"
        >
          {copy.qr.done}
        </V4Button>
      </section>
    </main>
  );
}
