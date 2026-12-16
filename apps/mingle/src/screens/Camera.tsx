import { kv } from "@tetra/platform-capacitor";
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Battery,
  Camera as CameraIcon,
  Check,
  ChevronRight,
  Info,
  ScanFace,
  Tablet,
} from "lucide-react";
import { Fragment, type ReactNode, useEffect, useRef, useState } from "react";
import type { CameraBrand, CameraInfo, CameraSource, CameraStage, MingleCamera } from "../camera";
import { copy } from "../copy";
import { Ask, Btn, TopBar } from "../ui";

const t = copy.camera;
/** Urutan asli plugin Android: kabel → izin USB → mode kamera (mode hanya muncul kalau kamera gagal dibuka). Dulu
 * layar menampilkan mode sebelum izin, jadi "Mode kamera: Selesai" dicentang palsu lalu progres mundur. */
const STAGES: CameraStage[] = ["cable", "permission", "mode"];
/** Lama tertahan di satu tahap sebelum bantuan "Masih menunggu?" muncul. */
const STUCK_MS = 20_000;
const BRANDS = Object.keys(t.brands) as CameraBrand[];

/** M03: pandu crew menyambungkan kamera per merek; live view terbuka sendiri begitu kamera siap. */
export function Camera({
  camera,
  source,
  onSource,
  device,
  onReady,
  onBack,
}: {
  camera: MingleCamera;
  /** Sumber foto tablet ini (#363): DSLR lewat USB atau kamera bawaan tablet. */
  source: CameraSource;
  onSource: (s: CameraSource) => void;
  device: string;
  onReady: (info: CameraInfo) => void;
  onBack: () => void;
}) {
  const [brand, setBrand] = useState<CameraBrand>("sony");
  const [stage, setStage] = useState<CameraStage>("cable");
  const [info, setInfo] = useState<CameraInfo | null>(null);
  const [stuck, setStuck] = useState(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: stage sengaja jadi pemicu — hitungan 20 dtk mulai ulang tiap tahap berganti.
  useEffect(() => {
    setStuck(false);
    if (info || source !== "dslr") return;
    const id = setTimeout(() => setStuck(true), STUCK_MS);
    return () => clearTimeout(id);
  }, [stage, info, source]);

  useEffect(() => {
    // Kamera tablet tidak lewat langkah kabel/USB: dipilih & dipakai di TabletPick.
    if (source !== "dslr") return;
    void kv.get("cameraBrand").then((b) => b && b in t.brands && setBrand(b as CameraBrand));
    let live = true;
    camera
      .connect((s, b) => {
        if (!live) return;
        setStage(s);
        // Kamera asli memberi tahu mereknya lewat USB: langkah setelan langsung sesuai kamera yang tercolok.
        if (b) setBrand(b);
      })
      .then((i) => {
        if (!live) return;
        setInfo(i);
        setTimeout(() => live && onReady(i), 600);
      });
    return () => {
      live = false;
    };
  }, [camera, onReady, source]);

  const pick = (b: CameraBrand) => {
    setBrand(b);
    void kv.set("cameraBrand", b);
  };
  const idx = info ? 3 : STAGES.indexOf(stage);
  const b = t.brands[brand];
  const head = stage === "mode" ? b : stage === "cable" ? t.cable : t.permission;
  const why = (
    <p className="mt-[26px] flex max-w-[560px] gap-3 text-[17px] leading-[1.45] font-medium text-graphite-2">
      <Info size={22} className="mt-px shrink-0 text-graphite" />
      <span>{head.why}</span>
    </p>
  );

  if (source !== "dslr")
    return (
      <TabletPick
        camera={camera}
        face={source}
        device={device}
        onSource={onSource}
        onReady={onReady}
        onBack={onBack}
      />
    );
  return (
    <section className="absolute inset-0 bg-canvas text-graphite tabular-nums" data-screen="camera">
      <TopBar step={2} device={device} />
      <div className="absolute top-[122px] left-12 w-[700px]">
        <h1 className="text-[44px] leading-[1.04] font-semibold tracking-[-0.042em] text-balance">
          {head.title}
        </h1>
        {stage === "cable" && why}
        {stage === "cable" && (
          // Setelan kamera disetel sebelum kabel dicolok: kamera yang sudah benar mode USB-nya (GH5 Tether) melewati
          // tahap "mode" dalam sekejap, jadi langkah ukuran/kualitas foto dulu tidak pernah terlihat (Rama 16 Des).
          <p className="mt-9 -mb-2 text-[22px] font-semibold tracking-[-0.02em]">{b.title}</p>
        )}
        {stage !== "permission" &&
          b.paths.map((path) => (
            <div
              key={path.join(">")}
              className="mt-3 flex flex-wrap items-center gap-1.5 first-of-type:mt-[26px]"
            >
              {path.map((p, i) => (
                <Fragment key={p}>
                  {i > 0 && <ChevronRight size={20} className="text-graphite-2" />}
                  <span
                    className={`inline-flex h-14 items-center rounded-full px-[18px] text-lg font-semibold tracking-[-0.01em] ${i === path.length - 1 ? "bg-sage shadow-[inset_0_0_0_2.5px_var(--sage-deep)]" : "bg-surface shadow-soft"}`}
                  >
                    {p}
                  </span>
                </Fragment>
              ))}
            </div>
          ))}
        {stage !== "cable" && why}
        {stuck && (
          <div data-testid="camera-stuck" className="mt-6 animate-[fade_300ms_ease-out]">
            <b className="text-lg font-semibold tracking-[-0.015em]">{t.stuck.title}</b>
            <Ask items={t.stuck[stage]} small />
          </div>
        )}
      </div>
      <div className="absolute top-28 right-10 w-[476px] rounded-[40px] bg-surface px-6 pt-[22px] pb-6 shadow-soft">
        <SourceSwitch tablet={false} onSource={onSource} />
        <div className="mt-2.5 grid h-[64px] grid-cols-5 gap-0.5 rounded-full bg-canvas p-1.5">
          {BRANDS.map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={brand === k}
              onClick={() => pick(k)}
              className={`rounded-full text-base font-semibold transition-[background-color,box-shadow] duration-150 ${brand === k ? "bg-surface text-graphite shadow-soft" : "text-graphite-2"}`}
            >
              {t.brands[k].label}
            </button>
          ))}
        </div>
        <div className="mt-6 flex items-center justify-between gap-3 px-1.5">
          <b className="truncate text-[30px] font-semibold tracking-[-0.04em]">
            {info?.model ?? t.detecting}
          </b>
          {info && (
            <span
              className={`inline-flex h-[34px] shrink-0 items-center gap-[7px] rounded-full px-3.5 text-sm font-semibold ${info.tested ? "bg-sage" : "bg-canvas"}`}
            >
              <BadgeCheck
                size={16}
                className={info.tested ? "text-sage-deep" : "text-graphite-2"}
              />
              {info.tested ? t.tested : t.untested}
            </span>
          )}
        </div>
        <div className="mt-[18px] grid gap-1.5">
          {STAGES.map((s, i) => (
            <div
              key={s}
              className={`grid h-[58px] grid-cols-[36px_1fr_auto] items-center gap-3.5 rounded-[20px] pr-4 pl-3 ${i === idx ? "bg-canvas" : ""}`}
            >
              {i < idx ? (
                <span className="grid size-8 place-items-center rounded-full bg-sage-deep text-[#f6f7f3]">
                  <Check size={17} strokeWidth={2.8} />
                </span>
              ) : i === idx ? (
                <Spin size={32} />
              ) : (
                <span className="size-8 rounded-full shadow-[inset_0_0_0_2px_var(--hairline)]" />
              )}
              <b
                className={`text-lg tracking-[-0.015em] ${i > idx ? "font-medium text-graphite-2" : "font-semibold"}`}
              >
                {t.checks[s]}
              </b>
              <small className="text-sm font-medium text-graphite-2">
                {i < idx ? t.done : i === idx ? t.waiting : ""}
              </small>
            </div>
          ))}
        </div>
        <p className="mt-4 text-center text-sm font-medium text-graphite-2">{t.auto}</p>
      </div>
      <div className="absolute bottom-8 left-10 flex items-center gap-[22px]">
        <Btn icon={<ArrowLeft size={21} />} onClick={onBack}>
          {t.back}
        </Btn>
        <p className="flex items-center gap-[9px] text-[15px] font-medium text-graphite-2">
          <Battery size={19} />
          {t.battery}
        </p>
      </div>
    </section>
  );
}

