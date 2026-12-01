import { kv } from "@tetra/platform-capacitor";
import { ArrowLeft, BadgeCheck, BatteryLow, Check, ChevronRight, Info } from "lucide-react";
import { Fragment, useEffect, useState } from "react";
import type { CameraBrand, CameraInfo, CameraStage, MingleCamera } from "../camera";
import { copy } from "../copy";
import { Btn, TopBar } from "../ui";

const t = copy.camera;
const STAGES: CameraStage[] = ["cable", "mode", "permission"];
const BRANDS = Object.keys(t.brands) as CameraBrand[];

/** M03: pandu crew menyambungkan kamera per merek; live view terbuka sendiri begitu kamera siap. */
export function Camera({
  camera,
  device,
  onReady,
  onBack,
}: {
  camera: MingleCamera;
  device: string;
  onReady: (info: CameraInfo) => void;
  onBack: () => void;
}) {
  const [brand, setBrand] = useState<CameraBrand>("sony");
  const [stage, setStage] = useState<CameraStage>("cable");
  const [info, setInfo] = useState<CameraInfo | null>(null);

  useEffect(() => {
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
  }, [camera, onReady]);

  const pick = (b: CameraBrand) => {
    setBrand(b);
    void kv.set("cameraBrand", b);
  };
  const idx = info ? 3 : STAGES.indexOf(stage);
  const b = t.brands[brand];
  const head = stage === "mode" ? b : stage === "cable" ? t.cable : t.permission;

  return (
    <section className="absolute inset-0 bg-canvas text-graphite tabular-nums" data-screen="camera">
      <TopBar step={2} device={device} />
      <div className="absolute top-[122px] left-12 w-[700px]">
        <p className="text-base font-semibold text-graphite-2">{t.step(Math.min(idx + 1, 3))}</p>
        <h1 className="mt-2.5 text-[44px] leading-[1.04] font-semibold tracking-[-0.042em] text-balance">
          {head.title}
        </h1>
        {stage === "mode" &&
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
        <p className="mt-[26px] flex max-w-[560px] gap-3 text-[17px] leading-[1.45] font-medium text-graphite-2">
          <Info size={22} className="mt-px shrink-0 text-graphite" />
          <span>
            {head.why}
            {stage === "mode" && ` ${t.busy}`}
          </span>
        </p>
      </div>
      <div className="absolute top-28 right-10 w-[476px] rounded-[40px] bg-surface px-6 pt-[22px] pb-6 shadow-soft">
        <div className="grid h-[76px] grid-cols-5 gap-0.5 rounded-full bg-canvas p-1.5">
          {BRANDS.map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={brand === k}
              onClick={() => pick(k)}
              className={`rounded-full text-base font-semibold transition-colors duration-150 ${brand === k ? "bg-graphite text-[#f6f7f3]" : "text-graphite-2"}`}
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
        <div className="mt-[18px] flex h-[68px] w-full items-center justify-center gap-3.5 rounded-full text-[19px] font-semibold text-graphite-2 shadow-[inset_0_0_0_2px_var(--hairline)]">
          <Spin size={26} />
          {t.wait}
        </div>
        <p className="mt-3 text-center text-sm font-medium text-graphite-2">{t.auto}</p>
      </div>
      <div className="absolute bottom-8 left-10 flex items-center gap-[22px]">
        <Btn icon={<ArrowLeft size={21} />} onClick={onBack}>
          {t.back}
        </Btn>
        <p className="flex items-center gap-[9px] text-[15px] font-medium text-graphite-2">
          <BatteryLow size={19} />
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
