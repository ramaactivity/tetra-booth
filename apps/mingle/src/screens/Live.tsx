import { ArrowUp, Camera as CameraIcon, RotateCcw, UserCog, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { MingleEvent } from "../bundle";
import type { MingleCamera } from "../camera";
import { copy } from "../copy";
import type { Look } from "../sticker";
import { EventLayer } from "./EventText";

const t = copy.live;

/**
 * M04: live view penuh layar menghadap tamu (mockup v4 Lembut #342, tata letak M17): penanda slot kiri atas,
 * "Lihat ke kamera" tembus pandang di tengah atas, Backstage kanan atas, teks acara + gradasi sudut di bawah, foto
 * terakhir kanan bawah, tombol jepret kanan tengah. Antrean unggah & cetak hanya di Backstage (masukan Rama 1 Des).
 */
export function Live({
  camera,
  event,
  recent,
  composing,
  shot,
  onCancel,
  onShoot,
  onCrew,
  onGallery,
  test,
  onEndTest,
  flow,
  filled,
  look,
  quiet,
}: {
  camera: MingleCamera;
  event: MingleEvent;
  /** Foto pertama sesi terakhir (tombol galeri), terbaru dulu. */
  recent: string[];
  composing: boolean;
  /** Di tengah sesi banyak slot ("Foto 2 dari 3") atau sedang Ulang foto dari layar hasil (#353); null = siap. */
  shot: { n: number; of: number } | { retake: number } | null;
  onCancel: () => void;
  onShoot: () => void;
  onCrew: () => void;
  /** Tumpukan foto terakhir = galeri tamu & crew (#355). */
  onGallery: () => void;
  /** Mode tes (Backstage → Tes dulu, #357): pita TES menggantikan "Lihat ke kamera". */
  test: boolean;
  onEndTest: () => void;
  /** Memotret dari tablet (#351, B2): Ngaca dulu (0 = mati) → hitung mundur → jepret; suara bawaan mati. */
  flow: { mirrorSec: number; countdownSec: number; sound: boolean };
  /** Foto sesi yang sudah diambil (object URL), untuk peta kecil frame. */
  filled: string[];
  /** Teks acara di layar foto (Backstage → Tampilan, M17). */
  look: Look;
  /** Acara dijeda / dialog mulai acara tampil: teks acara disembunyikan (masukan Rama 1 Des). */
  quiet: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);

  // Alur tablet: tombol di layar → Ngaca dulu (foto pertama sesi saja) → hitung mundur → jepret. Rana kamera tidak
  // lewat sini (langsung jepret, diatur App). Frame > 1 slot: hitung mundur berikutnya jalan sendiri (mockup M08j).
  const [phase, setPhase] = useState<{ kind: "mirror" | "count"; left: number } | null>(null);
  const auto = useRef(false);
  const slotKey = shot ? ("retake" in shot ? `r${shot.retake}` : `n${shot.n}`) : "none";
  const startFlow = () => {
    if (phase || composing) return;
    auto.current = true;
    setPhase(
      !shot && flow.mirrorSec > 0
        ? { kind: "mirror", left: flow.mirrorSec }
        : { kind: "count", left: flow.countdownSec },
    );
  };
  useEffect(() => {
    if (!phase) return;
    if (phase.left <= 0) {
      if (phase.kind === "mirror") setPhase({ kind: "count", left: flow.countdownSec });
      else {
        setPhase(null);
        onShoot();
      }
      return;
    }
    if (phase.kind === "count" && flow.sound) beep();
    const id = setTimeout(() => setPhase((p) => p && { ...p, left: p.left - 1 }), 1000);
    return () => clearTimeout(id);
  }, [phase, flow.countdownSec, flow.sound, onShoot]);
  // Foto masuk (dari tablet atau rana kamera yang mengambil alih): hitung mundur berjalan dihentikan, lalu slot
  // berikutnya dimulai lagi otomatis kalau tamu memulai dari tablet.
  // Hanya bergantung pada slotKey: objek `shot` baru tiap render akan membatalkan jeda 1,5 dtk (uji emulator 1 Des).
  const lastKey = useRef(slotKey);
  const countRef = useRef(flow.countdownSec);
  countRef.current = flow.countdownSec;
  useEffect(() => {
    if (lastKey.current === slotKey) return;
    lastKey.current = slotKey;
    setPhase(null);
    if (!auto.current || !slotKey.startsWith("n")) return;
    const id = setTimeout(() => setPhase({ kind: "count", left: countRef.current }), 1500);
    return () => clearTimeout(id);
  }, [slotKey]);
  const cancelFlow = () => {
    auto.current = false;
    setPhase(null);
  };
  const slotIdx = shot ? ("retake" in shot ? shot.retake - 1 : shot.n - 1) : 0;

  useEffect(() => {
    const c = ref.current;
    const g = c?.getContext("2d");
    if (!c || !g) return;
    void camera.startLiveView(({ source, width, height }) => {
      // Isi penuh layar (cover), sama seperti potongan bingkai cetak 3:2 di layar 16:10.
      const s = Math.max(c.width / width, c.height / height);
      const w = width * s;
      const h = height * s;
      g.drawImage(source, (c.width - w) / 2, (c.height - h) / 2, w, h);
    });
    return () => void camera.stopLiveView();
  }, [camera]);

  return (
    <section
      className="absolute inset-0 overflow-hidden bg-graphite tabular-nums"
      data-screen="live"
    >
      <canvas ref={ref} width={1280} height={800} className="absolute inset-0 size-full" />
      {/* Di bawah semua kontrol: gelapnya hanya menutup gambar kamera, bukan tombol. */}
      <CropBox layout={event.layout} idx={slotIdx} />
      {/* Teks acara di bawah kontrol (gradasinya hanya menggelapkan gambar kamera); disembunyikan saat sesi berjalan,
          Ngaca dulu / hitung mundur, mode tes, dan acara dijeda. */}
      <div
        hidden={!!shot || test || !!phase || quiet}
        className="pointer-events-none absolute inset-0"
      >
        <EventLayer event={event} look={look} />
      </div>

      {test && !shot && (
        <div
          data-testid="test-pill"
          className="absolute top-[18px] left-1/2 z-10 flex h-[60px] -translate-x-1/2 items-center gap-3 rounded-full bg-cream pr-6 pl-2.5 text-xl font-semibold whitespace-nowrap text-[#4a3e14] shadow-over"
        >
          <i className="grid h-10 place-items-center rounded-full bg-[#4a3e14] px-3.5 text-base font-semibold tracking-[0.06em] text-cream not-italic">
            {t.testBadge}
          </i>
          {t.testHint}
        </div>
      )}
      {test && !shot && (
        <button
          type="button"
          onClick={onEndTest}
          className="absolute bottom-6 left-6 z-10 flex h-16 items-center gap-2.5 rounded-full bg-surface pr-6 pl-[18px] text-[19px] font-semibold text-graphite shadow-over transition-transform duration-150 ease-[var(--ease-soft)] active:scale-[0.97]"
        >
          <X size={22} />
          {t.endTest}
        </button>
      )}
      <div
        data-testid="live-pill"
        hidden={(test && !shot) || !!phase}
        className="absolute top-[18px] left-1/2 flex h-[60px] -translate-x-1/2 items-center gap-3.5 rounded-full bg-[#23272b]/35 pr-[26px] pl-2 text-[21px] font-semibold tracking-[-0.02em] whitespace-nowrap text-[#fcfcfa] [text-shadow:0_1px_2px_rgb(0_0_0/0.25)]"
      >
        <span className="grid size-11 place-items-center rounded-full bg-surface/90 text-graphite">
          {shot && "retake" in shot ? (
            <RotateCcw size={20} strokeWidth={2.4} />
          ) : shot ? (
            <CameraIcon size={20} strokeWidth={2.2} />
          ) : (
            <ArrowUp size={21} strokeWidth={2.4} />
          )}
        </span>
        {shot ? ("retake" in shot ? t.retakeOf(shot.retake) : t.shotOf(shot.n, shot.of)) : t.look}
      </div>

      <button
        type="button"
        aria-label={t.crew}
        onClick={onCrew}
        className="absolute top-6 right-6 grid size-16 place-items-center rounded-full bg-[#23272b]/35 text-[#fcfcfa] transition-transform duration-150 ease-[var(--ease-soft)] active:scale-[0.97]"
      >
        <UserCog size={24} />
      </button>

      {(shot || phase) && (
        <button
          type="button"
          onClick={() => {
            cancelFlow();
            if (shot) onCancel();
          }}
          className="absolute bottom-6 left-6 z-10 flex h-[60px] items-center gap-2.5 rounded-full bg-surface pr-[22px] pl-4 text-lg font-semibold text-graphite shadow-over transition-transform duration-150 ease-[var(--ease-soft)] active:scale-[0.97]"
        >
          <X size={22} />
          {t.cancel}
        </button>
      )}

      {recent.length > 0 && !shot && (
        // Ketuk tumpukan foto = galeri seragam tamu & crew (#355).
        <button
          type="button"
          aria-label={t.gallery}
          onClick={onGallery}
          className="absolute right-6 bottom-6 h-[96px] w-[132px]"
        >
          <span className="absolute right-0 bottom-0 w-[132px] rounded-[12px] bg-surface p-1 shadow-over">
            <img
              src={recent[0]}
              alt=""
              className="block aspect-[3/2] w-full rounded-[9px] object-cover object-[50%_30%]"
            />
          </span>
        </button>
      )}

      {event.layout.slots.length > 1 && (
        <MiniMap layout={event.layout} idx={slotIdx} filled={filled} />
      )}

      {phase?.kind === "mirror" && (
        <>
          <div className="absolute top-[18px] left-1/2 z-10 flex h-[60px] -translate-x-1/2 items-center gap-3.5 rounded-full bg-surface pr-[26px] pl-2 text-[21px] font-semibold tracking-[-0.02em] whitespace-nowrap text-graphite shadow-over">
            <Ring frac={phase.left / flow.mirrorSec} size={44} label={String(phase.left)} small />
            {t.mirror}
          </div>
          <button
            type="button"
            onClick={() => setPhase({ kind: "count", left: flow.countdownSec })}
            className="absolute bottom-9 left-1/2 z-10 flex h-24 -translate-x-1/2 items-center gap-6 rounded-full bg-graphite pr-3 pl-11 text-[30px] font-semibold text-[#f6f7f3] shadow-over transition-transform duration-150 ease-[var(--ease-soft)] active:scale-[0.97]"
          >
            {t.mirrorGo}
            <span className="grid size-[72px] place-items-center rounded-full bg-sage text-graphite">
              <CameraIcon size={28} />
            </span>
          </button>
        </>
      )}
      {phase?.kind === "count" && (
        <div className="absolute top-[22px] left-1/2 z-10 -translate-x-1/2" data-testid="countdown">
          <Ring frac={phase.left / flow.countdownSec} size={120} label={String(phase.left)} />
        </div>
      )}

      {composing && (
        <span className="absolute top-1/2 left-1/2 flex h-[60px] -translate-1/2 items-center rounded-full bg-surface px-7 text-[21px] font-semibold tracking-[-0.02em] text-graphite shadow-over">
          {t.composing}
        </span>
      )}

      <button
        type="button"
        aria-label={t.shoot}
        onClick={startFlow}
        disabled={composing || !!phase}
        className="absolute top-1/2 right-6 grid size-[92px] -translate-y-1/2 place-items-center rounded-full bg-surface shadow-over transition-transform duration-150 ease-[var(--ease-soft)] active:scale-[0.97] disabled:opacity-60"
      >
        <span className="size-[66px] rounded-full bg-graphite shadow-[inset_0_0_0_4px_var(--graphite),inset_0_0_0_7px_var(--surface)]" />
      </button>
    </section>
  );
}

/** Bunyi tik pendek hitung mundur (WebAudio, tanpa file). */
let audio: AudioContext | null = null;
function beep() {
  try {
    audio ??= new AudioContext();
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.frequency.value = 880;
    g.gain.setValueAtTime(0.15, audio.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.12);
    o.connect(g).connect(audio.destination);
    o.start();
    o.stop(audio.currentTime + 0.13);
  } catch {
    // Tanpa suara: hitung mundur tetap jalan.
  }
}

/** Cincin hitung mundur (mockup M08c: 120 px, angka 64). */
function Ring({
  frac,
  size,
  label,
  small,
}: {
  frac: number;
  size: number;
  label: string;
  small?: boolean;
}) {
  const r = 16.5;
  const len = 2 * Math.PI * r;
  return (
    <span
      className={`relative grid place-items-center rounded-full font-semibold tabular-nums ${small ? "bg-sage text-xl" : "bg-surface text-[64px] shadow-over"}`}
      style={{ width: size, height: size }}
    >
      <svg
        viewBox="0 0 36 36"
        className={`absolute -rotate-90 ${small ? "inset-1" : "inset-2"}`}
        aria-hidden
      >
        <circle cx="18" cy="18" r={r} fill="none" stroke="#C3DACB" strokeWidth="1.6" />
        <circle
          cx="18"
          cy="18"
          r={r}
          fill="none"
          stroke="var(--sage-deep)"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeDasharray={len}
          strokeDashoffset={len * (1 - frac)}
          className="transition-[stroke-dashoffset] duration-1000 ease-linear"
        />
      </svg>
      {label}
    </span>
  );
}

/**
 * Kotak potong slot (mockup M09a/b): kamera memotret 3:2, slot yang bentuknya jauh berbeda (tegak / kotak)
 * memotong sebagian foto. Bagian di luar kotak terang tidak tercetak. Live view 1280×800 = foto 3:2 di-cover.
 */
function CropBox({ layout, idx }: { layout: MingleEvent["layout"]; idx: number }) {
  const s = layout.slots[Math.min(idx, layout.slots.length - 1)];
  if (!s) return null;
  const r = s.w / s.h;
  if (Math.abs(r - 1.5) / 1.5 < 0.08) return null;
  // Foto 3:2 selebar layar 1280 → tinggi 853 (atas-bawah sedikit terpotong di layar 800).
  const imgH = 1280 / 1.5;
  const w = r < 1.5 ? imgH * r : 1280;
  const h = r < 1.5 ? imgH : 1280 / r;
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute rounded-2xl shadow-[0_0_0_3px_rgb(252_252_250/0.92),0_0_0_1600px_rgb(35_39_43/0.55)]"
      style={{ width: w, height: h, left: (1280 - w) / 2, top: (800 - h) / 2 }}
    ></div>
  );
}

