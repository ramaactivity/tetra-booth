import {
  ArrowUp,
  BatteryMedium,
  Camera as CameraIcon,
  CloudOff,
  CloudUpload,
  Printer,
  PrinterX,
  RotateCcw,
  UserCog,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { MingleEvent } from "../bundle";
import type { CameraInfo, MingleCamera } from "../camera";
import { copy } from "../copy";
import type { DeskState } from "../desk";
import { Tri } from "../ui";
import type { UploadState } from "../upload";

const t = copy.live;
/** Posisi tumpukan foto terakhir dari depan ke belakang (mockup M04 `.recent`). */
const STACK = [
  "none",
  "translate(-10px,-10px) rotate(5deg)",
  "translate(-26px,-20px) rotate(-8deg)",
];

/** "2026-12-12" → "12 Desember 2026"; tanggal bebas dari admin ditampilkan apa adanya. */
const longDate = (d: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(d)
    ? new Date(`${d}T00:00:00Z`).toLocaleDateString("id-ID", {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      })
    : d;

/** Persen baterai tablet (Battery Status API di WebView Android); tidak tersedia = tidak ditampilkan. */
function useBattery() {
  const [pct, setPct] = useState<number | null>(null);
  useEffect(() => {
    const nav = navigator as Navigator & {
      getBattery?: () => Promise<{
        level: number;
        addEventListener(e: string, f: () => void): void;
      }>;
    };
    void nav.getBattery?.().then((b) => {
      const on = () => setPct(Math.round(b.level * 100));
      on();
      b.addEventListener("levelchange", on);
    });
  }, []);
  return pct;
}

/**
 * M04: live view penuh layar menghadap tamu (mockup v4 Lembut, DECISIONS #342). Sudut putih = area cetak, stiker nama
 * acara di kiri bawah, tab "Lihat ke kamera" menunjuk lensa, tumpukan foto terakhir; kontrol fotografer di tepi.
 */
export function Live({
  camera,
  info,
  event,
  recent,
  count,
  upload,
  desk,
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
}: {
  camera: MingleCamera;
  info: CameraInfo;
  event: MingleEvent;
  /** Object URL hasil cetak terakhir (maks. 3), terbaru dulu. */
  recent: string[];
  count: number;
  /** Antrean unggah (MG4): belum terunggah + error terakhir ("offline" dst.). */
  upload: UploadState;
  /** Meja cetak (MG5): tersambung/terputus + jumlah cetakan yang belum terkirim. */
  desk: DeskState;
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
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const battery = useBattery();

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

  const corner = "absolute size-[38px] border-surface/90 drop-shadow-[0_1px_2px_rgb(0_0_0/0.25)]";
  const stat =
    "absolute top-[34px] flex h-11 items-center gap-4 rounded-full bg-graphite px-4 text-sm font-semibold whitespace-nowrap text-[#f6f7f3] shadow-over";
  return (
    <section
      className="absolute inset-0 overflow-hidden bg-graphite tabular-nums"
      data-screen="live"
    >
      <canvas ref={ref} width={1280} height={800} className="absolute inset-0 size-full" />
      {/* Di bawah semua kontrol: gelapnya hanya menutup gambar kamera, bukan tombol. */}
      <CropBox layout={event.layout} idx={slotIdx} />
      <span
        className={`${corner} top-[18px] left-10 rounded-tl-xl border-t-[3px] border-l-[3px]`}
      />
      <span
        className={`${corner} top-[18px] right-10 rounded-tr-xl border-t-[3px] border-r-[3px]`}
      />
      <span
        className={`${corner} bottom-[18px] left-10 rounded-bl-xl border-b-[3px] border-l-[3px]`}
      />
      <span
        className={`${corner} right-10 bottom-[18px] rounded-br-xl border-r-[3px] border-b-[3px]`}
      />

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
          className="absolute bottom-10 left-10 z-10 flex h-16 items-center gap-2.5 rounded-full bg-surface pr-6 pl-[18px] text-[19px] font-semibold text-graphite shadow-over transition-transform duration-150 ease-[var(--ease-soft)] active:scale-[0.97]"
        >
          <X size={22} />
          {t.endTest}
        </button>
      )}
      <div
        data-testid="live-pill"
        hidden={(test && !shot) || !!phase}
        className="absolute top-[18px] left-1/2 flex h-[60px] -translate-x-1/2 items-center gap-3.5 rounded-full bg-surface pr-[26px] pl-2 text-[21px] font-semibold tracking-[-0.02em] whitespace-nowrap text-graphite shadow-over"
      >
        <span className="grid size-11 place-items-center rounded-full bg-sage">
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
        className="absolute top-6 left-[72px] grid size-16 place-items-center rounded-full bg-surface text-graphite shadow-over transition-transform duration-150 ease-[var(--ease-soft)] active:scale-[0.97]"
      >
        <UserCog size={24} />
      </button>
      <span className={`${stat} left-[146px]`}>
        <span className="flex max-w-[180px] items-center gap-1.5">
          <CameraIcon size={16} className="flex-none" />
          <span className="truncate">{info.model}</span>
        </span>
        {battery !== null && (
          <span className="flex items-center gap-1.5">
            <BatteryMedium size={16} />
            {battery}%
          </span>
        )}
        <span>{t.photos(count)}</span>
      </span>

      {/* Antrean unggah & cetak di kanan: strip kiri tetap pendek supaya tidak menabrak spanduk tamu di tengah. */}
      {(upload.pending > 0 || desk.target || desk.pending > 0) && (
        <span className={`${stat} right-[72px]`}>
          {upload.pending > 0 && (
            <span className="flex items-center gap-1.5">
              {upload.error ? <CloudOff size={16} /> : <CloudUpload size={16} />}
              {upload.error ? t.offline(upload.pending) : t.pending(upload.pending)}
            </span>
          )}
          {(desk.target || desk.pending > 0) && (
            <span className="flex items-center gap-1.5" data-testid="desk-status">
              {desk.target && desk.check && desk.check !== "badkey" ? (
                <Printer size={16} />
              ) : (
                <PrinterX size={16} />
              )}
              {!desk.target
                ? t.desk.none(desk.pending)
                : desk.check === "badkey"
                  ? t.desk.badkey
                  : desk.check
                    ? t.desk.ok(desk.pending)
                    : t.desk.off(desk.pending)}
            </span>
          )}
        </span>
      )}

      {(shot || phase) && (
        <button
          type="button"
          onClick={() => {
            cancelFlow();
            if (shot) onCancel();
          }}
          className="absolute bottom-[54px] left-10 z-10 flex h-[60px] items-center gap-2.5 rounded-full bg-surface pr-[22px] pl-4 text-lg font-semibold text-graphite shadow-over transition-transform duration-150 ease-[var(--ease-soft)] active:scale-[0.97]"
        >
          <X size={22} />
          {t.cancel}
        </button>
      )}

      {/* Kecil di pojok (masukan Rama 30 Nov di Pad 6): stiker besar menutupi wajah tamu di live view. */}
      <div
        hidden={!!shot || test || !!phase}
        className="absolute bottom-10 left-[72px] rounded-[26px] bg-surface pt-3.5 pr-[22px] pb-4 pl-5 text-graphite shadow-over"
      >
        {event.tagline && (
          <small className="block text-[13px] font-semibold text-graphite-2">{event.tagline}</small>
        )}
        <b
          className={`block max-w-[320px] truncate text-[27px] leading-[1.05] font-semibold tracking-[-0.04em] ${event.tagline ? "mt-[3px]" : ""}`}
        >
          {event.name}
        </b>
        <span className="mt-2 flex items-center gap-3 text-[13px] font-medium text-graphite-2">
          {longDate(event.date)}
          <Tri />
        </span>
      </div>

      {recent.length > 0 && !shot && (
        // Ketuk tumpukan foto = galeri seragam tamu & crew (#355).
        <button
          type="button"
          aria-label={t.gallery}
          onClick={onGallery}
          className="absolute right-[72px] bottom-10 h-[120px] w-[150px]"
        >
          {recent
            .slice(0, 3)
            .reverse()
            .map((url, i, all) => (
              <span
                key={url}
                className="absolute right-0 bottom-0 w-[132px] rounded-[5px] bg-print p-1.5 pb-[18px] shadow-over"
                style={{ transform: STACK[all.length - 1 - i] }}
              >
                <img
                  src={url}
                  alt=""
                  className="block aspect-[3/2] w-full rounded-[3px] object-cover"
                />
              </span>
            ))}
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
        className="absolute top-1/2 right-[30px] grid size-[92px] -translate-y-1/2 place-items-center rounded-full bg-surface shadow-over transition-transform duration-150 ease-[var(--ease-soft)] active:scale-[0.97] disabled:opacity-60"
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
    >
      <span
        className="absolute left-1/2 flex h-10 -translate-x-1/2 items-center rounded-full bg-surface/90 px-4 text-[15px] font-semibold whitespace-nowrap text-graphite"
        // Kotak lebih tinggi dari layar (slot tegak): label naik ke bagian yang terlihat.
        style={{ bottom: Math.max(0, (h - 800) / 2) + 14 }}
      >
        {t.cropNote}
      </span>
    </div>
  );
}

/**
 * Penanda slot (mockup M09a/b, masukan Rama 1 Des): semua slot berjajar satu kolom ke bawah, apa pun susunan frame-nya.
 * Tanpa kartu, rata tengah di kiri. Slot terisi = foto tadi, slot sekarang disorot, slot berikut bernomor.
 */
function MiniMap({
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
    // Satu kolom, rata tengah vertikal di kiri; slot belum terisi = kotak tembus pandang bergaris (bukan warna solid).
    <div className="absolute top-1/2 left-10 z-10 grid -translate-y-1/2 justify-items-center gap-2.5">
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
