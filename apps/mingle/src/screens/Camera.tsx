import { kv } from "@tetra/platform-capacitor";
import { ArrowLeft, BadgeCheck, BatteryLow, Check, ChevronRight, Info } from "lucide-react";
import { Fragment, useEffect, useState } from "react";
import type { CameraBrand, CameraInfo, CameraStage, MingleCamera } from "../camera";
import { copy } from "../copy";
import { BottomBar, Disc, TopBar } from "../ui";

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
    <section className="absolute inset-0 bg-paper" data-screen="camera">
      <TopBar step={2} device={device} />
      <Disc className="bg-peach" style={{ left: -180, bottom: -200, width: 560, height: 560 }} />
      <div className="absolute top-[150px] left-14 w-[680px]">
        <p className="mb-2.5 text-[17px] font-bold text-text-2">{t.step(Math.min(idx + 1, 3))}</p>
        <h1 className="text-[52px] leading-[1.02] font-extrabold tracking-[-0.04em] text-balance">
          {head.title}
        </h1>
        {stage === "mode" &&
          b.paths.map((path) => (
            <div
              key={path.join(">")}
              className="mt-3 flex flex-wrap items-center gap-1.5 first-of-type:mt-8"
            >
              {path.map((p, i) => (
                <Fragment key={p}>
                  {i > 0 && <ChevronRight size={20} strokeWidth={2.75} />}
                  <span
                    className={`inline-flex h-[58px] items-center rounded-2xl border-[2.5px] border-ink px-[15px] text-xl ${i === path.length - 1 ? "layered bg-butter font-extrabold [--lx:5px]" : "bg-white font-bold"}`}
                  >
                    {p}
                  </span>
                </Fragment>
              ))}
            </div>
          ))}
        <div className="mt-[26px] grid w-[600px] grid-cols-[24px_1fr] gap-3 rounded-[18px] border-2 border-dashed border-ink bg-sky px-5 py-4 text-[17px] leading-[1.45] font-semibold text-text-3">
          <Info size={22} strokeWidth={2.25} />
          <span>
            {head.why}
            {stage === "mode" && ` ${t.busy}`}
          </span>
        </div>
      </div>
      <div className="layered absolute top-[140px] right-10 w-[464px] rounded-[32px] border-[2.5px] border-ink bg-white px-7 pt-[26px] pb-7 [--lx:10px] [--under:var(--sky)]">
        <div className="flex gap-1 rounded-2xl border-2 border-ink bg-paper p-1">
          {BRANDS.map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={brand === k}
              onClick={() => pick(k)}
              className={`h-11 flex-1 rounded-[11px] text-[15px] ${brand === k ? "bg-ink font-extrabold text-white" : "font-bold text-text-2"}`}
            >
              {t.brands[k].label}
            </button>
          ))}
        </div>
        <div className="mt-6 flex items-center justify-between gap-3">
          <b className="truncate text-[32px] font-extrabold tracking-[-0.035em]">
            {info?.model ?? t.detecting}
          </b>
          {info && (
            <span
              className={`inline-flex h-[34px] shrink-0 items-center gap-[7px] rounded-full border-2 border-ink px-3 text-[15px] font-bold ${info.tested ? "bg-mint-soft" : "bg-peach"}`}
            >
              <BadgeCheck size={17} strokeWidth={2.5} />
              {info.tested ? t.tested : t.untested}
            </span>
          )}
        </div>
        <div className="mt-[22px] border-t-2 border-dashed border-line-soft">
          {STAGES.map((s, i) => (
            <div
              key={s}
              className={`grid h-[70px] grid-cols-[32px_1fr_auto] items-center gap-3.5 border-b-2 border-dashed border-line-soft text-lg font-bold last:border-b-0 ${i > idx ? "text-muted" : ""}`}
            >
              {i < idx ? (
                <span className="grid size-[30px] place-items-center rounded-full border-[2.5px] border-ink bg-green text-white">
                  <Check size={16} strokeWidth={3} />
                </span>
              ) : i === idx ? (
                <span className="ml-[3px] size-6 animate-spin rounded-full border-[3.5px] border-line-soft border-t-ink" />
              ) : (
                <span className="size-[30px] rounded-full border-[2.5px] border-dashed border-muted" />
              )}
              {t.checks[s]}
              <small className="text-sm font-semibold text-text-2">
                {i < idx ? t.done : i === idx ? t.waiting : ""}
              </small>
            </div>
          ))}
        </div>
      </div>
      <BottomBar>
        <button
          type="button"
          onClick={onBack}
          className="layered flex h-16 items-center gap-3 rounded-[20px] border-[2.5px] border-ink bg-white px-6 text-[19px] font-extrabold [--lx:6px]"
        >
          <ArrowLeft size={20} strokeWidth={2.5} />
          {t.back}
        </button>
        <span className="flex items-center gap-2.5 text-base font-semibold text-text-3">
          <BatteryLow size={22} strokeWidth={2.25} />
          {t.battery}
        </span>
        <span className="flex h-[72px] items-center gap-3 rounded-[22px] border-[2.5px] border-dashed border-ink bg-neutral px-[30px] text-[22px] font-extrabold text-text-2">
          <span className="size-6 animate-spin rounded-full border-[3.5px] border-line-soft border-t-ink" />
          {t.wait}
        </span>
      </BottomBar>
    </section>
  );
}