/** Busur sage-deep berputar di track hairline (berhenti kalau tamu/crew memilih kurangi gerak). */
function Spin({ size }: { size: number }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 32 32"
      width={size}
      height={size}
      className="motion-safe:animate-spin"
      fill="none"
      strokeWidth={3}
    >
      <circle cx="16" cy="16" r="13" stroke="var(--hairline)" />
      <circle
        cx="16"
        cy="16"
        r="13"
        stroke="var(--sage-deep)"
        strokeLinecap="round"
        strokeDasharray="32 100"
      />
    </svg>
  );
}

/** Kamera DSLR | Kamera tablet (mockup M20): pilihan paling atas kartu kanan. */
function SourceSwitch({
  tablet,
  onSource,
}: {
  tablet: boolean;
  onSource: (s: CameraSource) => void;
}) {
  const btn = (on: boolean) =>
    `flex items-center justify-center gap-2.5 rounded-full text-[17px] font-semibold transition-colors duration-150 ${on ? "bg-graphite text-[#f6f7f3]" : "text-graphite-2"}`;
  return (
    <div className="grid h-16 grid-cols-2 gap-0.5 rounded-full bg-canvas p-1.5">
      <button
        type="button"
        aria-pressed={!tablet}
        onClick={() => onSource("dslr")}
        className={btn(!tablet)}
      >
        <CameraIcon size={19} />
        {t.source.dslr}
      </button>
      <button
        type="button"
        aria-pressed={tablet}
        onClick={() => !tablet && onSource("back")}
        className={btn(tablet)}
      >
        <Tablet size={19} />
        {t.source.tablet}
      </button>
    </div>
  );
}

