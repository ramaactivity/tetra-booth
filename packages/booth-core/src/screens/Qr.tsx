import { useEffect, useState } from "react";
import { copy } from "../copy";
import { QrCode } from "../ui";
import { Knob, V4Button } from "../v4";

/** Perkiraan waktu keluar per lembar (DNP ±8–15 s). ponytail: konstanta, ganti dengan status spooler kalau ada. */
export const PRINT_SEC_PER_SHEET = 12;

/**
 * Cetakan tertunda (A11, mockup v4 10): printer gagal → tenang, jujur, tamu tetap scan QR, ada jalan keluar.
 * Selain kondisi ini, sesudah cetak tamu tetap di layar hasil (Hasil, #354).
 */
export function Qr({
  url,
  sheets,
  counting,
  seconds,
  onDone,
}: {
  url: string;
  sheets: number;
  /** Hitung mundur kembali ke awal berjalan (fase qr). */
  counting: boolean;
  seconds: number;
  onDone: () => void;
}) {
  const [left, setLeft] = useState(seconds);
  useEffect(() => {
    if (!counting) return;
    setLeft(seconds);
    const t = setInterval(() => setLeft((n) => Math.max(0, n - 1)), 1000);
    return () => clearInterval(t);
  }, [counting, seconds]);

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
        <div className="flex flex-col items-center gap-6 rounded-[40px] bg-surface px-10 pt-9 pb-10 shadow-soft">
          <h2 className="text-[32px] font-semibold tracking-[-0.015em] whitespace-nowrap">
            {copy.print.scanWhile}
          </h2>
          <QrCode url={url} size={340} />
        </div>
        <p className="mt-5 text-center text-[24px] text-graphite-2">{copy.print.digital}</p>
      </section>
      <div className="absolute right-10 bottom-[72px]">
        <V4Button onClick={onDone} knob={<Knob left={left} total={seconds} />}>
          {copy.qr.done}
        </V4Button>
      </div>
    </main>
  );
}
