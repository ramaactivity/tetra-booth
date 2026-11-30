import {
  ArrowUp,
  BatteryMedium,
  Camera as CameraIcon,
  CloudOff,
  CloudUpload,
  Printer,
  PrinterX,
  UserCog,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { MingleEvent } from "../bundle";
import type { CameraInfo, MingleCamera } from "../camera";
import { copy } from "../copy";
import type { DeskState } from "../desk";
import type { UploadState } from "../upload";

const t = copy.live;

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
 * M04: live view penuh layar menghadap tamu (mockup v3, DECISIONS #331). Sudut putih = area cetak, stiker nama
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
  onShoot,
  onCrew,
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
  onShoot: () => void;
  onCrew: () => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const battery = useBattery();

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

  const corner = "absolute size-11 border-white/90";
  return (
    <section className="absolute inset-0 overflow-hidden bg-ink" data-screen="live">
      <canvas ref={ref} width={1280} height={800} className="absolute inset-0 size-full" />
      <span className={`${corner} top-6 left-10 rounded-tl-[10px] border-t-4 border-l-4`} />
      <span className={`${corner} top-6 right-10 rounded-tr-[10px] border-t-4 border-r-4`} />
      <span className={`${corner} bottom-6 left-10 rounded-bl-[10px] border-b-4 border-l-4`} />
      <span className={`${corner} right-10 bottom-6 rounded-br-[10px] border-r-4 border-b-4`} />

      <div className="layered absolute -top-[3px] left-1/2 flex h-[66px] -translate-x-1/2 items-center gap-3 rounded-b-3xl border-[3px] border-t-0 border-ink bg-butter pt-1 pr-[30px] pl-[22px] text-[23px] font-extrabold tracking-[-0.015em] [--lb:3px] [--lx:6px]">
        <ArrowUp size={24} strokeWidth={3} />
        {t.look}
      </div>

      <div className="absolute top-[22px] left-[100px] flex items-center gap-2.5">
        <button
          type="button"
          aria-label={t.crew}
          onClick={onCrew}
          className="grid size-[52px] place-items-center rounded-full border-[2.5px] border-ink bg-lavender"
        >
          <UserCog size={22} strokeWidth={2.25} />
        </button>
        <span className="flex h-11 items-center gap-4 rounded-full bg-ink/80 px-4 text-[15px] font-bold text-paper">
          <span className="flex max-w-[180px] items-center gap-1.5">
            <CameraIcon size={16} strokeWidth={2.25} className="flex-none" />
            <span className="truncate">{info.model}</span>
          </span>
          {battery !== null && (
            <span className="flex items-center gap-1.5">
              <BatteryMedium size={16} strokeWidth={2.25} />
              {battery}%
            </span>
          )}
          <span className="font-mono">{t.photos(count)}</span>
        </span>
      </div>

      {/* Antrean unggah & cetak di kanan: strip kiri tetap pendek supaya tidak menabrak spanduk tamu di tengah. */}
      {(upload.pending > 0 || desk.target || desk.pending > 0) && (
        <span className="absolute top-[26px] right-[100px] flex h-11 items-center gap-4 rounded-full bg-ink/80 px-4 text-[15px] font-bold text-paper">
          {upload.pending > 0 && (
            <span className="flex items-center gap-1.5">
              {upload.error ? (
                <CloudOff size={16} strokeWidth={2.25} />
              ) : (
                <CloudUpload size={16} strokeWidth={2.25} />
              )}
              {upload.error ? t.offline(upload.pending) : t.pending(upload.pending)}
            </span>
          )}
          {(desk.target || desk.pending > 0) && (
            <span className="flex items-center gap-1.5" data-testid="desk-status">
              {desk.target && desk.check && desk.check !== "badkey" ? (
                <Printer size={16} strokeWidth={2.25} />
              ) : (
                <PrinterX size={16} strokeWidth={2.25} />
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

      {/* Kecil di pojok (masukan Rama 30 Nov di Pad 6): stiker besar menutupi wajah tamu di live view. */}
      <div className="layered absolute bottom-10 left-14 origin-bottom-left -rotate-[2deg] rounded-[18px] border-[2.5px] border-ink bg-white pt-2 pr-4 pb-2.5 pl-3.5 [--lb:2.5px] [--lx:6px] [--under:var(--lavender)]">
        {event.tagline && (
          <span className="inline-flex h-6 items-center gap-1.5 rounded-full border-2 border-ink pr-2.5 pl-1 text-xs font-bold">
            <i className="size-3.5 rounded-full border-2 border-ink bg-lavender" />
            {event.tagline}
          </span>
        )}
        <b className="mt-1 block max-w-[320px] truncate text-[24px] leading-none font-extrabold tracking-[-0.04em]">
          {event.name}
        </b>
        <span className="mt-1 block font-mono text-xs text-text-2">{event.date}</span>
      </div>

      {recent.length > 0 && (
        // Ketuk tumpukan foto = mode crew (riwayat & cetak lagi, M07; masukan Rama 30 Nov).
        <button
          type="button"
          aria-label={t.crew}
          onClick={onCrew}
          className="absolute right-[56px] bottom-[40px] size-[150px]"
        >
          {recent
            .slice(0, 3)
            .reverse()
            .map((url, i, all) => (
              <span
                key={url}
                className={`absolute w-[132px] rounded-lg border-[2.5px] border-ink bg-white p-[7px] pb-[22px] ${i === all.length - 1 ? "layered [--lx:6px]" : ""}`}
                style={{
                  right: 4 + i * 6,
                  bottom: 26 - i * 11,
                  rotate: `${[9, -6, 2][i + 3 - all.length]}deg`,
                }}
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

      {composing && (
        <span className="absolute top-1/2 left-1/2 -translate-1/2 rounded-full border-[2.5px] border-ink bg-paper px-6 py-3 text-xl font-extrabold">
          {t.composing}
        </span>
      )}

      <button
        type="button"
        aria-label={t.shoot}
        onClick={onShoot}
        disabled={composing}
        className="layered absolute top-1/2 right-[30px] grid size-[84px] -translate-y-1/2 place-items-center rounded-full border-[3px] border-ink bg-paper [--lb:3px] [--lx:6px]"
      >
        <span className="size-[58px] rounded-full border-[3px] border-ink bg-white" />
      </button>
    </section>
  );
}