/**
 * Kamera bawaan tablet (mockup M20b/c): pilih Belakang / Depan di kiri, pratinjau langsung di kartu kanan, lalu
 * "Pakai kamera ini" ke live view. Kamera depan dicerminkan seperti selfie (foto tersimpan tidak terbalik).
 */
function TabletPick({
  camera,
  face,
  device,
  onSource,
  onReady,
  onBack,
}: {
  camera: MingleCamera;
  face: "back" | "front";
  device: string;
  onSource: (s: CameraSource) => void;
  onReady: (info: CameraInfo) => void;
  onBack: () => void;
}) {
  const tt = t.tablet;
  const ref = useRef<HTMLCanvasElement>(null);
  const [err, setErr] = useState(false);
  useEffect(() => {
    setErr(false);
    const c = ref.current;
    const g = c?.getContext("2d");
    if (!c || !g) return;
    camera
      .startLiveView(({ source, width, height }) => {
        const s = Math.max(c.width / width, c.height / height);
        g.drawImage(
          source,
          (c.width - width * s) / 2,
          (c.height - height * s) / 2,
          width * s,
          height * s,
        );
      })
      .catch(() => setErr(true));
    return () => void camera.stopLiveView();
  }, [camera]);

  const card = (k: "back" | "front", icon: ReactNode, title: string, sub: string) => (
    <button
      type="button"
      aria-pressed={face === k}
      onClick={() => onSource(k)}
      className={`grid h-[148px] content-between rounded-[26px] px-[22px] py-5 text-left transition-[background-color,box-shadow] duration-200 active:scale-[0.98] ${face === k ? "bg-sage shadow-[inset_0_0_0_3px_var(--sage-deep)]" : "bg-surface shadow-soft"}`}
    >
      <b className="flex items-center gap-2.5 text-[23px] font-semibold tracking-[-0.02em]">
        {icon}
        {title}
      </b>
      <small className="text-base leading-snug font-medium text-graphite-2">{sub}</small>
    </button>
  );
  return (
    <section className="absolute inset-0 bg-canvas text-graphite tabular-nums" data-screen="camera">
      <TopBar step={2} device={device} />
      <div className="absolute top-[122px] left-12 w-[660px]">
        <p className="text-base font-semibold text-graphite-2">{tt.eyebrow}</p>
        <h1 className="mt-2.5 text-[44px] leading-[1.04] font-semibold tracking-[-0.042em]">
          {tt.title}
        </h1>
        <div className="mt-7 grid grid-cols-2 gap-3.5">
          {card("back", <CameraIcon size={23} />, tt.back, tt.backSub)}
          {card("front", <ScanFace size={23} />, tt.front, tt.frontSub)}
        </div>
        <p className="mt-[26px] flex max-w-[600px] gap-3 text-[17px] leading-[1.45] font-medium text-graphite-2">
          <Info size={22} className="mt-px shrink-0 text-graphite" />
          <span>{err ? tt.denied : tt.why}</span>
        </p>
      </div>
      <div className="absolute top-28 right-10 w-[476px] rounded-[40px] bg-surface px-6 pt-[22px] pb-6 shadow-soft">
        <SourceSwitch tablet onSource={onSource} />
        <div className="relative mt-[18px] aspect-[4/3] overflow-hidden rounded-[24px] bg-graphite">
          <canvas
            ref={ref}
            width={856}
            height={642}
            className={`block size-full ${camera.mirror ? "-scale-x-100" : ""}`}
          />
          <span className="absolute top-3.5 left-3.5 flex h-9 items-center gap-2 rounded-full bg-surface/90 px-3.5 text-sm font-semibold">
            <i className={`size-2.5 rounded-full ${err ? "bg-blush-deep" : "bg-sage-deep"}`} />
            {tt.live[face]}
          </span>
        </div>
        <Btn
          primary
          knob={<ArrowRight size={22} />}
          className="mt-[18px] w-full"
          disabled={err}
          onClick={() => void camera.connect(() => {}).then(onReady, () => setErr(true))}
        >
          {tt.use}
        </Btn>
        <p className="mt-3 text-center text-sm font-medium text-graphite-2">{tt.allow}</p>
      </div>
      <div className="absolute bottom-8 left-10">
        <Btn icon={<ArrowLeft size={21} />} onClick={onBack}>
          {t.back}
        </Btn>
      </div>
    </section>
  );
}
