import { Minus, Plus, Printer } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { copy } from "../copy";
import { rupiah } from "../format";
import { Knob, V4Button } from "../v4";
import { PhotoboxSteps } from "./LayoutSelect";
import { StripZoom } from "./StripZoom";

/** Tamu pergi tanpa memilih (M-019): tanpa sentuhan selama ini → event: QR tanpa cetak; photobox: cetak 1 yang sudah dibayar. */
export const PRINT_SELECT_IDLE_MS = 30_000;

export function PrintSelect({
  stripUrl,
  max,
  extraPrice,
  onSelect,
}: {
  stripUrl: string;
  max: number;
  /** Photobox (A7b): harga per lembar tambahan; lembar pertama termasuk paket. */
  extraPrice?: number | undefined;
  onSelect: (count: number) => void;
}) {
  const [n, setN] = useState(1);
  // Foto diperbesar = tamu masih melihat: timer pilih cetak berhenti, mulai ulang penuh saat ditutup.
  const [zoomed, setZoomed] = useState(false);
  const photobox = extraPrice !== undefined;
  const select = useRef(onSelect);
  select.current = onSelect;
  // biome-ignore lint/correctness/useExhaustiveDependencies: n sengaja, supaya timer mulai ulang saat tamu memilih
  useEffect(() => {
    // Hitung ulang tiap kali tamu mengubah jumlah. Mode event: waktu habis = tidak cetak (masukan Rama).
    // Photobox: lembar paket sudah dibayar → cetak 1, tanpa tagihan baru (DECISIONS #84).
    if (zoomed) return;
    const t = setTimeout(() => select.current(photobox ? 1 : 0), PRINT_SELECT_IDLE_MS);
    return () => clearTimeout(t);
  }, [n, photobox, zoomed]);
  // Sisa detik sebelum waktu habis (lencana di tombol yang terjadi kalau tamu diam, desain v4).
  const total = PRINT_SELECT_IDLE_MS / 1000;
  const [left, setLeft] = useState(total);
  // biome-ignore lint/correctness/useExhaustiveDependencies: n & zoomed memulai ulang hitungan, sama dengan timer di atas
  useEffect(() => {
    setLeft(total);
    if (zoomed) return;
    const t = setInterval(() => setLeft((x) => Math.max(0, x - 1)), 1000);
    return () => clearInterval(t);
  }, [n, zoomed, total]);
  const step =
    "grid size-[104px] place-items-center rounded-full bg-press text-graphite transition-transform duration-150 active:scale-[0.97] active:bg-sage disabled:opacity-35";
  return (
    <main className="relative h-full w-full bg-canvas text-graphite portrait:flex portrait:flex-col">
      <section
        className={`absolute top-10 bottom-10 left-10 flex w-[600px] items-center justify-center rounded-[40px] p-12 ${photobox ? "bg-blush-soft" : "bg-sage"} portrait:static portrait:m-10 portrait:h-[42%] portrait:w-auto`}
      >
        <StripZoom
          src={stripUrl}
          onZoom={setZoomed}
          frameClass="portrait:h-full"
          className="max-h-[900px] max-w-[460px] rounded-md bg-print shadow-float portrait:max-h-full"
        />
      </section>
      <section className="absolute top-14 right-10 left-[720px] flex flex-col portrait:static portrait:px-16 portrait:py-6">
        {photobox && <PhotoboxSteps current={3} />}
        <h1 className="mt-14 text-[84px] leading-[1.02] font-semibold tracking-[-0.035em]">
          {copy.print.title}
        </h1>
        {/* Mode event: batas & "gratis" disampaikan crew, tidak ditulis di layar (Rama 1 Des). */}
        <div className="mt-12 flex items-center gap-6 self-start rounded-full bg-surface p-3 shadow-soft">
          <button
            type="button"
            aria-label={copy.print.less}
            className={step}
            disabled={n <= 1}
            onClick={() => setN(n - 1)}
          >
            <Minus size={44} strokeWidth={2} />
          </button>
          <span className="w-[120px] text-center text-[84px] leading-none font-semibold tracking-[-0.035em] tabular-nums">
            {n}
          </span>
          <button
            type="button"
            aria-label={copy.print.more}
            className={step}
            disabled={n >= max}
            onClick={() => setN(n + 1)}
          >
            <Plus size={44} strokeWidth={2} />
          </button>
        </div>
        {photobox ? (
          <div className="mt-10 overflow-hidden rounded-[40px] bg-surface text-[32px] shadow-soft">
            <div className="flex justify-between px-10 py-6">
              <span>{copy.photobox.includedLine}</span>
              <span className="text-graphite-2">{rupiah(0)}</span>
            </div>
            {n > 1 && (
              <div className="flex justify-between border-t-2 border-hairline px-10 py-6">
                <span>{copy.payment.extraLine(n - 1, rupiah(extraPrice))}</span>
                <span>{rupiah((n - 1) * extraPrice)}</span>
              </div>
            )}
            <div className="flex justify-between border-t-2 border-hairline bg-blush-soft px-10 py-6 font-semibold">
              <span>{copy.photobox.extraTotal}</span>
              <span data-testid="extra-total">{rupiah((n - 1) * extraPrice)}</span>
            </div>
          </div>
        ) : (
          <p className="mt-8 text-[32px] text-graphite-2">{copy.print.keepQr}</p>
        )}
      </section>
      {/* Satu aksi utama kanan bawah; lencana waktu di tombol yang terjadi kalau tamu diam. */}
      <div className="absolute right-10 bottom-[72px] flex items-center gap-5 portrait:right-16">
        {photobox ? (
          <>
            {n > 1 && (
              <V4Button kind="secondary" onClick={() => onSelect(1)}>
                {copy.photobox.printOne}
              </V4Button>
            )}
            <V4Button
              onClick={() => onSelect(n)}
              knob={n > 1 ? undefined : <Knob left={left} total={total} />}
            >
              <Printer size={36} strokeWidth={2} />
              {n > 1 ? copy.photobox.payPrint : copy.photobox.printPaid}
            </V4Button>
          </>
        ) : (
          <>
            <V4Button
              kind="secondary"
              onClick={() => onSelect(0)}
              knob={<Knob left={left} total={total} quiet />}
            >
              {copy.print.skip}
            </V4Button>
            <V4Button onClick={() => onSelect(n)}>
              <Printer size={36} strokeWidth={2} />
              {copy.print.print}
            </V4Button>
          </>
        )}
      </div>
    </main>
  );
}
