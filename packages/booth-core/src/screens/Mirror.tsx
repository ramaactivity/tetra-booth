import { ArrowUp, Pause, Play } from "lucide-react";
import { useEffect, useState } from "react";
import { copy } from "../copy";
import { Knob, V4Button } from "../v4";
import { DialogCard } from "./CancelSession";

const t = copy.mirror;

/**
 * "Ngaca dulu" (#254, permintaan tamu Rafi & Dinda): live view penuh sebelum foto pertama supaya tamu merapikan
 * baju & gaya, lalu tekan Mulai. Mulai sendiri setelah `seconds` supaya booth tidak tertahan.
 */
export function Mirror({
  seconds,
  live,
  held,
  onStart,
}: {
  seconds: number;
  live: boolean;
  /** Dialog Batal terbuka: timer sesi berhenti, angka ikut berhenti (lanjut = layar di-key ulang, mulai penuh). */
  held: boolean;
  onStart: () => void;
}) {
  const [left, setLeft] = useState(seconds);
  useEffect(() => {
    if (held) return;
    const t = setInterval(() => setLeft((n) => Math.max(0, n - 1)), 1000);
    return () => clearInterval(t);
  }, [held]);
  return (
    <div className="absolute inset-0">
      {!live && (
        <p className="absolute top-10 left-1/2 flex h-[72px] -translate-x-1/2 items-center rounded-full bg-graphite px-9 text-[32px] font-medium whitespace-nowrap text-white">
          {copy.countdown.preparing}
        </p>
      )}
      {/* v4 (mockup 03): satu bar padat di bawah — judul, letak kamera, Mulai dengan lencana waktu. Atas bebas. */}
      <div className="absolute bottom-10 left-1/2 flex -translate-x-1/2 items-center gap-12 rounded-full bg-surface py-3 pr-3 pl-14 text-graphite shadow-over">
        <div className="whitespace-nowrap">
          <p className="text-[40px] leading-tight font-semibold tracking-[-0.015em]">{t.title}</p>
          <p className="mt-1 flex items-center gap-2 text-[24px] text-graphite-2">
            <ArrowUp size={26} strokeWidth={2} />
            {t.hint}
          </p>
        </div>
        <V4Button onClick={onStart} knob={<Knob left={left} total={seconds} />}>
          <Play size={34} strokeWidth={2} fill="currentColor" />
          {t.start}
        </V4Button>
      </div>
    </div>
  );
}

/** "Tunggu dulu" di hitung mundur & cek foto (#254): tamu belum siap ganti gaya. */
export function PauseControl({
  paused,
  onPause,
  onResume,
  onCancel,
}: {
  paused: boolean;
  onPause: () => void;
  onResume: () => void;
  /** Batalkan seluruh sesi dari layar jeda (Rama 14 Okt); lewat konfirmasi. */
  onCancel?: () => void;
}) {
  if (!paused)
    return (
      <V4Button
        kind="live"
        // v4: kanan bawah di samping Batal (pil status printer ada di kiri bawah, BoothApp).
        className="absolute right-[270px] bottom-10 z-20"
        onClick={onPause}
      >
        <Pause size={30} strokeWidth={2} fill="currentColor" />
        {t.pause}
      </V4Button>
    );
  return (
    <DialogCard>
      <h2 className="text-[56px] leading-[1.08] font-semibold tracking-[-0.025em]">{t.paused}</h2>
      <p className="mt-4 text-[32px] leading-[1.4] text-graphite-2">{t.pausedSub}</p>
      <div className={`mt-12 grid gap-5 ${onCancel ? "grid-cols-2" : ""}`}>
        {onCancel && (
          <V4Button kind="secondary" className="h-[120px]! text-blush-deep" onClick={onCancel}>
            {copy.cancel.fromPause}
          </V4Button>
        )}
        <V4Button onClick={onResume}>
          <Play size={32} strokeWidth={2} fill="currentColor" />
          {t.resume}
        </V4Button>
      </div>
    </DialogCard>
  );
}
