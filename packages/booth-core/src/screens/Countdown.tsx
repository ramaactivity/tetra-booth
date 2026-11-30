import { ArrowUp } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { copy } from "../copy";
import { usePlatform } from "../PlatformContext";
import { type Cue, play } from "../prompts";
import type { Photo } from "../session";
import { beep } from "../sound";
import { Pill } from "../v4";
import { LIVE_WAIT_MS, liveMissed, waitsForLive } from "./LiveView";

/** Pill progres "Foto n dari N" + segmen, kanan cincin hitung mundur (v4), dipakai di countdown dan preview. */
export function ShotProgress({
  index,
  total,
  taken = false,
  className = "absolute top-[94px] left-[calc(50%+132px)]",
}: {
  index: number;
  total: number;
  /** Foto `index` sudah diambil (preview): segmennya terisi. */
  taken?: boolean;
  /** Posisi; bawaan = kanan cincin hitung mundur. */
  className?: string;
}) {
  const current = taken ? index + 1 : index;
  return (
    <Pill className={className}>
      {copy.countdown.progress(index + 1, total)}
      <span className="flex gap-1.5">
        {Array.from({ length: total }, (_, i) => (
          <i
            // biome-ignore lint/suspicious/noArrayIndexKey: urutan foto tetap
            key={i}
            className={`h-[9px] w-[26px] rounded-full ${i < current ? "bg-sage-2" : i === current ? "bg-sage-deep" : "bg-hairline"}`}
          />
        ))}
      </span>
    </Pill>
  );
}

/** Cincin hitung mundur v4: lingkaran putih padat di tengah atas (dekat lensa), busur menyusut, angka 148. */
function Ring({ left, total }: { left: number; total: number }) {
  const c = 2 * Math.PI * 95;
  return (
    <div
      data-testid="countdown-number"
      className="absolute top-[22px] left-1/2 grid size-[216px] -translate-x-1/2 place-items-center rounded-full bg-surface text-graphite shadow-over"
    >
      <svg viewBox="0 0 216 216" aria-hidden className="absolute inset-0 -rotate-90">
        <circle cx="108" cy="108" r="95" fill="none" strokeWidth="12" className="stroke-hairline" />
        <circle
          cx="108"
          cy="108"
          r="95"
          fill="none"
          strokeWidth="12"
          strokeLinecap="round"
          className="stroke-sage-deep transition-[stroke-dashoffset] duration-1000 ease-linear"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - left / Math.max(1, total))}
        />
      </svg>
      <span
        key={left}
        className="relative -mt-2.5 animate-[tick_300ms_ease-out] text-[148px] leading-none font-semibold tracking-[-0.05em] tabular-nums"
      >
        {left}
      </span>
    </div>
  );
}

/** Angka countdown dalam lingkaran putih berlapis mint, di atas live view (A5). Selesai → onDone. */
export function Countdown({
  seconds,
  index,
  photos,
  onDone,
  sound = false,
  prompt = "",
  cue = "foto-1",
  live = true,
  paused = false,
}: {
  seconds: number;
  index: number;
  photos: (Photo | null)[];
  onDone: () => void;
  /** Suara: kalimat `cue` dulu (maks. 3,5 dtk), lalu angka 3-2-1 + jepret (file tidak ada = bunyi tik) (#102/#103). */
  sound?: boolean;
  /** Kalimat besar di atas hitung mundur, mis. "Gaya kedua, lebih seru!" (#103). */
  prompt?: string;
  /** Suara kalimat pembuka; null = tanpa suara kalimat (kalimat buatan event). */
  cue?: Cue | null;
  /** Live view sudah menampilkan frame. Angka baru jalan setelahnya (maks. LIVE_WAIT_MS): EVF DSLR dingin ±1,6 s. */
  live?: boolean;
  /** Tidak dipakai lagi sejak v4 (cincin di tengah atas, tidak bentrok dengan pil sisa waktu kanan atas). */
  belowTimer?: boolean;
  /** "Tunggu dulu" (#254): angka berhenti; Lanjut = komponen di-key ulang, hitungan mulai dari awal. */
  paused?: boolean;
}) {
  const { camera } = usePlatform();
  const [waited, setWaited] = useState(() => !waitsForLive(camera));
  // biome-ignore lint/correctness/useExhaustiveDependencies: sekali per countdown (komponen di-key per foto)
  useEffect(() => {
    if (waited) return;
    const t = setTimeout(() => {
      liveMissed(camera);
      setWaited(true);
    }, LIVE_WAIT_MS);
    return () => clearTimeout(t);
  }, []);
  const ready = live || waited;
  const [left, setLeft] = useState(seconds);
  // Dengan suara, angka baru jalan setelah kalimat pembuka selesai diucapkan (maks. 3 dtk).
  const [go, setGo] = useState(!sound);
  // biome-ignore lint/correctness/useExhaustiveDependencies: sekali per countdown (komponen di-key per foto)
  useEffect(() => {
    if (!sound) return;
    let live = true;
    if (!cue) {
      setGo(true);
      return;
    }
    void play(cue, 3500).then(() => live && setGo(true));
    return () => {
      live = false;
    };
  }, []);
  // Ref: induk bisa render ulang tiap detik (timer photobox); callback baru tidak boleh me-reset hitungan.
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    if (!go || !ready || paused) return;
    if (sound) {
      const kind = left > 0 ? "tick" : "shutter";
      const voice: Cue = left > 0 && left <= 3 ? (String(left) as Cue) : "jepret";
      if (left > 3) beep(kind);
      else void play(voice, 1500).then((ok) => ok || beep(kind));
    }
    if (left <= 0) {
      done.current();
      return;
    }
    const t = setTimeout(() => setLeft((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [left, go, ready, sound, paused]);

  return (
    <div className="absolute inset-0">
      {/* v4: cincin tengah atas dekat lensa, diapit "Lihat ke kamera" & progres; wajah tidak tertutup. */}
      <Pill className="absolute top-[94px] right-[calc(50%+132px)]">
        <ArrowUp size={32} strokeWidth={2} />
        {copy.countdown.lookAtCamera}
      </Pill>
      <ShotProgress index={index} total={photos.length} />
      {prompt && (
        // Bawah tengah, bukan di area wajah (masukan crew DSO): wajah tamu umumnya di sepertiga atas-tengah.
        <p className="absolute bottom-12 left-1/2 -translate-x-1/2 animate-[tick_300ms_ease-out] flex h-24 items-center rounded-full bg-surface px-12 text-[40px] font-semibold tracking-[-0.015em] whitespace-nowrap text-graphite shadow-over">
          {prompt}
        </p>
      )}
      {!ready && (
        <p className="absolute bottom-12 left-1/2 -translate-x-1/2 animate-[enter_250ms_ease-out_400ms_both] flex h-[72px] items-center rounded-full bg-graphite px-9 text-[32px] font-medium whitespace-nowrap text-white">
          {copy.countdown.preparing}
        </p>
      )}
      {go && ready && !paused && left > 0 && <Ring left={left} total={seconds} />}
    </div>
  );
}
