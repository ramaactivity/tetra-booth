import { Check, Printer } from "lucide-react";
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
  return (
    <main className="relative h-full w-full bg-canvas text-graphite">
      {stripUrl && (
        <section className="absolute top-10 bottom-10 left-10 flex w-[600px] items-center justify-center rounded-[40px] bg-sage p-12 portrait:static portrait:m-10 portrait:h-[40%] portrait:w-auto">
          <StripZoom
            src={stripUrl}
            onZoom={onZoom}
            className="max-h-[900px] max-w-[460px] min-h-0 rounded-md bg-print object-contain shadow-float portrait:max-h-full"
          />
        </section>
      )}
      <section
        className={`absolute top-10 right-10 flex gap-10 ${stripUrl ? "left-[720px]" : "left-10 justify-center"} portrait:static portrait:flex-col portrait:px-10`}
      >
        <div className="w-[540px] shrink-0">
          {qrCard(copy.qr.title)}
          {brand && (
            <p className="mt-5 text-center text-[24px] font-medium text-graphite-2">
              {copy.qr.brand(brand)}
            </p>
          )}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-6">
          {/* Status cetak apa adanya (bukan bar progres tebakan). */}
          <div className="rounded-[40px] bg-sage px-10 py-9">
            <div className="flex items-center gap-5">
              <span className="grid size-16 shrink-0 place-items-center rounded-full bg-surface">
                {printing && print === "done" ? (
                  <Check size={32} strokeWidth={2.25} className="text-sage-deep" />
                ) : (
                  <Printer size={32} strokeWidth={2} />
                )}
              </span>
              <div>
                <p className="text-[40px] font-semibold tracking-[-0.015em]">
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
          </div>
          <p className="px-2 text-[24px] leading-[1.45] text-graphite-2">{copy.qr.offline}</p>
        </div>
      </section>
      <div className="absolute right-10 bottom-[72px]">{done}</div>
    </main>
  );
}
