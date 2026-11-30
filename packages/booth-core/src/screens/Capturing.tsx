import { Check } from "lucide-react";
import { useEffect, useState } from "react";
import { copy } from "../copy";
import { ShotProgress } from "./Countdown";

/**
 * "Cekrek!" (A5b, v4 mockup 05A): layar memutih lembut, cincin hitung mundur di tengah atas berubah jadi centang.
 * Kalau foto belum datang setelah 3 detik (mis. hot folder), beri tahu tamu (W-017).
 */
export function Capturing({ index, total }: { index: number; total: number }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 3000);
    return () => clearTimeout(t);
  }, []);
  return (
    <main className="absolute inset-0 flex animate-[fade_120ms_ease-out] items-center justify-center overflow-hidden bg-surface text-graphite">
      <div className="absolute top-[22px] left-1/2 grid size-[216px] -translate-x-1/2 place-items-center rounded-full bg-sage">
        <Check size={96} strokeWidth={2.25} className="text-sage-deep" />
      </div>
      <ShotProgress index={index} total={total} taken />
      <p className="animate-[tick_300ms_ease-out] text-[176px] leading-[0.94] font-semibold tracking-[-0.045em] portrait:text-[128px]">
        {copy.countdown.snap}
      </p>
      {slow && (
        <p className="absolute bottom-16 left-1/2 flex h-[72px] -translate-x-1/2 animate-[fade_200ms_ease-out] items-center rounded-full bg-press px-9 text-[32px] whitespace-nowrap text-graphite-2">
          {copy.countdown.waiting}
        </p>
      )}
    </main>
  );
}
