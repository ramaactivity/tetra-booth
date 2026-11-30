import { QrCode } from "@tetra/ui";
import { Check, Printer, Trash } from "lucide-react";
import { useEffect, useState } from "react";
import { copy } from "../copy";

const t = copy.result;
/** Halaman tamu `/s/{id}` (sama dengan booth); QR bisa di-scan sebelum foto terunggah (desain B02). */
export const GUEST_BASE = "https://booth.tetraphoto.com/s/";

/**
 * M05: hasil berbingkai + QR + nomor ambil cetakan (mockup v3, panel peach seperti A08). Kembali ke kamera sendiri
 * setelah `seconds`; jepretan berikutnya langsung memotong layar ini (diatur App).
 */
export function Result({
  sessionId,
  stripUrl,
  pickupCode,
  seconds,
  printed,
  onPrint,
  onDiscard,
  onDone,
}: {
  sessionId: string;
  stripUrl: string;
  pickupCode: string;
  seconds: number;
  printed: boolean;
  onPrint: () => void;
  onDiscard: () => void;
  onDone: () => void;
}) {
  const [left, setLeft] = useState(seconds);
  useEffect(() => {
    if (left <= 0) return onDone();
    const id = setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [left, onDone]);

  return (
    <section className="absolute inset-0 bg-paper" data-screen="result">
      <div className="absolute inset-y-0 left-0 w-[912px] border-r-[2.5px] border-ink bg-peach" />
      <div className="layered absolute top-14 left-11 grid aspect-[3/2] w-[816px] place-items-center overflow-hidden rounded-md border-[2.5px] border-ink bg-white [--lx:12px]">
        <img src={stripUrl} alt="" className="absolute inset-0 size-full object-contain" />
      </div>
      <div className="layered absolute top-14 left-[950px] w-[290px] overflow-hidden rounded-[30px] border-[2.5px] border-ink bg-white [--lx:10px]">
        <div className="px-[18px] pt-[22px] pb-5">
          <h1 className="px-1 text-[30px] leading-[1.02] font-extrabold tracking-[-0.035em] text-balance">
            {t.scan}
          </h1>
          <div className="mt-4 grid place-items-center">
            <QrCode url={`${GUEST_BASE}${sessionId}`} size={250} />
          </div>
        </div>
        <div className="border-t-[2.5px] border-ink bg-peach px-[22px] pt-4 pb-[18px]">
          <small className="text-[15px] font-bold text-text-3">{t.pickup}</small>
          <b className="mt-0.5 block font-mono text-[50px] leading-none font-medium tracking-[-0.02em]">
            {pickupCode}
          </b>
          <p className="mt-2 text-[15px] font-semibold text-text-3">{t.pickupHint}</p>
        </div>
      </div>
      <div className="absolute inset-x-10 bottom-9 flex items-center justify-between">
        <button
          type="button"
          onClick={onDiscard}
          className="flex h-[68px] items-center gap-3 rounded-[22px] border-[2.5px] border-dashed border-ink bg-coral px-[30px] text-[22px] font-extrabold"
        >
          <Trash size={24} strokeWidth={2.25} />
          {t.discard}
        </button>
        <span className="grid justify-items-center gap-2.5 text-[17px] font-semibold text-text-2">
          {t.back(left)}
          <span className="h-2 w-[260px] overflow-hidden rounded-full bg-line-soft">
            <i
              className="block h-full rounded-full bg-ink"
              style={{ width: `${(left / seconds) * 100}%` }}
            />
          </span>
        </span>
        <button
          type="button"
          onClick={onPrint}
          disabled={printed}
          className={`flex h-[72px] items-center gap-3 rounded-[22px] border-[2.5px] border-ink px-9 text-[22px] font-extrabold ${printed ? "bg-mint-soft" : "layered bg-butter [--lx:7px]"}`}
        >
          {printed ? <Check size={24} strokeWidth={3} /> : <Printer size={26} strokeWidth={2.25} />}
          {printed ? t.printed : t.print}
        </button>
      </div>
    </section>
  );
}
