import { PAYMENT_EXPIRES_MS, type PaymentCreateResponse } from "@tetra/shared";
import { Check, Printer, TimerOff, WifiOff, X } from "lucide-react";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { copy } from "../copy";
import { errText } from "../errors";
import { mmss, rupiah } from "../format";
import { usePlatform } from "../PlatformContext";
import { QrCode } from "../ui";
import { Tri, V4Button } from "../v4";
import { PhotoboxSteps } from "./LayoutSelect";

export const POLL_MS = 2000;
/** Layar "QR habis" / "hubungi crew" ditinggal tamu → tutup sendiri (audit 15 Des: dulu menunggu selamanya). */
export const PAY_IDLE_MS = 60_000;
/** QR lewat masa berlaku tanpa status akhir (mis. internet putus) → dianggap habis setelah jeda ini. */
const LATE_MS = 60_000;
const t = copy.payment;

type Line = { label: string; value: string };
type State =
  | { s: "creating" }
  /** `until` = batas QR menurut jam booth (sejak tagihan diterima), bukan `expiresAt` server: jam laptop bisa meleset. */
  | { s: "waiting"; bill: PaymentCreateResponse; until: number }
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
  onIdle = onCancel,
  stage,
}: {
  request: { eventId: string; sessionId: string; layoutId: string; extraPrints?: number };
  /** Rincian di atas total (A3): paket + "1 lembar cetak Termasuk", atau tambahan lembar. */
  lines: Line[];
  onPaid: (paymentId: string, amount: number) => void;
  onCancel: () => void;
  /** Layar habis/gagal ditinggal tamu (bawaan = onCancel). */
  onIdle?: () => void;
  /** Yang dibayar, di panggung sage kiri: frame pilihan (paket) atau cetakan asli (lembar tambahan). */
  stage?: ReactNode;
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
  const idle = useRef(onIdle);
  idle.current = onIdle;
  // Tagihan lembar tambahan: "batal" berarti cetak 1 lembar yang sudah dibayar, bukan membatalkan apa pun.
  const extraBill = !!request.extraPrints;

  const create = useCallback(() => {
    setSt({ s: "creating" });
    p.payments.create(req.current).then(
      (bill) => {
        console.info(`[payment] ${bill.paymentId} dibuat Rp${bill.amount}`);
        setSt({ s: "waiting", bill, until: Date.now() + PAYMENT_EXPIRES_MS });
      },
      (e: unknown) => {
        console.warn(`[payment] gagal membuat QRIS: ${errText(e)}`);
        setSt({ s: "error" });
      },
    );
  }, [p]);
  useEffect(create, [create]);

  const wait = st.s === "waiting" ? st : null;
  const bill = wait?.bill ?? null;
  const until = wait?.until ?? 0;
  useEffect(() => {
    if (!bill) return;
    let live = true;
    const tick = setInterval(() => {
      setNow(Date.now());
      if (Date.now() > until + LATE_MS) {
        console.warn(`[payment] ${bill.paymentId} lewat masa berlaku tanpa status akhir`);
        setSt({ s: "expired" });
      }
    }, 1000);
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
  }, [p, bill, until]);

  useEffect(() => {
    if (st.s !== "expired" && st.s !== "error") return;
    const id = setTimeout(() => idle.current(), PAY_IDLE_MS);
    return () => clearTimeout(id);
  }, [st.s]);

  // `now` baru diperbarui tiap detik: batasi supaya tidak sempat tampil "05:01".
  const left = bill ? Math.min(PAYMENT_EXPIRES_MS, until - now) : 0;
  const Bye = extraBill ? Printer : X;
  const total = bill?.amount;

  if (st.s === "expired" || st.s === "error") {
    const expired = st.s === "expired";
    return (
      <main className="grid h-full w-full place-items-center bg-canvas text-graphite">
        <div className="flex w-[1040px] flex-col items-center rounded-[40px] bg-surface px-20 py-20 text-center shadow-soft">
          <span className="grid size-[120px] place-items-center rounded-full bg-blush-soft text-blush-deep">
            {expired ? (
              <TimerOff size={56} strokeWidth={2} />
            ) : (
              <WifiOff size={56} strokeWidth={2} />
            )}
          </span>
          <h1 className="mt-10 text-[56px] leading-[1.08] font-semibold tracking-[-0.025em] text-balance">
            {expired ? t.expired : t.offline}
          </h1>
          {expired && <p className="mt-4 text-[32px] text-graphite-2">{t.expiredBody}</p>}
          <div className="mt-14 flex gap-5">
            <V4Button kind="secondary" onClick={onCancel}>
              {extraBill ? t.printOne : t.cancel}
            </V4Button>
            <V4Button onClick={create}>{expired ? t.retry : t.tryAgain}</V4Button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="relative h-full w-full bg-canvas text-graphite">
      {/* Panggung kiri = yang sedang dibayar (sama dengan pilih frame Cermin, jadi alurnya tidak terputus). */}
      <section className="absolute top-10 bottom-10 left-10 grid w-[660px] place-items-center rounded-[40px] bg-sage p-8">
        {stage}
      </section>

      <section className="absolute top-14 right-10 bottom-10 left-[740px] flex flex-col">
        <div className="flex h-[72px] shrink-0 items-center justify-between">
          <V4Button
            kind="secondary"
            small
            className={confirmCancel ? "bg-blush-soft! text-blush-deep! shadow-none!" : ""}
            onClick={() => (confirmCancel ? onCancel() : setConfirmCancel(true))}
          >
            <Bye size={26} strokeWidth={2} />
            {extraBill
              ? confirmCancel
                ? t.printOneSure
                : t.printOne
              : confirmCancel
                ? t.cancelSure
                : t.cancel}
          </V4Button>
          {/* Langkah hanya di jalur paket (pilih frame → bayar); tagihan tambahan di akhir sesi tidak "Langkah 4". */}
          {!extraBill && <PhotoboxSteps current={1} />}
        </div>

        <h1 className="mt-10 text-[56px] leading-[1.08] font-semibold tracking-[-0.025em]">
          {t.title}
        </h1>
        <p className="mt-2 text-[32px] text-graphite-2">{t.sub}</p>

        {/* Kartu tagihan: QR kiri, rincian & total kanan. */}
        <div className="mt-8 flex overflow-hidden rounded-[40px] bg-surface shadow-float">
          <div className="flex w-[460px] shrink-0 flex-col items-center px-8 pt-7 pb-6">
            <div className="flex w-full items-baseline justify-between">
              <span className="text-[32px] font-semibold tracking-[-0.015em]">QRIS</span>
              <span className="text-[20px] text-graphite-2">{t.brand}</span>
            </div>
            <div className="mt-4 grid size-[380px] place-items-center" data-testid="qris">
              {bill ? (
                <QrCode url={bill.qrString} size={380} />
              ) : (
                <div className="flex flex-col items-center gap-6">
                  <div className="size-[88px] animate-spin rounded-full border-[6px] border-hairline border-t-sage-deep motion-reduce:animate-none" />
                  <span className="text-[24px] text-graphite-2">{t.creating}</span>
                </div>
              )}
            </div>
            <span
              className={`mt-5 inline-flex h-12 items-center rounded-full px-5 text-[24px] font-medium tabular-nums ${bill && left <= 60_000 ? "bg-blush-soft text-blush-deep" : "bg-press"}`}
            >
              {bill ? `${t.validFor} ${mmss(left)}` : t.creating}
            </span>
          </div>
          <div className="flex min-w-0 flex-1 flex-col bg-press/60 px-10 py-8">
            {lines.map((l, i) => (
              <div
                key={l.label}
                className={`flex justify-between gap-6 py-4 text-[28px] ${i ? "text-graphite-2" : "font-medium"}`}
              >
                <span className="min-w-0">{l.label}</span>
                <span className="shrink-0 tabular-nums">{l.value}</span>
              </div>
            ))}
            <div className="mt-auto border-t-2 border-hairline pt-6">
              <span className="block text-[24px] text-graphite-2">{t.total}</span>
              <span
                data-testid="payment-total"
                className="mt-1 block text-[84px] leading-none font-semibold tracking-[-0.035em] tabular-nums"
              >
                {total === undefined ? "…" : rupiah(total)}
              </span>
            </div>
          </div>
        </div>

        <ol className="mt-8 flex gap-8 text-[24px] text-graphite-2">
          {t.steps.map((step, i) => (
            <li key={step} className="flex items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-press text-[20px] font-medium text-graphite tabular-nums">
                {i + 1}
              </span>
              {step}
            </li>
          ))}
        </ol>

        <div className="mt-auto flex items-center justify-between gap-6">
          <div className="flex items-center gap-4 text-[32px] font-medium" role="status">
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
            className={`max-w-[560px] text-right text-[24px] leading-snug ${confirmCancel ? "text-blush-deep" : "text-graphite-2"}`}
          >
            {confirmCancel ? (extraBill ? t.printOneWarn : t.cancelWarn) : t.paidHelp}
          </p>
        </div>
      </section>
    </main>
  );
}

/** Pembayaran berhasil (A4a): panggung frame yang sama + hitung mundur cincin seperti saat foto. */
export function Paid({
  amount,
  name,
  seconds,
  stage,
}: {
  amount: number;
  name: string;
  seconds: number;
  stage?: ReactNode;
}) {
  const [left, setLeft] = useState(seconds);
  useEffect(() => {
    const id = setInterval(() => setLeft((n) => Math.max(1, n - 1)), 1000);
    return () => clearInterval(id);
  }, []);
  const r = 96;
  const c = 2 * Math.PI * r;
  return (
    <main className="relative h-full w-full bg-canvas text-graphite">
      <section className="absolute top-10 bottom-10 left-10 grid w-[660px] place-items-center rounded-[40px] bg-sage p-8">
        {stage}
      </section>
      <section className="absolute top-10 right-10 bottom-10 left-[740px] flex flex-col justify-center">
        <span className="inline-flex h-[72px] items-center gap-3 self-start rounded-full bg-sage pr-8 pl-3 text-[32px] font-medium text-sage-deep">
          <span className="grid size-12 place-items-center rounded-full bg-sage-deep text-[#f6f7f3]">
            <Check size={28} strokeWidth={2.5} />
          </span>
          {rupiah(amount)}
        </span>
        <h1 className="mt-8 text-[84px] leading-[1.02] font-semibold tracking-[-0.035em]">
          {t.success}
        </h1>
        <p className="mt-4 text-[32px] text-graphite-2">{name}</p>
        <Tri className="mt-8" />
        <div className="mt-14 flex items-center gap-10">
          <div className="relative grid size-[216px] shrink-0 place-items-center rounded-full bg-surface shadow-soft">
            <svg viewBox="0 0 216 216" aria-hidden className="absolute inset-0 -rotate-90">
              <circle
                cx="108"
                cy="108"
                r={r}
                fill="none"
                strokeWidth="12"
                className="stroke-hairline"
              />
              <circle
                cx="108"
                cy="108"
                r={r}
                fill="none"
                strokeWidth="12"
                strokeLinecap="round"
                strokeDasharray={c}
                strokeDashoffset={c * (1 - left / seconds)}
                className="stroke-sage-deep transition-[stroke-dashoffset] duration-1000 ease-linear"
              />
            </svg>
            <span className="relative text-[120px] leading-none font-semibold tracking-[-0.05em] tabular-nums">
              {left}
            </span>
          </div>
          <div>
            <p className="text-[40px] leading-tight font-semibold tracking-[-0.015em]">{t.ready}</p>
            <p className="mt-2 text-[32px] text-graphite-2">{t.startsIn}</p>
          </div>
        </div>
      </section>
    </main>
  );
}
