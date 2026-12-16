import {
  ArrowLeft,
  ArrowUp,
  Camera as CameraIcon,
  Check,
  CircleAlert,
  Pause,
  Play,
  RotateCcw,
  SwitchCamera,
  UserCog,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { MingleEvent } from "../bundle";
import type { MingleCamera } from "../camera";
import { copy } from "../copy";
import type { Look } from "../sticker";
import { screenSize, usePortrait } from "../ui";
import { EventLayer } from "./EventText";

const t = copy.live;
/** Lama foto barusan tampil sebelum slot berikutnya (sama dengan shotDelaySec bawaan booth). */
const SAVED_SEC = 2;
/**
 * Layar "Cekrek!" tertahan selama ini → tombol "Kembali ke kamera" muncul. AF DSLR normal 3–5 dtk, Lumix GH5 lewat
 * USB ±10 dtk (uji 16 Des); dulu 20 dtk dan crew mengira layar macet tanpa tombol (Rama 16 Des).
 */
const STUCK_SEC = 15;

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
  busy,
  onUnstick,
  shot,
  onCancel,
  onShoot,
  onCrew,
  onBack,
  onGallery,
  test,
  onEndTest,
  flow,
  filled,
  look,
  quiet,
  rotate,
  onFlip,
  alert,
}: {
  camera: MingleCamera;
  event: MingleEvent;
  /** Foto pertama sesi terakhir (tombol galeri), terbaru dulu. */
  recent: string[];
  composing: boolean;
  /** Foto sedang dijepret / diproses: layar "Cekrek!" menutup live view, tombol jepret terkunci. */
  busy: boolean;
  /** Lepas layar "Cekrek!" yang tertahan STUCK_SEC (kamera tidak menjepret): kembali ke live view. */
  onUnstick: () => void;
  /** Di tengah sesi banyak slot ("Foto 2 dari 3") atau sedang Ulang foto dari layar hasil (#353); null = siap. */
  shot: { n: number; of: number } | { retake: number } | null;
  onCancel: () => void;
  onShoot: () => void;
  onCrew: () => void;
  /** Mode Event: kembali ke pilih desain / layar awal sebelum foto pertama (Mingle: tidak ada, live view = rumah). */
  onBack?: (() => void) | undefined;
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
  /** Mode portrait: putaran gambar live view searah jarum jam (kamera dipasang tegak, #353). */
  rotate: 0 | 90 | 270;
  /** Kamera tablet (#363): tukar depan ↔ belakang seperti aplikasi kamera bawaan; tanpa = DSLR. */
  onFlip?: (() => void) | undefined;
  /**
   * Masalah yang harus dibereskan crew (baterai tablet tipis, laptop printer tak terjangkau padahal ada cetakan
   * menunggu). Menggantikan "Lihat ke kamera" saat tidak ada sesi: satu pesan, kebaca dari meja cetak (audit 16 Des).
   */
  alert?: string | null | undefined;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const portrait = usePortrait();
  const { W, H } = screenSize(portrait);
  // Kamera tegak hanya berlaku saat layar memang tegak (layar belum berputar = gambar belum diputar).
  const rot = portrait ? rotate : 0;
  // Rasio gambar kamera setelah diputar (DSLR 3:2, kamera tablet 4:3) untuk kotak potong slot.
  const [camRatio, setCamRatio] = useState(portrait ? 2 / 3 : 3 / 2);
  const ratioRef = useRef(camRatio);

  // Alur tablet: tombol di layar → Ngaca dulu (foto pertama sesi saja) → hitung mundur → jepret. Rana kamera tidak
  // lewat sini (langsung jepret, diatur App). Frame > 1 slot: foto barusan tampil dulu (`saved`, pola PhotoPreview
  // booth), lalu hitung mundur berikutnya jalan sendiri kalau tamu memulai dari tablet (mockup M08j).
  const [phase, setPhase] = useState<{ kind: "mirror" | "count" | "saved"; left: number } | null>(
    null,
  );
  const auto = useRef(false);
  // Tunggu dulu (pola booth #254): tamu belum siap → angka berhenti; Lanjut mengulang hitungan dari awal.
  const [paused, setPaused] = useState(false);
  const slotKey = shot ? ("retake" in shot ? `r${shot.retake}` : `s${shot.n}`) : "none";
  const startFlow = () => {
    if (phase || composing || busy) return;
    auto.current = true;
    setPhase(
      !shot && flow.mirrorSec > 0
        ? { kind: "mirror", left: flow.mirrorSec }
        : { kind: "count", left: flow.countdownSec },
    );
  };
  useEffect(() => {
    if (!phase || paused) return;
    if (phase.left <= 0) {
      if (phase.kind === "mirror") setPhase({ kind: "count", left: flow.countdownSec });
      else if (phase.kind === "saved")
        setPhase(auto.current ? { kind: "count", left: flow.countdownSec } : null);
      else {
        setPhase(null);
        onShoot();
      }
      return;
    }
    if (phase.kind === "count" && flow.sound) beep();
    const id = setTimeout(() => setPhase((p) => p && { ...p, left: p.left - 1 }), 1000);
    return () => clearTimeout(id);
  }, [phase, paused, flow.countdownSec, flow.sound, onShoot]);
  // Foto masuk ke slot berikutnya (dari tablet atau rana kamera): tampilkan foto barusan SAVED_SEC detik.
  // Hanya bergantung pada slotKey: objek `shot` baru tiap render akan membatalkan jedanya (uji emulator 1 Des).
  // Batal di tengah sesi membuang foto yang sudah jadi: ketukan pertama hanya bertanya ("Buang 2 foto?"), ketukan
  // kedua dalam 3 dtk baru membuang (audit 6 hukum 15 Des: dulu sekali ketuk, foto hilang tanpa bisa kembali).
  const [armed, setArmed] = useState(false);
  const lastKey = useRef(slotKey);
  useEffect(() => {
    if (lastKey.current === slotKey) return;
    lastKey.current = slotKey;
    setArmed(false);
    setPaused(false);
    setPhase(slotKey.startsWith("s") ? { kind: "saved", left: SAVED_SEC } : null);
  }, [slotKey]);
  useEffect(() => {
    if (!armed) return;
    const id = setTimeout(() => setArmed(false), 3000);
    return () => clearTimeout(id);
  }, [armed]);
  const kept = shot && "n" in shot ? shot.n - 1 : 0;
  // Foto sedang diambil/diproses (termasuk rana kamera yang mengambil alih): hitung mundur & jeda berhenti. Dulu
  // hitung mundur di slot terakhir tetap jalan setelah fotonya masuk, lalu menjepret foto ke-4 yang memotong layar
  // hasil (laporan Rama 15 Des).
  useEffect(() => {
    if (!busy) return;
    setPhase(null);
    setPaused(false);
  }, [busy]);
  // Jepret dari layar yang lama (AF DSLR 3–5 dtk, 05-KAMERA K8): beri tahu tamu foto belum selesai.
  const [slow, setSlow] = useState(false);
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    setSlow(false);
    setStuck(false);
    if (!busy) return;
    const a = setTimeout(() => setSlow(true), 3000);
    const b = setTimeout(() => setStuck(true), STUCK_SEC * 1000);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [busy]);
  const cancelFlow = () => {
    auto.current = false;
    setPaused(false);
    setPhase(null);
  };
  const resume = () => {
    setPaused(false);
    setPhase((p) =>
      p?.kind === "mirror"
        ? { kind: "mirror", left: flow.mirrorSec }
        : { kind: "count", left: flow.countdownSec },
    );
  };
  // Batal: di tengah sesi ketukan pertama hanya bertanya ("Buang 2 foto?"), kedua dalam 3 dtk baru membuang.
  const cancelTap = () => {
    if (kept > 0 && !armed) return setArmed(true);
    cancelFlow();
    setArmed(false);
    if (shot) onCancel();
  };
  const slotIdx = shot ? ("retake" in shot ? shot.retake - 1 : shot.n - 1) : 0;

  useEffect(() => {
    const c = ref.current;
    const g = c?.getContext("2d");
    if (!c || !g) return;
    void camera.startLiveView(({ source, width, height }) => {
      // Isi penuh layar (cover), sama seperti potongan bingkai cetak 3:2 di layar 16:10. Mode portrait: gambar
      // kamera yang dipasang tegak diputar dulu (live view kamera selalu mendatar).
      const [fw, fh] = rot ? [height, width] : [width, height];
      if (Math.abs(fw / fh - ratioRef.current) > 0.01) {
        ratioRef.current = fw / fh;
        setCamRatio(fw / fh);
      }
      const s = Math.max(c.width / fw, c.height / fh);
      g.save();
      g.translate(c.width / 2, c.height / 2);
      g.rotate((rot * Math.PI) / 180);
      g.drawImage(source, (-width * s) / 2, (-height * s) / 2, width * s, height * s);
      g.restore();
    });
    return () => void camera.stopLiveView();
  }, [camera, rot]);

  return (
    <section
      className="absolute inset-0 overflow-hidden bg-graphite tabular-nums"
      data-screen="live"
    >
      {/* Elemen kanvas tetap saat layar berputar (tanpa key): live view terus menggambar ke ukuran barunya. */}
      <canvas
        ref={ref}
        width={W}
        height={H}
        className={`absolute inset-0 size-full ${camera.mirror ? "-scale-x-100" : ""}`}
      />
      {/* Di bawah semua kontrol: gelapnya hanya menutup gambar kamera, bukan tombol. */}
      <CropBox layout={event.layout} idx={slotIdx} portrait={portrait} cam={camRatio} />
      {/* Teks acara di bawah kontrol (gradasinya hanya menggelapkan gambar kamera); disembunyikan saat sesi berjalan,
          Ngaca dulu / hitung mundur, mode tes, dan acara dijeda. */}
      <div
        hidden={!!shot || test || !!phase || quiet}
        className="pointer-events-none absolute inset-0"
      >
        <EventLayer event={event} look={look} size={{ W, H }} />
      </div>
      {phase?.kind === "saved" && shot && "n" in shot && filled[slotIdx - 1] && (
        // Foto barusan utuh di atas live view (pola PhotoPreview booth): tanda foto sudah masuk sebelum slot berikut.
        // Di bawah penanda slot & Batal (z-10), di atas tombol lain: satu hal dalam satu waktu.
        <div
          data-testid="saved"
          className="absolute inset-0 z-[5] animate-[fade_200ms_ease-out] bg-graphite"
        >
          <img
            src={filled[slotIdx - 1]}
            alt=""
            className="absolute inset-0 size-full object-contain"
          />
          <div className="absolute top-[18px] left-1/2 flex h-[60px] -translate-x-1/2 items-center gap-3.5 rounded-full bg-surface pr-[26px] pl-2 text-[21px] font-semibold tracking-[-0.02em] whitespace-nowrap text-graphite shadow-over">
            <span className="grid size-11 place-items-center rounded-full bg-sage text-sage-deep">
              <Check size={22} strokeWidth={2.6} />
            </span>
            {t.savedOf(slotIdx, shot.of)}
          </div>
          <p className="absolute bottom-9 left-1/2 flex h-[72px] -translate-x-1/2 animate-[tick_300ms_ease-out] items-center rounded-full bg-cream px-9 text-[32px] font-semibold tracking-[-0.025em] whitespace-nowrap text-graphite shadow-soft">
            {t.cheers[(slotIdx - 1) % t.cheers.length]}
          </p>
        </div>
      )}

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
      {alert && !shot && !test && !phase && (
        <div
          role="alert"
          data-testid="live-alert"
          className="absolute top-[18px] left-1/2 z-10 flex h-[60px] -translate-x-1/2 items-center gap-3 rounded-full bg-surface pr-[26px] pl-2 text-[21px] font-semibold tracking-[-0.02em] whitespace-nowrap text-graphite shadow-over"
        >
          <span className="grid size-11 place-items-center rounded-full bg-blush-soft text-blush-deep">
            <CircleAlert size={22} strokeWidth={2.4} />
          </span>
          {alert}
        </div>
      )}
      <div
        data-testid="live-pill"
        hidden={(test && !shot) || !!phase || (!!alert && !shot)}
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

      {(shot || phase) && !paused && (
        <button
          type="button"
          data-testid="cancel"
          onClick={() => {
            // Ketukan pertama yang hanya bertanya tetap menghentikan hitungan (perilaku lama).
            if (kept > 0 && !armed) cancelFlow();
            cancelTap();
          }}
          className={`absolute bottom-6 left-6 z-10 flex h-[60px] items-center gap-2.5 rounded-full pr-[22px] pl-4 text-lg font-semibold shadow-over transition-[transform,background-color] duration-150 ease-[var(--ease-soft)] active:scale-[0.97] ${armed ? "bg-blush-deep text-[#fcfcfa]" : "bg-surface text-graphite"}`}
        >
          <X size={22} />
          {armed ? t.discard(kept) : t.cancel}
        </button>
      )}

      {recent.length > 0 && !shot && !phase && (
        // Ketuk tumpukan foto = galeri seragam tamu & crew (#355).
        <button
          type="button"
          aria-label={t.gallery}
          onClick={onGallery}
          className="absolute right-6 bottom-6 w-[132px] portrait:w-[100px]"
        >
          <span className="block rounded-[12px] bg-surface p-1 shadow-over">
            <img
              src={recent[0]}
              alt=""
              className="block aspect-[3/2] w-full rounded-[9px] object-cover object-[50%_30%] portrait:aspect-[2/3]"
            />
          </span>
        </button>
      )}

      {/* Hanya sebelum foto pertama: di tengah sesi pojok ini milik Batal (kiri bawah) & penanda slot. */}
      {onBack && !shot && !phase && !busy && (
        <button
          type="button"
          data-testid="live-back"
          onClick={onBack}
          className="absolute top-6 left-6 z-10 flex h-16 items-center gap-2.5 rounded-full bg-surface pr-6 pl-5 text-[19px] font-semibold text-graphite shadow-over transition-transform duration-150 ease-[var(--ease-soft)] active:scale-[0.97]"
        >
          <ArrowLeft size={22} />
          {t.back}
        </button>
      )}
      {event.layout.slots.length > 1 && (
        <MiniMap
          layout={event.layout}
          idx={slotIdx}
          filled={filled}
          small={portrait}
          below={!!onBack && !shot && !phase && !busy}
        />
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
          <Ring frac={phase.left / flow.countdownSec} size={200} label={String(phase.left)} />
        </div>
      )}

      {(phase?.kind === "mirror" || phase?.kind === "count") && !paused && (
        // Kanan bawah, cermin Batal di kiri bawah (Fitts: dua sudut jempol); kecil di samping ajakan utama (Hick).
        <button
          type="button"
          data-testid="pause"
          onClick={() => setPaused(true)}
          className="absolute right-6 bottom-6 z-10 flex h-[60px] items-center gap-2.5 rounded-full bg-surface pr-[22px] pl-4 text-lg font-semibold text-graphite shadow-over transition-transform duration-150 ease-[var(--ease-soft)] active:scale-[0.97]"
        >
          <Pause size={20} fill="currentColor" />
          {t.pause}
        </button>
      )}
      {paused && phase && (
        <div
          data-testid="paused"
          className="absolute inset-0 z-30 grid animate-[fade_200ms_ease-out] place-items-center bg-graphite/40 p-6"
        >
          <div className="w-full max-w-[560px] rounded-[28px] bg-surface p-9 text-graphite shadow-over">
            <h2 className="text-[40px] leading-[1.1] font-semibold tracking-[-0.025em]">
              {t.paused}
            </h2>
            <p className="mt-3 text-[22px] leading-[1.4] text-graphite-2">{t.pausedSub}</p>
            <div className="mt-8 grid grid-cols-2 gap-4">
              <button
                type="button"
                data-testid="paused-cancel"
                onClick={cancelTap}
                className={`h-[72px] rounded-full text-[21px] font-semibold transition-[transform,background-color] duration-150 ease-[var(--ease-soft)] active:scale-[0.97] ${armed ? "bg-blush-deep text-[#fcfcfa]" : "bg-press text-blush-deep"}`}
              >
                {armed ? t.discard(kept) : t.cancelSession}
              </button>
              <button
                type="button"
                data-testid="resume"
                onClick={resume}
                className="flex h-[72px] items-center justify-center gap-2.5 rounded-full bg-graphite text-[21px] font-semibold text-[#f6f7f3] transition-transform duration-150 ease-[var(--ease-soft)] active:scale-[0.97]"
              >
                <Play size={20} fill="currentColor" />
                {t.resume}
              </button>
            </div>
          </div>
        </div>
      )}

      {busy && (
        // Layar putih = tanda jepret seperti flash (pola Capturing booth); slot terakhir lanjut "Menyusun fotomu…".
        <div
          data-testid="snap"
          className="absolute inset-0 z-20 grid animate-[fade_120ms_ease-out] place-items-center bg-surface text-graphite"
        >
          <span className="absolute top-[22px] left-1/2 grid size-[120px] -translate-x-1/2 place-items-center rounded-full bg-sage text-sage-deep">
            {composing ? (
              <Check size={60} strokeWidth={2.4} />
            ) : (
              <CameraIcon size={52} strokeWidth={2.2} />
            )}
          </span>
          {composing ? (
            <p className="text-[52px] font-semibold tracking-[-0.035em]">{t.composing}</p>
          ) : (
            <p className="animate-[tick_300ms_ease-out] text-[132px] leading-none font-semibold tracking-[-0.045em] portrait:text-[104px]">
              {t.snap}
            </p>
          )}
          {stuck ? (
            <button
              type="button"
              data-testid="unstick"
              onClick={onUnstick}
              className="absolute bottom-10 left-1/2 flex h-[60px] -translate-x-1/2 animate-[fade_200ms_ease-out] items-center gap-3 rounded-full bg-graphite px-7 text-[21px] font-medium whitespace-nowrap text-surface active:scale-[0.97]"
            >
              <RotateCcw size={22} strokeWidth={2.2} />
              {t.stuck}
            </button>
          ) : (
            slow &&
            !composing && (
              <p className="absolute bottom-10 left-1/2 flex h-[60px] -translate-x-1/2 animate-[fade_200ms_ease-out] items-center rounded-full bg-press px-7 text-[21px] font-medium whitespace-nowrap text-graphite-2">
                {t.slow}
              </p>
            )
          )}
        </div>
      )}

      {onFlip && !shot && !phase && !composing && (
        <button
          type="button"
          aria-label={t.flip}
          onClick={onFlip}
          className="absolute top-[calc(50%+76px)] right-[38px] grid size-16 place-items-center rounded-full bg-[#23272b]/35 text-[#fcfcfa] transition-transform duration-150 ease-[var(--ease-soft)] active:scale-[0.97]"
        >
          <SwitchCamera size={26} />
        </button>
      )}
      {/* Selama Ngaca dulu / hitung mundur cukup satu ajakan ("Foto sekarang"), bukan tombol pudar kedua (Hick). */}
      <button
        type="button"
        aria-label={t.shoot}
        onClick={startFlow}
        hidden={!!phase}
        disabled={composing || busy || !!phase}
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
      className={`relative grid place-items-center rounded-full font-semibold ${small ? "bg-sage text-xl" : "bg-surface text-[112px] leading-none tracking-[-0.04em] shadow-over"}`}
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
function CropBox({
  layout,
  idx,
  portrait,
  cam,
}: {
  layout: MingleEvent["layout"];
  idx: number;
  portrait: boolean;
  /** Rasio gambar kamera (lebar/tinggi) seperti tampil di layar. */
  cam: number;
}) {
  const s = layout.slots[Math.min(idx, layout.slots.length - 1)];
  if (!s) return null;
  const { W, H } = screenSize(portrait);
  const box = cropBox(s.w / s.h, cam, W, H);
  if (!box) return null;
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute rounded-2xl shadow-[0_0_0_3px_rgb(252_252_250/0.92),0_0_0_1600px_rgb(35_39_43/0.55)]"
      style={{ width: box.w, height: box.h, left: (W - box.w) / 2, top: (H - box.h) / 2 }}
    ></div>
  );
}

