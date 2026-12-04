import type { PaymentCreateResponse } from "@tetra/shared";
import { Check, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { copy } from "../copy";
import { errText } from "../errors";
import { mmss, rupiah } from "../format";
import { usePlatform } from "../PlatformContext";
import { QrCode } from "../ui";
import { Knob, Tri, V4Button } from "../v4";
import { PhotoboxSteps } from "./LayoutSelect";

export const POLL_MS = 2000;
const t = copy.payment;

type Line = { label: string; value: string };
type State =
  | { s: "creating" }
  | { s: "waiting"; bill: PaymentCreateResponse }
  | { s: "expired" }
  | { s: "error" };

/**
 * Bayar QRIS (A3/A4b, FSD §1.12): buat tagihan → QR + total + hitung mundur → cek status tiap 2 dtk.
 * Kedaluwarsa → buat ulang; tanpa internet → "hubungi crew", tidak ada jalur bypass.
 */
export function Payment({
  request,
  lines,
  onPaid,
  onCancel,
}: {
  request: { eventId: string; sessionId: string; layoutId: string; extraPrints?: number };
  /** Rincian di atas total (A3): paket + "1 lembar cetak Termasuk", atau tambahan lembar. */
  lines: Line[];
  onPaid: (paymentId: string, amount: number) => void;
  onCancel: () => void;
}) {
  const p = usePlatform();
  const [st, setSt] = useState<State>({ s: "creating" });
  const [now, setNow] = useState(Date.now());
  // Batalkan dua langkah (audit UX): tamu yang sudah transfer tidak membatalkan tanpa sengaja.
  const [confirmCancel, setConfirmCancel] = useState(false);
  useEffect(() => {
    if (!confirmCancel) return;
    const id = setTimeout(() => setConfirmCancel(false), 6000);
    return () => clearTimeout(id);
  }, [confirmCancel]);
  const req = useRef(request);
  const paid = useRef(onPaid);
  paid.current = onPaid;

  const create = useCallback(() => {
    setSt({ s: "creating" });
    p.payments.create(req.current).then(
      (bill) => {
        console.info(`[payment] ${bill.paymentId} dibuat Rp${bill.amount}`);
        setSt({ s: "waiting", bill });
      },
      (e: unknown) => {
        console.warn(`[payment] gagal membuat QRIS: ${errText(e)}`);
        setSt({ s: "error" });
      },
    );
  }, [p]);
  useEffect(create, [create]);

  const bill = st.s === "waiting" ? st.bill : null;
  useEffect(() => {
    if (!bill) return;
    let live = true;
    const tick = setInterval(() => setNow(Date.now()), 1000);
    const poll = setInterval(() => {
      p.payments.status(bill.paymentId).then(
        (status) => {
          if (!live) return;
          // Hanya status akhir yang dicatat (polling tiap beberapa detik, log tidak banjir).
          if (status !== "pending") console.info(`[payment] ${bill.paymentId} ${status}`);
          if (status === "paid") paid.current(bill.paymentId, bill.amount);
          else if (status !== "pending") setSt({ s: "expired" });
        },
        (e: unknown) => console.warn(`[payment] cek status gagal: ${errText(e)}`),
      );
    }, POLL_MS);
    return () => {
      live = false;
      clearInterval(tick);
      clearInterval(poll);
    };
  }, [p, bill]);

  const left = bill ? new Date(bill.expiresAt).getTime() - now : 0;
  const total = bill?.amount;

  if (st.s === "expired" || st.s === "error") {
    const expired = st.s === "expired";
    return (
      <main className="grid h-full w-full place-items-center bg-canvas text-graphite">
        <div className="flex w-[1040px] flex-col items-center rounded-[40px] bg-surface px-20 py-20 text-center shadow-soft">
          <span className="grid size-[120px] place-items-center rounded-full bg-blush-soft text-[56px] font-semibold text-blush-deep">
            !
          </span>
          <h1 className="mt-10 text-[56px] leading-[1.08] font-semibold tracking-[-0.025em] text-balance">
            {expired ? t.expired : t.offline}
          </h1>
          {expired && <p className="mt-4 text-[32px] text-graphite-2">{t.expiredBody}</p>}
          <div className="mt-14 flex gap-5">
            <V4Button kind="secondary" onClick={onCancel}>
              {t.cancel}
            </V4Button>
            <V4Button onClick={create}>{expired ? t.retry : t.tryAgain}</V4Button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="relative h-full w-full bg-canvas text-graphite">
      {/* Panel kiri (kerangka v4, sama dengan pilih frame Cermin): QR di atas kertas putih. */}
      <section className="absolute top-10 bottom-10 left-10 grid w-[660px] place-items-center rounded-[40px] bg-sage">
        <div className="flex w-[560px] flex-col items-center rounded-[40px] bg-surface px-10 pt-10 pb-8 shadow-float">
          <div className="flex w-full items-baseline justify-between">
            <span className="text-[40px] font-semibold tracking-[-0.015em]">QRIS</span>
            <span className="text-[24px] text-graphite-2">{t.brand}</span>
          </div>
          <div className="mt-6 grid h-[480px] place-items-center" data-testid="qris">
            {bill ? (
              <QrCode url={bill.qrString} size={480} />
            ) : (
              <div className="flex flex-col items-center gap-6">
                <div className="size-[96px] animate-spin rounded-full border-[6px] border-hairline border-t-sage-deep motion-reduce:animate-none" />
                <span className="text-[32px] text-graphite-2">{t.creating}</span>
              </div>
            )}
          </div>
          <p className="mt-6 h-10 text-[32px] font-medium tabular-nums">
            {bill ? `${t.validFor} ${mmss(left)}` : ""}
          </p>
        </div>
      </section>

      <section className="absolute top-14 right-10 bottom-10 left-[740px] flex flex-col">
        <div className="flex h-[72px] shrink-0 items-center justify-between">
          <V4Button
            kind="secondary"
            small
            className={confirmCancel ? "bg-blush-soft! text-blush-deep! shadow-none!" : ""}
            onClick={() => (confirmCancel ? onCancel() : setConfirmCancel(true))}
          >
            <X size={26} strokeWidth={2} />
            {confirmCancel ? t.cancelSure : t.cancel}
          </V4Button>
          <PhotoboxSteps current={request.extraPrints ? 3 : 1} />
        </div>

        <h1 className="mt-12 text-[56px] leading-[1.08] font-semibold tracking-[-0.025em]">
          {t.title}
        </h1>
        <div className="mt-8 rounded-[40px] bg-surface px-10 py-4 shadow-soft">
          {lines.map((l, i) => (
            <div
              key={l.label}
              className={`flex justify-between py-5 text-[32px] ${i ? "border-t border-hairline text-graphite-2" : "font-medium"}`}
            >
              <span>{l.label}</span>
              <span className="tabular-nums">{l.value}</span>
            </div>
          ))}
          <div className="flex items-baseline justify-between border-t-2 border-hairline pt-6 pb-4">
            <span className="text-[32px] font-medium">{t.total}</span>
            <span
              data-testid="payment-total"
              className="text-[56px] leading-none font-semibold tracking-[-0.025em] tabular-nums"
            >
              {total === undefined ? "…" : rupiah(total)}
            </span>
          </div>
        </div>

        <ol className="mt-10 flex flex-col gap-5 text-[32px]">
          {t.steps.map((step, i) => (
            <li key={step} className="flex items-center gap-6">
              <span className="grid size-14 shrink-0 place-items-center rounded-full bg-press text-[24px] font-medium tabular-nums">
                {i + 1}
              </span>
              {step}
            </li>
          ))}
        </ol>

        <div className="mt-auto flex flex-col gap-4">
          <div className="flex items-center gap-5 text-[32px] font-medium" role="status">
            <span className="flex gap-2">
              {[0, 1, 2].map((i) => (
                <span
                  key={i}
                  style={{ animationDelay: `${i * 200}ms` }}
                  className="size-3.5 animate-pulse rounded-full bg-sage-deep motion-reduce:animate-none"
                />
              ))}
            </span>
            {t.waiting}
          </div>
          <p
            className={`rounded-[28px] px-8 py-5 text-[24px] leading-snug ${confirmCancel ? "bg-blush-soft text-blush-deep" : "bg-press text-graphite-2"}`}
          >
            {confirmCancel ? t.cancelWarn : t.paidHelp}
          </p>
        </div>
      </section>
    </main>
  );
}

/** Pembayaran berhasil (A4a); sesi mulai setelah hitung mundur. */
export function Paid({ amount, name, seconds }: { amount: number; name: string; seconds: number }) {
  const [left, setLeft] = useState(seconds);
  useEffect(() => {
    const id = setInterval(() => setLeft((n) => Math.max(1, n - 1)), 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <main className="grid h-full w-full place-items-center bg-canvas text-graphite">
      <div className="flex w-[1040px] flex-col items-center rounded-[40px] bg-surface px-20 py-20 text-center shadow-soft">
        <span className="grid size-[144px] place-items-center rounded-full bg-sage text-sage-deep">
          <Check size={72} strokeWidth={2.25} />
        </span>
        <h1 className="mt-10 text-[84px] leading-none font-semibold tracking-[-0.035em] whitespace-nowrap">
          {t.success}
        </h1>
        <p className="mt-6 text-[32px] text-graphite-2 tabular-nums">
          {rupiah(amount)} · {name}
        </p>
        <Tri className="mt-10" />
        <p className="mt-10 flex items-center justify-center gap-5 text-[32px] font-medium">
          {t.startsIn}
          <Knob left={left} total={seconds} />
        </p>
      </div>
    </main>
  );
}
