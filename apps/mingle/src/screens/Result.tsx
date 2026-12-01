import { QrCode } from "@tetra/ui";
import { Check, Hand, Printer, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { copy } from "../copy";
import { Btn } from "../ui";

const t = copy.result;
/** Halaman tamu `/s/{id}` (sama dengan booth); QR bisa di-scan sebelum foto terunggah (desain B02). */
export const GUEST_BASE = "https://booth.tetraphoto.com/s/";

/**
 * M05: hasil berbingkai + QR + nomor ambil cetakan (mockup v4 Lembut, panggung sage). Kembali ke kamera sendiri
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
    <section className="absolute inset-0 bg-canvas text-graphite tabular-nums" data-screen="result">
      <div className="absolute top-8 bottom-[120px] left-8 grid w-[780px] place-items-center rounded-[44px] bg-sage">
        <img
          src={stripUrl}
          alt=""
          className="max-h-[568px] max-w-[708px] rounded-md bg-print shadow-float"
        />
      </div>
      <div className="absolute top-8 right-8 left-[844px] grid gap-4">
        <div className="grid justify-items-center gap-[18px] rounded-[36px] bg-surface px-6 pt-[26px] pb-7 shadow-soft">
          <h1 className="text-2xl font-semibold tracking-[-0.025em]">{t.scan}</h1>
          <QrCode url={`${GUEST_BASE}${sessionId}`} size={268} />
        </div>
        <div className="rounded-[36px] bg-surface px-7 pt-[22px] pb-6 shadow-soft">
          <small className="block text-[15px] font-medium text-graphite-2">{t.pickup}</small>
          <b className="mt-0.5 block text-[58px] leading-[1.05] font-semibold tracking-[-0.035em]">
            {pickupCode}
          </b>
          <p className="mt-1.5 flex items-center gap-2 text-base font-medium text-graphite-2">
            <Hand size={18} className="text-graphite" />
            {t.pickupHint}
          </p>
        </div>
      </div>
      <div className="absolute inset-x-8 bottom-7 flex h-[72px] items-center justify-between">
        <Btn icon={<Trash2 size={21} />} onClick={onDiscard}>
          {t.discard}
        </Btn>
        <span
          role="timer"
          className="grid justify-items-center gap-2.5 text-[15px] font-medium text-graphite-2"
        >
          {t.back(left)}
          <span className="h-[5px] w-60 overflow-hidden rounded-full bg-hairline">
            <i
              className="block h-full rounded-full bg-graphite"
              style={{ width: `${(left / seconds) * 100}%` }}
            />
          </span>
        </span>
        {printed ? (
          // Sudah masuk antrean: konfirmasi tenang (sage), bukan tombol yang tampak mati.
          <button
            type="button"
            disabled
            className="inline-flex h-[72px] w-[404px] items-center justify-between rounded-full bg-sage pr-2.5 pl-8 text-[22px] font-semibold tracking-[-0.015em] text-graphite"
          >
            {t.printed}
            <span className="grid size-[52px] place-items-center rounded-full bg-surface text-sage-deep">
              <Check size={22} strokeWidth={2.6} />
            </span>
          </button>
        ) : (
          <Btn primary knob={<Printer size={22} />} onClick={onPrint} className="w-[404px]">
            {t.print}
          </Btn>
        )}
      </div>
    </section>
  );
}