/**
 * Penanda slot (mockup M09a/b, masukan Rama 1 Des): semua slot berjajar satu kolom ke bawah, apa pun susunan frame-nya.
 * Tanpa kartu, di pojok kiri atas. Slot terisi = foto tadi, slot sekarang disorot, slot berikut bernomor.
 */
export function MiniMap({
  layout,
  idx,
  filled,
}: {
  layout: MingleEvent["layout"];
  idx: number;
  filled: string[];
}) {
  const W = 84;
  return (
    // Satu kolom di pojok kiri atas (M17); slot belum terisi = kotak tembus pandang bergaris (bukan warna solid).
    <div className="absolute top-6 left-6 z-10 grid justify-items-center gap-2.5">
      {layout.slots.map((s, i) => {
        const url = i === idx ? undefined : filled[i];
        // Bentuk tiap kotak ikut bentuk slot (tegak / mendatar), tingginya dibatasi supaya 4 slot tetap muat.
        const h = Math.round(Math.min(112, Math.max(48, W / (s.w / s.h))));
        return (
          <span
            key={s.id}
            className={`grid place-items-center rounded-[10px] bg-cover bg-center text-lg font-semibold text-[#fcfcfa] [text-shadow:0_1px_3px_rgb(0_0_0/0.45)] ${
              url
                ? "shadow-over outline-2 outline-[#fcfcfa]/90"
                : i === idx
                  ? "bg-[#fcfcfa]/25 outline-[3px] outline-[#fcfcfa]"
                  : "bg-[#fcfcfa]/10 outline-2 outline-[#fcfcfa]/70"
            }`}
            style={{ width: W, height: h, ...(url && { backgroundImage: `url(${url})` }) }}
          >
            {!url && i + 1}
          </span>
        );
      })}
    </div>
  );
}