/**
 * Kotak area slot di layar W×H: foto kamera (rasio `cam`, mendatar 3:2 / tegak 2:3) di-cover ke layar, slot (rasio
 * `slot`) mengambil bagian tengah terbesar foto itu. Null = bentuk slot hampir sama dengan foto (tidak ada potongan).
 */
export function cropBox(slot: number, cam: number, W: number, H: number) {
  if (Math.abs(slot - cam) / cam < 0.08) return null;
  const imgW = Math.max(W, H * cam);
  const imgH = imgW / cam;
  return slot < cam ? { w: imgH * slot, h: imgH } : { w: imgW, h: imgW / slot };
}

/**
 * Penanda slot (mockup M09a/b, masukan Rama 1 Des): semua slot berjajar satu kolom ke bawah, apa pun susunan frame-nya.
 * Tanpa kartu, di pojok kiri atas. Slot terisi = foto tadi, slot sekarang disorot, slot berikut bernomor.
 */
export function MiniMap({
  layout,
  idx,
  filled,
  small,
  below,
}: {
  layout: MingleEvent["layout"];
  idx: number;
  filled: string[];
  /** Tombol Kembali sedang di pojok kiri atas: penanda turun di bawahnya. */
  below?: boolean;
  /** Layar tegak (M19): kotak lebih kecil supaya tidak menutupi wajah. */
  small?: boolean;
}) {
  const W = small ? 64 : 84;
  return (
    // Satu kolom di pojok kiri atas (M17); slot belum terisi = kotak tembus pandang bergaris (bukan warna solid).
    <div
      className={`absolute left-6 z-10 grid justify-items-center gap-2.5 ${below ? "top-[108px]" : "top-6"}`}
    >
      {layout.slots.map((s, i) => {
        const url = i === idx ? undefined : filled[i];
        // Bentuk tiap kotak ikut bentuk slot (tegak / mendatar), tingginya dibatasi supaya 4 slot tetap muat.
        const h = Math.round(Math.min(112, Math.max(48, W / (s.w / s.h))));
        return (
          <span
            key={s.id}
            // Slot sekarang putih penuh berangka gelap: satu-satunya yang beda, langsung tertangkap mata (Von Restorff).
            className={`grid place-items-center rounded-[10px] bg-cover bg-center text-lg font-semibold ${
              url
                ? "shadow-over outline-2 outline-[#fcfcfa]/90"
                : i === idx
                  ? "bg-[#fcfcfa] text-graphite shadow-over"
                  : "bg-[#fcfcfa]/10 text-[#fcfcfa] outline-2 outline-[#fcfcfa]/70 [text-shadow:0_1px_3px_rgb(0_0_0/0.45)]"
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
