import { QrCode } from "@tetra/ui";
import {
  ArrowLeft,
  ArrowLeftRight,
  BatteryMedium,
  Camera as CameraIcon,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  Clock,
  CloudUpload,
  Delete,
  Download,
  Flag,
  FolderOpen,
  Hand,
  HardDrive,
  Images,
  Info,
  LayoutDashboard,
  Lock,
  Maximize,
  Minimize,
  Minus,
  Plus,
  Printer,
  QrCode as QrIcon,
  RefreshCw,
  RotateCcw,
  RotateCw,
  ScanFace,
  SlidersHorizontal,
  Smartphone,
  Tablet,
  Timer,
  Trash2,
  Type,
  Unplug,
  Volume2,
  X,
} from "lucide-react";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import type { MingleEvent } from "../bundle";
import {
  type CameraInfo,
  type CameraSource,
  type CamProp,
  camValue,
  type MingleCamera,
} from "../camera";
import { copy } from "../copy";
import { hasPin, setPin, verifyPin } from "../crew";
import { type DeskState, type PrintState, sessionPrint } from "../desk";
import { gb, LOW_SPACE, oldSafeSessions, openFolder, removeSessions, useSpace } from "../folder";
import { kioskLocked, setKiosk } from "../kiosk";
import { finish, type Overrides, pause, type Run, resume, runMs } from "../run";
import {
  galleryPaths,
  jobCopies,
  listSessions,
  printJobs,
  printMore,
  type SessionManifest,
  sheetCount,
} from "../sessions";
import {
  type Look,
  STICKER_CATS,
  STICKER_COLORS,
  STICKER_STYLES,
  type StickerCat,
  stickerStyle,
} from "../sticker";
import {
  Alert,
  Btn,
  KEY,
  KEY_RING,
  keyOk,
  Pad,
  screenSize,
  TopBar,
  usePortrait,
  useBattery as useTabletBattery,
} from "../ui";
import {
  allowInstall,
  checkUpdate,
  installedVersion,
  installUpdate,
  type UpdateCheck,
} from "../update";
import type { UploadState } from "../upload";
import { EventLayer, Lines, lookTexts } from "./EventText";
import { Pic } from "./Gallery";
import { MiniMap } from "./Live";

const t = copy.crew;
const b = copy.backstage;

type Page = "ring" | "cam" | "desk" | "acara" | "look" | "tab" | "rekap";
type Shot = { m: SessionManifest; print: PrintState };

const WIB = { timeZone: "Asia/Jakarta" } as const;
const clock = (iso: string) =>
  new Date(iso).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", ...WIB });
/** 252 menit → "4 jam 12 menit". */
const dur = (ms: number) => {
  const m = Math.round(ms / 60_000);
  const h = Math.floor(m / 60);
  return h ? `${h} jam${m % 60 ? ` ${m % 60} menit` : ""}` : `${m} menit`;
};

/** Persen baterai tablet; tidak tersedia = null. */
const useBattery = () => useTabletBattery()?.pct ?? null;

function Toggle({
  on,
  label,
  onChange,
}: {
  on: boolean;
  label: string;
  onChange: (v: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={`relative h-9 w-[60px] flex-none rounded-full transition-colors duration-200 ${on ? "bg-sage-deep" : "bg-hairline"}`}
    >
      <span
        className={`absolute top-1 left-1 size-7 rounded-full bg-surface shadow-soft transition-transform duration-200 ease-[var(--ease-soft)] ${on ? "translate-x-6" : ""}`}
      />
    </button>
  );
}

function Stepper({
  value,
  label,
  min,
  max,
  step,
  onChange,
}: {
  value: number;
  label: string;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
}) {
  const btn =
    "grid size-10 place-items-center rounded-full bg-surface shadow-soft active:scale-[0.95] disabled:opacity-40";
  // Nilai dari dashboard bisa di luar kelipatan (Ngaca 2 dtk, langkah 5): ketukan berikutnya kembali ke kelipatan.
  const snap = (v: number) => Math.round(v / step) * step;
  return (
    <span className="inline-flex h-12 flex-none items-center gap-1 rounded-full bg-canvas px-1">
      <button
        type="button"
        aria-label={b.less}
        disabled={value <= min}
        onClick={() => onChange(Math.max(min, snap(value - step)))}
        className={btn}
      >
        <Minus size={18} />
      </button>
      <b className="min-w-[78px] text-center text-[17px] font-semibold">{label}</b>
      <button
        type="button"
        aria-label={b.more}
        disabled={value >= max}
        onClick={() => onChange(Math.min(max, snap(value + step)))}
        className={btn}
      >
        <Plus size={18} />
      </button>
    </span>
  );
}

/** Tombol kecil di ujung baris (Kirim ulang, Cetak lagi, Ubah…). */
function Act({
  dark,
  disabled,
  children,
  onClick,
}: {
  dark?: boolean;
  disabled?: boolean;
  children: ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex h-12 flex-none items-center gap-2 rounded-full px-5 text-base font-semibold whitespace-nowrap active:scale-[0.97] ${dark ? "bg-graphite text-[#f6f7f3]" : "bg-canvas text-graphite"}`}
    >
      {children}
    </button>
  );
}

const Group = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="grid content-start gap-2">
    <h3 className="px-2 text-base font-semibold text-graphite-2">{title}</h3>
    <div className="grid rounded-[28px] bg-surface px-1.5 py-1 shadow-soft [&>*+*]:border-t [&>*+*]:border-hairline">
      {children}
    </div>
  </div>
);

/** Baris daftar Backstage: ikon bulat, judul + keterangan, aksi di kanan (ketuk baris = buka halaman). */
function Item({
  icon,
  title,
  sub,
  warn,
  action,
  onClick,
}: {
  icon: ReactNode;
  title: string;
  sub: string;
  warn?: boolean;
  action?: ReactNode;
  onClick?: () => void;
}) {
  const body = (
    <>
      <span
        className={`grid size-12 flex-none place-items-center rounded-full ${warn ? "bg-blush-soft text-blush-deep" : "bg-sage text-sage-deep"}`}
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1 text-left">
        <b className="block text-[19px] font-semibold tracking-[-0.01em]">{title}</b>
        <small
          className={`mt-0.5 block text-base leading-snug font-medium ${warn ? "text-blush-deep" : "text-graphite-2"}`}
        >
          {sub}
        </small>
      </span>
      {action ?? (onClick && <ChevronRight size={22} className="flex-none text-graphite-2" />)}
    </>
  );
  const cls = "flex min-h-[80px] items-center gap-4 px-3.5 py-2";
  return onClick && !action ? (
    <button type="button" onClick={onClick} className={`${cls} w-full active:bg-canvas`}>
      {body}
    </button>
  ) : (
    <div className={cls}>{body}</div>
  );
}

/**
 * Backstage Mingle (DECISIONS #357, mockup `docs/design/mingle/v4-lembut/m14-backstage.html` + `m16-rekap.html`):
 * PIN → menu Ringkasan / Kamera / Meja cetak / Acara / Tablet, timer acara, Selesai acara → rekap serah terima.
 */
export function Crew({
  device,
  deviceToken,
  event,
  info,
  camera,
  source,
  onSource,
  upload,
  desk,
  run,
  onRun,
  overrides,
  settings,
  onOverrides,
  unlocked,
  onUnlock,
  onBack,
  onEvents,
  onDesk,
  onReprint,
  onRetryUpload,
  onGallery,
  page0,
}: {
  device: string;
  deviceToken: string;
  event: MingleEvent;
  info: CameraInfo;
  camera: MingleCamera;
  /** Sumber foto (#363): DSLR atau kamera tablet belakang / depan. */
  source: CameraSource;
  onSource: (s: CameraSource) => void;
  upload: UploadState;
  desk: DeskState;
  run: Run;
  onRun: (r: Run) => void;
  overrides: Overrides;
  /** Setelan efektif (ubahan tablet, kalau tidak ada ikut dashboard). */
  settings: {
    resultSec: number;
    retakeMax: number;
    mode: "mingle" | "event";
    maxPrints: number;
    print: boolean;
    autoPrint: boolean;
    mirrorSec: number;
    countdownSec: number;
    countdownSound: boolean;
    look: Look;
    orientation: "landscape" | "portrait";
    camRotate: 90 | 270;
  };
  onOverrides: (o: Overrides) => void;
  unlocked: boolean;
  onUnlock: () => void;
  onBack: () => void;
  onEvents: () => void;
  onDesk: () => void;
  /** Cetak lagi diantrekan: App menyuruh meja cetak mengirim sekarang. */
  onReprint: () => void;
  onRetryUpload: () => void;
  onGallery: () => void;
  /** Halaman pembuka (kembali dari layar meja cetak = Meja cetak). */
  page0?: "desk" | undefined;
}) {
  const [open, setOpen] = useState(unlocked);
  const [page, setPage] = useState<Page>(page0 ?? (run.state === "finished" ? "rekap" : "ring"));
  // Rana kamera di Backstage = foto tes (tidak disimpan): pindah ke halaman Kamera dan tampilkan (Jakob: crew DSLR
  // mengetes dengan rana). Belum buka PIN = dibuang. App tidak memasukkannya ke sesi tamu.
  const [shutter, setShutter] = useState<string | null>(null);
  const openRef = useRef(open);
  openRef.current = open;
  useEffect(
    () =>
      camera.onShutter((blob) => {
        if (!openRef.current) return;
        setShutter(URL.createObjectURL(blob));
        setPage("cam");
      }),
    [camera],
  );
  const [shots, setShots] = useState<Shot[]>([]);
  const [confirm, setConfirm] = useState(false);
  const [, tick] = useState(0);

  // Sesi dibaca ulang tiap 5 dtk selama Backstage terbuka: hasil cetak & unggah datang dari belakang layar.
  const load = useCallback(async () => {
    const list = (await listSessions(event.id)).filter((m) => !m.test);
    setShots(await Promise.all(list.map(async (m) => ({ m, print: await sessionPrint(m) }))));
    tick((n) => n + 1);
  }, [event.id]);
  useEffect(() => {
    void load();
    const id = setInterval(() => void load(), 5000);
    return () => clearInterval(id);
  }, [load]);

  // Belum pernah ditandai Cetak = cetakan pertama (job = id sesi); sesudahnya tiap tekan = job cetak lagi baru.
  // Cetakan gagal dicetak ulang dengan jumlah lembar yang sama (Mode Event: tamu memesan 3, bukan 1).
  const reprint = async (m: SessionManifest) => {
    const last = printJobs(m).at(-1);
    await printMore(m, last ? jobCopies(m, last) : 1);
    onReprint();
    await load();
  };

  const failed = shots.filter((s) => s.print.kind === "failed");
  const queued = shots.filter((s) => s.print.kind === "waiting" || s.print.kind === "sent");
  const notUp = shots.filter((s) => !s.m.uploaded).length;
  const photos = shots.reduce((n, s) => n + s.m.shots, 0);
  const sheets = shots.reduce((n, s) => n + sheetCount(s.m), 0);
  const deskName = desk.target?.name ?? null;
  const deskBad = !desk.target || !desk.check || desk.check === "badkey";
  // Paket cetak menyala tapi meja cetak belum siap = masalah, walau belum pernah dipasang (audit 15 Des).
  const deskWarn = deskBad && (!!desk.target || settings.print);
  const now = new Date().toISOString();

  if (!open)
    return (
      <Pin
        device={device}
        deviceToken={deviceToken}
        problem={null}
        onBack={onBack}
        onOk={() => {
          setOpen(true);
          onUnlock();
        }}
      />
    );

  const nav: [Page, string, ReactNode, boolean][] = [
    ["ring", b.nav.ring, <LayoutDashboard key="r" size={21} />, false],
    ["cam", b.nav.cam, <CameraIcon key="c" size={21} />, false],
    ["desk", b.nav.desk, <Printer key="d" size={21} />, failed.length > 0 || deskWarn],
    ["acara", b.nav.acara, <SlidersHorizontal key="a" size={21} />, false],
    ["look", b.nav.look, <Type key="l" size={21} />, false],
    ["tab", b.nav.tab, <Tablet key="t" size={21} />, false],
  ];
  const deskSub = !desk.target
    ? t.desk.noneSub
    : desk.check === "badkey"
      ? t.desk.badkey
      : desk.check
        ? b.deskOk(desk.pending)
        : t.desk.off;
  const uploadSub = !notUp
    ? t.upload.done
    : upload.error
      ? t.upload.offline(notUp)
      : t.upload.pending(notUp);

  const runSub =
    run.state === "idle"
      ? b.run.idle
      : run.state === "waiting"
        ? b.run.waiting
        : run.state === "paused"
          ? b.run.paused(dur(runMs(run)))
          : run.state === "finished"
            ? b.run.finished(run.endedAt ? clock(run.endedAt) : "", dur(runMs(run)))
            : b.run.running(run.startedAt ? clock(run.startedAt) : "", dur(runMs(run)));

  const main = (() => {
    if (page === "rekap")
      return (
        <Rekap
          event={event}
          run={run}
          shots={shots}
          notUp={notUp}
          failed={failed.length}
          queued={queued.length}
          photos={photos}
          sheets={sheets}
          onRun={onRun}
          onRetry={onRetryUpload}
          onDesk={() => setPage("desk")}
          onClose={() => setPage("ring")}
        />
      );
    if (page === "cam")
      return (
        <CamPage
          camera={camera}
          info={info}
          last={shots[0]?.m.createdAt}
          photos={photos}
          rotate={source === "dslr" && settings.orientation === "portrait" ? settings.camRotate : 0}
          onRotate={(camRotate) => onOverrides({ ...overrides, camRotate })}
          source={source}
          onSource={onSource}
          shutter={shutter}
          onShutterSeen={() => setShutter(null)}
        />
      );
    if (page === "desk")
      return (
        <Page title={b.nav.desk} sub={deskName ?? t.desk.noneSub}>
          <Group title={b.groups.desk}>
            <Item
              icon={<Printer size={22} />}
              warn={deskWarn}
              title={deskName ?? t.desk.none}
              sub={deskSub}
              action={<Act onClick={onDesk}>{desk.target ? t.desk.change : t.desk.connect}</Act>}
            />
            {desk.target && (
              <Item
                icon={<Download size={22} />}
                warn={desk.backup?.ok === false}
                title={b.backup.title}
                sub={
                  !desk.backup
                    ? b.backup.wait
                    : !desk.backup.ok
                      ? b.backup.old
                      : desk.backup.left > 0
                        ? b.backup.left(desk.backup.left)
                        : b.backup.done
                }
              />
            )}
          </Group>
          {failed.length > 0 && (
            <Group title={b.groups.failed}>
              {failed.slice(0, 4).map((s) => (
                <Item
                  key={s.m.id}
                  icon={<CircleAlert size={22} />}
                  warn
                  title={b.failedOne(s.m.pickupCode, clock(s.m.createdAt))}
                  sub={s.print.kind === "failed" && s.print.error ? s.print.error : b.failedHint}
                  action={
                    <Act dark onClick={() => void reprint(s.m)}>
                      {t.reprint}
                    </Act>
                  }
                />
              ))}
            </Group>
          )}
        </Page>
      );
    if (page === "acara") {
      const set = (o: Overrides) => onOverrides(o);
      const n = Object.values(overrides).filter((v) => v !== undefined).length;
      const dot = (k: keyof Overrides) =>
        overrides[k] !== undefined && (
          <i className="ml-2 inline-block size-2 rounded-full bg-[#d6a93f] align-middle" />
        );
      return (
        <Page
          title={b.nav.acara}
          sub={b.acaraSub}
          right={n > 0 ? <Act onClick={() => set({})}>{b.reset(n)}</Act> : undefined}
        >
          <div className="grid min-h-0 grid-cols-2 content-start gap-4 portrait:grid-cols-1">
            <div className="grid content-start gap-4">
              <Group title={b.groups.shoot}>
                <Item
                  icon={<ScanFace size={22} />}
                  title={b.set.mirror}
                  sub={b.set.mirrorSub}
                  action={
                    <span className="flex items-center">
                      {dot("mirrorSec")}
                      <span className="ml-3">
                        <Stepper
                          value={settings.mirrorSec}
                          label={settings.mirrorSec ? `${settings.mirrorSec} detik` : b.set.off}
                          min={0}
                          max={30}
                          step={5}
                          onChange={(v) => set({ ...overrides, mirrorSec: v })}
                        />
                      </span>
                    </span>
                  }
                />
                <Item
                  icon={<Timer size={22} />}
                  title={b.set.countdown}
                  sub={b.set.countdownSub}
                  action={
                    <span className="flex items-center">
                      {dot("countdownSec")}
                      <span className="ml-3">
                        <Stepper
                          value={settings.countdownSec}
                          label={`${settings.countdownSec} detik`}
                          min={1}
                          max={10}
                          step={1}
                          onChange={(v) => set({ ...overrides, countdownSec: v })}
                        />
                      </span>
                    </span>
                  }
                />
                <Item
                  icon={<Volume2 size={22} />}
                  title={b.set.sound}
                  sub={b.set.soundSub}
                  action={
                    <span className="flex items-center gap-3">
                      {dot("countdownSound")}
                      <Toggle
                        on={settings.countdownSound}
                        label={b.set.sound}
                        onChange={(v) => set({ ...overrides, countdownSound: v })}
                      />
                    </span>
                  }
                />
                <Item
                  icon={<Smartphone size={22} />}
                  title={b.set.portrait}
                  sub={b.set.portraitSub}
                  action={
                    <span className="flex items-center gap-3">
                      {dot("orientation")}
                      <Toggle
                        on={settings.orientation === "portrait"}
                        label={b.set.portrait}
                        onChange={(v) =>
                          set({ ...overrides, orientation: v ? "portrait" : "landscape" })
                        }
                      />
                    </span>
                  }
                />
              </Group>
              <Group title={b.groups.lock}>
                <KioskRow />
              </Group>
            </div>
            <div className="grid content-start gap-4">
              <Group title={b.groups.mode}>
                <Item
                  icon={<Tablet size={22} />}
                  title={b.set.eventMode}
                  sub={settings.mode === "event" ? b.set.eventModeOn : b.set.eventModeOff}
                  action={
                    <span className="flex items-center gap-3">
                      {dot("mode")}
                      <Toggle
                        on={settings.mode === "event"}
                        label={b.set.eventMode}
                        onChange={(v) => set({ ...overrides, mode: v ? "event" : "mingle" })}
                      />
                    </span>
                  }
                />
              </Group>
              <Group title={b.groups.result}>
                <Item
                  icon={<Clock size={22} />}
                  title={b.set.resultSec}
                  sub={b.set.resultSecSub}
                  action={
                    <span className="flex items-center">
                      {dot("resultSec")}
                      <span className="ml-3">
                        <Stepper
                          value={settings.resultSec}
                          label={`${settings.resultSec} detik`}
                          min={10}
                          max={120}
                          step={10}
                          onChange={(v) => set({ ...overrides, resultSec: v })}
                        />
                      </span>
                    </span>
                  }
                />
                <Item
                  icon={<RotateCcw size={22} />}
                  title={b.set.retake}
                  sub={b.set.retakeSub}
                  action={
                    <span className="flex items-center">
                      {dot("retakeMax")}
                      <span className="ml-3">
                        <Stepper
                          value={settings.retakeMax}
                          label={`${settings.retakeMax}×`}
                          min={0}
                          max={5}
                          step={1}
                          onChange={(v) => set({ ...overrides, retakeMax: v })}
                        />
                      </span>
                    </span>
                  }
                />
              </Group>
              <Group title={b.groups.print}>
                <Item
                  icon={<Printer size={22} />}
                  title={t.printPkg.title}
                  sub={settings.print ? t.printPkg.on : t.printPkg.off}
                  action={
                    <span className="flex items-center gap-3">
                      {dot("print")}
                      <Toggle
                        on={settings.print}
                        label={t.printPkg.title}
                        onChange={(v) => set({ ...overrides, print: v })}
                      />
                    </span>
                  }
                />
                {settings.print && settings.mode === "event" && (
                  <Item
                    icon={<Printer size={22} />}
                    title={b.set.maxPrints}
                    sub={b.set.maxPrintsSub}
                    action={
                      <span className="flex items-center">
                        {dot("maxPrints")}
                        <span className="ml-3">
                          <Stepper
                            value={settings.maxPrints}
                            label={`${settings.maxPrints} lembar`}
                            min={1}
                            max={10}
                            step={1}
                            onChange={(v) => set({ ...overrides, maxPrints: v })}
                          />
                        </span>
                      </span>
                    }
                  />
                )}
                {settings.print && settings.mode !== "event" && (
                  <Item
                    icon={<Printer size={22} />}
                    title={b.set.autoPrint}
                    sub={b.set.autoPrintSub}
                    action={
                      <span className="flex items-center gap-3">
                        {dot("autoPrint")}
                        <Toggle
                          on={settings.autoPrint}
                          label={b.set.autoPrint}
                          onChange={(v) => set({ ...overrides, autoPrint: v })}
                        />
                      </span>
                    }
                  />
                )}
              </Group>
            </div>
          </div>
        </Page>
      );
    }
    if (page === "look")
      return (
        <LookPage
          event={event}
          photo={shots[0] ? galleryPaths(shots[0].m).thumb : null}
          look={settings.look}
          onChange={(o) => onOverrides({ ...overrides, look: { ...settings.look, ...o } })}
        />
      );
    if (page === "tab")
      return <TabPage device={device} token={deviceToken} eventId={event.id} onEvents={onEvents} />;
    return (
      <Page title={b.nav.ring} sub={b.counts(shots.length, photos, sheets)}>
        <Flow run={run} />
        <div className="grid min-h-0 grid-cols-2 content-start gap-4 portrait:grid-cols-1">
          <div className="grid content-start gap-4">
            <Group title={b.groups.action}>
              {failed[0] ? (
                <Item
                  icon={<CircleAlert size={22} />}
                  warn
                  title={t.failedTitle(failed[0].m.pickupCode, failed.length - 1)}
                  sub={t.failedSub(
                    deskName ?? "meja cetak",
                    failed[0].print.kind === "failed" ? failed[0].print.error : null,
                  )}
                  action={
                    <Act dark onClick={() => failed[0] && void reprint(failed[0].m)}>
                      {t.reprint}
                    </Act>
                  }
                />
              ) : deskWarn ? (
                <Item
                  icon={<Printer size={22} />}
                  warn
                  title={b.deskWarn}
                  sub={b.deskWarnSub(deskSub)}
                  action={
                    <Act dark onClick={onDesk}>
                      {desk.target ? t.desk.change : t.desk.connect}
                    </Act>
                  }
                />
              ) : (
                <Item icon={<CircleCheck size={22} />} title={b.allGood} sub={b.allGoodSub} />
              )}
            </Group>
            <Group title={b.groups.devices}>
              <Item
                icon={<CameraIcon size={22} />}
                title={b.nav.cam}
                sub={`${info.model} · ${t.camera}`}
                onClick={() => setPage("cam")}
              />
              <Item
                icon={<Printer size={22} />}
                warn={deskWarn}
                title={b.nav.desk}
                sub={deskName ? `${deskName} · ${deskSub}` : deskSub}
                onClick={() => setPage("desk")}
              />
              <Item
                icon={<CloudUpload size={22} />}
                warn={notUp > 0 && !!upload.error}
                title={b.upload}
                sub={uploadSub}
                action={notUp > 0 ? <Act onClick={onRetryUpload}>{b.retry}</Act> : undefined}
              />
            </Group>
          </div>
          <div className="grid content-start gap-4">
            <Group title={b.groups.guests}>
              <Item
                icon={<Printer size={22} />}
                title={t.printPkg.title}
                sub={settings.print ? t.printPkg.on : t.printPkg.off}
                action={
                  <Toggle
                    on={settings.print}
                    label={t.printPkg.title}
                    onChange={(v) => onOverrides({ ...overrides, print: v })}
                  />
                }
              />
              <Item
                icon={<Images size={22} />}
                title={t.gallery.title}
                sub={b.gallerySub(shots.length)}
                onClick={onGallery}
              />
            </Group>
            <Group title={b.groups.event}>
              <Item
                icon={<Timer size={22} />}
                title={b.run.title}
                sub={runSub}
                action={
                  run.state === "running" ? (
                    <Act onClick={() => onRun(pause(run, now))}>{b.run.pause}</Act>
                  ) : run.state === "paused" ? (
                    <Act dark onClick={() => onRun(resume(run, now))}>
                      {b.run.resume}
                    </Act>
                  ) : undefined
                }
              />
              <Item
                icon={<Flag size={22} />}
                title={b.rekap}
                sub={run.state === "finished" ? b.rekapReady : b.rekapLater}
                onClick={() => setPage("rekap")}
              />
            </Group>
          </div>
        </div>
      </Page>
    );
  })();

  return (
    <section className="absolute inset-0 bg-canvas text-graphite tabular-nums" data-screen="crew">
      <nav className="absolute top-6 bottom-6 left-6 flex w-[232px] flex-col gap-1.5 rounded-[32px] bg-surface px-3.5 pt-[22px] pb-[18px] shadow-soft portrait:top-[100px] portrait:right-6 portrait:bottom-auto portrait:w-auto portrait:flex-row portrait:rounded-[26px] portrait:p-1.5">
        <div className="px-2.5 pb-3.5 portrait:hidden">
          <b className="block text-[26px] font-semibold tracking-[-0.035em]">{b.title}</b>
          <small className="mt-1 block text-sm leading-snug font-medium text-graphite-2">
            {event.name}
            <br />
            {event.date}
          </small>
        </div>
        {nav.map(([k, label, icon, dot]) => (
          <button
            key={k}
            type="button"
            onClick={() => setPage(k)}
            className={`relative flex h-[60px] items-center gap-3 rounded-full px-4 text-[19px] font-semibold transition-colors duration-150 portrait:flex-1 portrait:flex-col portrait:justify-center portrait:gap-1 portrait:rounded-[20px] portrait:px-1 portrait:text-sm ${page === k || (k === "ring" && page === "rekap") ? "bg-graphite text-[#f6f7f3]" : "text-graphite-2"}`}
          >
            {icon}
            {label}
            {dot && (
              <i className="ml-auto size-2.5 rounded-full bg-blush-deep portrait:absolute portrait:top-2 portrait:right-3" />
            )}
          </button>
        ))}
        <InfoBox device={device} />
      </nav>
      <PortraitHead event={event} />

      <div className="absolute top-6 right-6 bottom-[112px] left-[280px] flex flex-col gap-4 portrait:top-[192px] portrait:right-5 portrait:left-5 portrait:overflow-y-auto portrait:px-1 portrait:pb-2">
        {main}
      </div>

      {page !== "rekap" && (
        <div className="absolute right-6 bottom-6 left-[280px] flex h-[72px] items-center gap-3 portrait:left-6">
          {run.state !== "finished" && (
            <Btn
              knob={<Flag size={21} />}
              onClick={() => setConfirm(true)}
              className="h-[72px]! pr-2.5! pl-7! text-[21px]! shadow-[inset_0_0_0_2px_var(--hairline)]! bg-surface!"
            >
              {b.finish}
            </Btn>
          )}
          <span className="flex-1" />
          <Btn primary knob={<CameraIcon size={22} />} onClick={onBack}>
            {t.back}
          </Btn>
        </div>
      )}

      {confirm && (
        <div className="absolute inset-0 z-20 grid place-items-center bg-graphite/50">
          <div className="grid w-[620px] gap-3.5 rounded-[36px] bg-surface p-8 shadow-float">
            <b className="text-[30px] font-semibold tracking-[-0.03em]">{b.confirm.title}</b>
            <p className="text-lg leading-relaxed font-medium text-graphite-2">
              {b.confirm.body(clock(now))}
            </p>
            <div className="mt-1.5 flex items-center gap-3">
              <Btn
                onClick={() => setConfirm(false)}
                className="shadow-[inset_0_0_0_2px_var(--hairline)]! bg-transparent!"
              >
                {b.confirm.no}
              </Btn>
              <span className="flex-1" />
              <Btn
                primary
                knob={<Flag size={21} />}
                onClick={() => {
                  onRun(finish(run, now));
                  setConfirm(false);
                  setPage("rekap");
                }}
              >
                {b.confirm.yes}
              </Btn>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

/** Kunci layar acara (sematan layar Android): hanya bisa dibuka dari Backstage yang dijaga PIN. */
function KioskRow() {
  const [on, setOn] = useState<boolean | null>(null);
  // Android meminta konfirmasi "Sematkan aplikasi?" dulu, dan crew bisa melepas lewat tombol sistem: status dibaca
  // ulang tiap 2 dtk supaya sakelar selalu cocok dengan keadaan sebenarnya.
  useEffect(() => {
    const read = () => void kioskLocked().then(setOn, () => setOn(false));
    read();
    const id = setInterval(read, 2000);
    return () => clearInterval(id);
  }, []);
  return (
    <Item
      icon={<Lock size={22} />}
      title={b.set.kiosk}
      sub={on ? b.set.kioskOn : b.set.kioskSub}
      action={
        <Toggle
          on={!!on}
          label={b.set.kiosk}
          onChange={(v) => {
            void setKiosk(v)
              .then(() => kioskLocked())
              .then(setOn, () => setOn(false));
          }}
        />
      }
    />
  );
}

/**
 * Tampilan (M17 + font M18): pratinjau layar foto, tab Teks (ketik & sembunyikan tagline / nama / tanggal) dan Atur
 * (baris atas, posisi, ukuran, jarak tanggal, warna, gradasi), gaya huruf per jenis acara, pratinjau layar penuh.
 * Berlaku di tablet ini untuk acara ini.
 */
function LookPage({
  event,
  photo,
  look,
  onChange,
}: {
  event: MingleEvent;
  photo: string | null;
  look: Look;
  onChange: (o: Partial<Look>) => void;
}) {
  const l = b.look;
  const [tab, setTab] = useState<"text" | "set">("text");
  const [cat, setCat] = useState<StickerCat>(stickerStyle(look.style).cat);
  const [full, setFull] = useState(false);
  const txt = lookTexts(event, { ...look, tag: "", name: "", date: "" });
  // Pratinjau = layar foto diperkecil; layar tegak (M19) → pratinjau tegak di kiri panel.
  const portrait = usePortrait();
  const { W, H } = screenSize(portrait);
  const pw = portrait ? 300 : 560;
  const P = pw / W;

  const seg = <K extends string>(opts: [K, string][], on: K, pick: (k: K) => void) => (
    <span className="grid h-11 flex-1 auto-cols-fr grid-flow-col gap-0.5 rounded-full bg-canvas p-1">
      {opts.map(([k, label]) => (
        <button
          key={k}
          type="button"
          aria-pressed={on === k}
          onClick={() => pick(k)}
          className={`rounded-full text-base font-semibold whitespace-nowrap transition-[background-color,box-shadow] duration-200 ${on === k ? "bg-surface text-graphite shadow-soft" : "text-graphite-2"}`}
        >
          {label}
        </button>
      ))}
    </span>
  );
  const row = (label: string, control: ReactNode) => (
    <div className="grid min-h-[46px] grid-cols-[120px_minmax(0,1fr)] items-center gap-3 px-3">
      <span className="text-[17px] font-semibold whitespace-nowrap">{label}</span>
      <span className="flex [&>span]:w-full [&>span]:justify-between">{control}</span>
    </div>
  );
  const field = (
    label: string,
    key: "tag" | "name" | "date",
    onKey: "tagOn" | "nameOn" | "dateOn",
    fallback: string,
    hint: string,
  ) => (
    <div className="grid gap-1.5">
      <span className="px-2 text-base font-semibold text-graphite-2">{label}</span>
      <div className="flex items-center gap-3">
        <label className="flex h-14 min-w-0 flex-1 items-center gap-2 rounded-[18px] bg-surface px-4 shadow-soft">
          <input
            value={look[key]}
            maxLength={80}
            placeholder={fallback || l.typeHere}
            onChange={(e) => onChange({ [key]: e.target.value })}
            className="min-w-0 flex-1 bg-transparent text-lg font-medium text-graphite outline-none placeholder:text-graphite"
          />
          {!look[key] && fallback && (
            <small className="flex-none text-sm font-semibold text-sage-deep portrait:hidden">
              {hint}
            </small>
          )}
        </label>
        <Toggle on={look[onKey]} label={l.show(label)} onChange={(v) => onChange({ [onKey]: v })} />
      </div>
    </div>
  );

  return (
    <Page
      title={b.nav.look}
      sub={l.sub}
      right={
        <Act dark onClick={() => setFull(true)}>
          <Maximize size={19} />
          {l.full}
        </Act>
      }
    >
      <div className="grid gap-4" style={{ gridTemplateColumns: `${pw}px minmax(0,1fr)` }}>
        {/* Layar foto 1280×800 diperkecil: posisi & ukuran teks sama persis dengan live view. */}
        <div
          className="relative self-start overflow-hidden rounded-[24px] bg-graphite shadow-soft"
          style={{ width: pw, height: H * P }}
        >
          <div
            className="absolute top-0 left-0 origin-top-left"
            style={{ width: W, height: H, transform: `scale(${P})` }}
          >
            {photo && (
              <Pic
                path={photo}
                className="absolute inset-0 size-full object-cover object-[50%_30%]"
              />
            )}
            <EventLayer event={event} look={look} drag={{ scale: P, onChange }} size={{ W, H }} />
          </div>
          {look.pos === "free" && (
            <span className="absolute top-3 left-1/2 flex h-9 -translate-x-1/2 items-center gap-2 rounded-full bg-surface/95 px-4 text-sm font-semibold whitespace-nowrap">
              <Hand size={16} />
              {l.dragHint}
            </span>
          )}
        </div>
        <div className="grid content-start gap-3">
          {seg<"text" | "set">(
            [
              ["text", l.tabs.text],
              ["set", l.tabs.set],
            ],
            tab,
            setTab,
          )}
          {tab === "text" ? (
            <div className="grid gap-2.5">
              {field(l.tag, "tag", "tagOn", txt.tag, l.useTag)}
              {field(l.name, "name", "nameOn", txt.name, l.useName)}
              {field(l.date, "date", "dateOn", txt.date, l.useDate)}
            </div>
          ) : (
            <div className="grid rounded-[24px] bg-surface py-1 shadow-soft [&>*+*]:border-t [&>*+*]:border-hairline">
              {row(
                l.top,
                seg(
                  [
                    ["tag", l.topOpts.tag],
                    ["date", l.topOpts.date],
                  ],
                  look.top,
                  (top) => onChange({ top }),
                ),
              )}
              {row(
                l.pos,
                seg(
                  [
                    ["left", l.posOpts.left],
                    ["center", l.posOpts.center],
                    ["free", l.posOpts.free],
                  ],
                  look.pos,
                  (pos) => onChange({ pos }),
                ),
              )}
              {row(
                l.size,
                <Stepper
                  value={look.size}
                  label={`${look.size}%`}
                  min={60}
                  max={200}
                  step={10}
                  onChange={(size) => onChange({ size })}
                />,
              )}
              {row(
                l.gap,
                <Stepper
                  value={look.gap}
                  label={`${look.gap} px`}
                  min={0}
                  max={40}
                  step={2}
                  onChange={(gap) => onChange({ gap })}
                />,
              )}
              {row(
                l.color,
                <span className="flex flex-1 items-center justify-between px-1">
                  {(Object.keys(STICKER_COLORS) as Look["color"][]).map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-label={l.colors[c]}
                      aria-pressed={look.color === c}
                      onClick={() => onChange({ color: c })}
                      // Cincin pilihan di dalam tombol 44 px: dulu outline 40+12 px menimpa baris atas-bawah (uji Huawei 17 Des).
                      className={`grid size-11 place-items-center rounded-full ${look.color === c ? "shadow-[inset_0_0_0_3px_var(--color-sage-deep)]" : ""}`}
                    >
                      <span
                        className="size-[30px] rounded-full shadow-[inset_0_0_0_2px_var(--hairline)]"
                        style={{ background: STICKER_COLORS[c] }}
                      />
                    </button>
                  ))}
                </span>,
              )}
              {row(
                l.scrim,
                seg(
                  [
                    ["off", l.scrimOpts.off],
                    ["soft", l.scrimOpts.soft],
                    ["strong", l.scrimOpts.strong],
                  ],
                  look.scrim,
                  (scrim) => onChange({ scrim }),
                ),
              )}
            </div>
          )}
        </div>
      </div>

      <div className="grid gap-2.5">
        <div className="flex items-center gap-2">
          <span className="mr-2 px-1 text-[17px] font-semibold">{l.styleTitle}</span>
          {STICKER_CATS.map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={cat === c}
              onClick={() => setCat(c)}
              className={`h-11 rounded-full px-4 text-base font-semibold transition-colors duration-200 ${cat === c ? "bg-graphite text-[#f6f7f3]" : "bg-surface text-graphite-2 shadow-soft"}`}
            >
              {l.cats[c]}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-4 gap-3 portrait:grid-cols-2">
          {STICKER_STYLES.filter((s) => s.cat === cat).map((s) => (
            <button
              key={s.id}
              type="button"
              aria-pressed={look.style === s.id}
              onClick={() => onChange({ style: s.id })}
              className={`grid h-[150px] content-center overflow-hidden rounded-[22px] bg-surface px-4 text-left text-graphite shadow-soft transition-[outline-color] duration-200 ${look.style === s.id ? "outline-[3px] outline-offset-[3px] outline-sage-deep" : "outline-transparent"}`}
            >
              <Lines event={event} look={{ ...look, style: s.id, size: 100 }} k={0.42} />
            </button>
          ))}
        </div>
      </div>

      {full && (
        <div className="fixed inset-0 z-50 bg-graphite" data-testid="look-full">
          {photo && (
            <Pic
              path={photo}
              className="absolute inset-0 size-full object-cover object-[50%_30%]"
            />
          )}
          <EventLayer event={event} look={look} drag={{ scale: 1, onChange }} size={{ W, H }} />
          {event.layout.slots.length > 1 && (
            <MiniMap layout={event.layout} idx={0} filled={[]} small={portrait} />
          )}
          <button
            type="button"
            onClick={() => setFull(false)}
            className="absolute top-[18px] left-1/2 flex h-[60px] -translate-x-1/2 items-center gap-2.5 rounded-full bg-surface pr-6 pl-5 text-[19px] font-semibold text-graphite shadow-over active:scale-[0.97]"
          >
            <X size={21} />
            {l.close}
          </button>
        </div>
      )}
    </Page>
  );
}

/** Kepala Backstage tegak (M19g): judul + acara kiri, kamera & baterai sebagai chip kecil di kanan. */
function PortraitHead({ event }: { event: MingleEvent }) {
  const battery = useBattery();
  const chip =
    "flex h-10 items-center gap-2 rounded-full bg-surface px-3.5 text-[15px] font-semibold text-graphite-2 shadow-soft";
  return (
    <div className="absolute top-6 right-6 left-6 hidden items-start gap-4 portrait:flex">
      <span className="min-w-0 flex-1">
        <b className="block text-[30px] font-semibold tracking-[-0.035em]">{b.title}</b>
        <small className="block truncate text-base font-medium text-graphite-2">
          {event.name} · {event.date}
        </small>
      </span>
      {battery !== null && (
        <span className={chip}>
          <BatteryMedium
            size={17}
            className={battery < 20 ? "text-blush-deep" : "text-sage-deep"}
          />
          {battery}%
        </span>
      )}
    </div>
  );
}

/**
 * Kotak info di bawah menu (masukan Rama 1 Des): baterai & nama tablet. Kamera dan jumlah foto tidak diulang di sini,
 * sudah ada di Ringkasan (audit 6 hukum 15 Des, Miller).
 */
function InfoBox({ device }: { device: string }) {
  const battery = useBattery();
  const row = "flex items-center gap-2.5 text-[15px] font-medium text-graphite";
  return (
    <div className="mt-auto grid gap-2.5 rounded-[22px] bg-canvas px-4 py-3.5 portrait:hidden">
      {battery !== null && (
        <span className={row}>
          <BatteryMedium
            size={17}
            className={`flex-none ${battery < 20 ? "text-blush-deep" : "text-sage-deep"}`}
          />
          {b.info.battery(battery)}
        </span>
      )}
      <span className="flex items-center gap-2 border-t border-hairline pt-2.5 text-sm font-medium text-graphite-2">
        <Tablet size={15} className="flex-none" />
        <span className="truncate">{device}</span>
      </span>
    </div>
  );
}

function Page({
  title,
  sub,
  right,
  children,
}: {
  title: string;
  sub?: string;
  right?: ReactNode;
  children: ReactNode;
}) {
  return (
    <>
      <div className="flex items-end gap-4 px-1 pt-1">
        {/* Layar tegak: keterangan di bawah judul supaya tidak patah dua baris di samping judul. */}
        <div className="flex min-w-0 items-end gap-4 portrait:flex-col portrait:items-start portrait:gap-0.5">
          <h1 className="text-[34px] font-semibold tracking-[-0.035em]">{title}</h1>
          {sub && (
            <small className="pb-1.5 text-[17px] font-medium text-graphite-2 portrait:pb-0">
              {sub}
            </small>
          )}
        </div>
        <span className="flex-1" />
        {right}
      </div>
      {children}
    </>
  );
}

/** Strip alur kerja 3 langkah (pola booth): Siapkan → Selama acara → Setelah acara. */
function Flow({ run }: { run: Run }) {
  const at = run.state === "finished" ? 2 : run.state === "idle" ? 0 : 1;
  return (
    <ol className="grid grid-cols-3 gap-2.5">
      {b.flow.map((label, i) => {
        const done = i < at;
        const now = i === at;
        return (
          <li
            key={label}
            className={`flex h-16 items-center gap-3 rounded-[22px] px-[18px] text-lg font-semibold ${now ? "bg-sage" : done ? "" : "text-graphite-2"}`}
          >
            <span
              className={`grid size-8 flex-none place-items-center rounded-full text-[15px] ${done ? "bg-sage text-sage-deep" : now ? "bg-surface" : "bg-canvas text-graphite-2"}`}
            >
              {done ? <Check size={17} strokeWidth={2.6} /> : i + 1}
            </span>
            {label}
            <em
              className={`ml-auto text-sm font-semibold not-italic ${now ? "text-sage-deep" : "text-graphite-2"}`}
            >
              {done ? b.flowDone : now ? b.flowNow : b.flowNext}
            </em>
          </li>
        );
      })}
    </ol>
  );
}

/** Halaman Kamera: live view + Tes jepret (foto tes tidak disimpan) + status. */
/** ◀ nilai ▶: satu ketukan = satu langkah (ISO 400 → 500), efeknya langsung terlihat di live view. */
function Step({ p, onPick }: { p: CamProp; onPick: (v: string) => void }) {
  const i = p.options.indexOf(p.value);
  const go = (d: number) => {
    const o = p.options[Math.min(p.options.length - 1, Math.max(0, (i < 0 ? 0 : i) + d))];
    if (o !== undefined && o !== p.value) onPick(o);
  };
  const label = b.cam.prop[p.name] ?? p.name;
  const btn =
    "grid size-11 flex-none place-items-center rounded-full bg-canvas active:scale-[0.95] disabled:opacity-30";
  return (
    <div data-testid={`prop-${p.name}`} className="flex items-center gap-3 py-2 pr-1.5 pl-3.5">
      <b className="min-w-0 flex-1 text-[17px] font-semibold tracking-[-0.01em]">{label}</b>
      <button
        type="button"
        aria-label={`${label} turun`}
        disabled={i === 0}
        onClick={() => go(-1)}
        className={btn}
      >
        <ChevronLeft size={20} />
      </button>
      <span className="w-[124px] truncate text-center text-[17px] font-semibold tabular-nums">
        {camValue(p.name, p.value)}
      </span>
      <button
        type="button"
        aria-label={`${label} naik`}
        disabled={i === p.options.length - 1}
        onClick={() => go(1)}
        className={btn}
      >
        <ChevronRight size={20} />
      </button>
    </div>
  );
}

/**
 * Setelan eksposur DSLR seperti desktop (Rama 16 Des, #408): ISO/shutter live view terpisah dari ISO/shutter saat
 * jepret, misalnya live view terang untuk tamu sementara foto memakai ISO rendah + flash.
 */
function CamSettings({ camera }: { camera: MingleCamera }) {
  const [props, setProps] = useState<CamProp[] | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => {
    camera.props?.().then(setProps, (e: unknown) => {
      console.error("setelan kamera tidak terbaca", e);
      setProps([]);
    });
  }, [camera]);
  useEffect(load, [load]);
  if (!camera.props) return null;
  const note = (text: string) => (
    <p className="px-2 pt-1 text-[15px] leading-snug font-medium text-graphite-2">{text}</p>
  );
  if (props === null) return note(b.cam.propsLoading);
  if (!props.length) return note(b.cam.propsNone);
  const set = (name: string, value: string) => {
    setFailed(false);
    setProps((ps) => ps?.map((x) => (x.name === name ? { ...x, value } : x)) ?? ps);
    camera.setProp?.(name, value).catch((e: unknown) => {
      console.error("setelan kamera ditolak", name, value, e);
      setFailed(true);
      load();
    });
  };
  const live = ["iso", "shutterspeed"];
  const shot = ["iso_capture", "shutter_capture"];
  const groups: [string, string | undefined, CamProp[]][] = [
    [b.cam.liveTitle, b.cam.liveHint, props.filter((x) => live.includes(x.name))],
    [b.cam.shotTitle, b.cam.shotHint, props.filter((x) => shot.includes(x.name))],
    [
      b.cam.otherTitle,
      undefined,
      props.filter((x) => !live.includes(x.name) && !shot.includes(x.name)),
    ],
  ];
  return (
    <>
      {failed && (
        <p className="px-2 text-[15px] font-semibold text-blush-deep">{b.cam.propFailed}</p>
      )}
      {groups.map(
        ([title, hint, items]) =>
          items.length > 0 && (
            <Group key={title} title={title}>
              {hint && (
                <p className="px-3.5 pt-2.5 pb-2 text-[15px] leading-snug font-medium text-graphite-2">
                  {hint}
                </p>
              )}
              {items.map((p) => (
                <Step key={p.name} p={p} onPick={(v) => set(p.name, v)} />
              ))}
            </Group>
          ),
      )}
    </>
  );
}

/** Setelan kamera saat sebuah foto tes diambil (nilai asli kamera). */
type ShotSet = { iso?: string; shutter?: string; aperture?: string; wb?: string };
type TestShot = { n: number; url: string; s: ShotSet };
const SHOTS_MAX = 6;

/** Setelan yang dipakai kamera: jepret dari tablet = setelan "saat jepret" kalau diisi, rana kamera = live view. */
async function shotSettings(camera: MingleCamera, fromTablet: boolean): Promise<ShotSet> {
  const ps = (await camera.props?.().catch(() => [])) ?? [];
  const v = (n: string) => ps.find((x) => x.name === n)?.value || undefined;
  const s: ShotSet = {};
  const iso = (fromTablet && v("iso_capture")) || v("iso");
  const shutter = (fromTablet && v("shutter_capture")) || v("shutterspeed");
  const aperture = v("aperture") ?? v("f-number");
  const wb = v("whitebalance");
  if (iso) s.iso = iso;
  if (shutter) s.shutter = shutter;
  if (aperture) s.aperture = aperture;
  if (wb) s.wb = wb;
  return s;
}

/** Pakai setelan foto tes (seperti desktop): ISO/shutter ke setelan "saat jepret", bukaan & WB langsung ke kamera. */
async function applyShot(camera: MingleCamera, s: ShotSet) {
  if (!camera.props || !camera.setProp) return;
  const names = new Set((await camera.props()).map((x) => x.name));
  const pairs: [string, string | undefined][] = [
    [names.has("iso_capture") ? "iso_capture" : "iso", s.iso],
    [names.has("shutter_capture") ? "shutter_capture" : "shutterspeed", s.shutter],
    [names.has("aperture") ? "aperture" : "f-number", s.aperture],
    ["whitebalance", s.wb],
  ];
  for (const [n, v] of pairs) if (v && names.has(n)) await camera.setProp(n, v);
}

const shotLine = (s: ShotSet) =>
  [
    s.iso && `ISO ${camValue("iso", s.iso)}`,
    s.shutter,
    s.aperture && (/^f/i.test(s.aperture) ? s.aperture : `f/${s.aperture}`),
    s.wb,
  ]
    .filter(Boolean)
    .join(" · ") || "—";

function CamPage({
  camera,
  info,
  last,
  photos,
  rotate,
  onRotate,
  source,
  onSource,
  shutter,
  onShutterSeen,
}: {
  camera: MingleCamera;
  info: CameraInfo;
  last?: string | undefined;
  photos: number;
  /** Mode portrait: putaran gambar kamera tegak (#353), 0 = mendatar. */
  rotate: 0 | 90 | 270;
  onRotate: (r: 90 | 270) => void;
  source: CameraSource;
  onSource: (s: CameraSource) => void;
  /** Jepretan rana kamera selama Backstage terbuka (object URL), ditampilkan sebagai foto tes. */
  shutter: string | null;
  onShutterSeen: () => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const tall = usePortrait() && rotate !== 0;
  /** undefined = sedang dicek, null = belum/putus, info = tersambung. */
  const [conn, setConn] = useState<CameraInfo | null | undefined>(undefined);
  const [usbBusy, setUsbBusy] = useState(false);
  // Sambungkan ulang ditekan: tombol tetap di tempat & berputar 3 dtk (dulu hilang lalu muncul = halaman loncat).
  const [trying, setTrying] = useState(false);
  useEffect(() => {
    if (!trying) return;
    const t = setTimeout(() => setTrying(false), 3000);
    return () => clearTimeout(t);
  }, [trying]);
  useEffect(
    () =>
      source === "dslr"
        ? camera.watch?.((i, busy) => {
            setConn(i);
            setUsbBusy(Boolean(busy));
          })
        : undefined,
    [camera, source],
  );
  const brand = (source === "dslr" && conn?.brand) || info.brand;
  /** Foto tes yang sedang menutupi live view (null = live view). */
  const [testUrl, setTestUrl] = useState<string | null>(null);
  const [fromShutter, setFromShutter] = useState(false);
  const [busy, setBusy] = useState(false);
  const [shots, setShots] = useState<TestShot[]>([]);
  const [viewer, setViewer] = useState<number | "compare" | null>(null);
  const [full, setFull] = useState(false);
  const [propsRun, setPropsRun] = useState(0);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const urls = useRef<string[]>([]);
  useEffect(
    () => () => {
      for (const u of urls.current) URL.revokeObjectURL(u);
    },
    [],
  );
  /** Simpan ke riwayat (maks 6, terbaru di depan) bersama setelan yang dipakai kamera untuk foto itu. */
  const keep = useCallback((url: string, s: ShotSet) => {
    urls.current.push(url);
    setTestUrl(url);
    setShots((old) => {
      const next = [{ n: (old[0]?.n ?? 0) + 1, url, s }, ...old];
      for (const t of next.slice(SHOTS_MAX)) URL.revokeObjectURL(t.url);
      return next.slice(0, SHOTS_MAX);
    });
  }, []);
  useEffect(() => {
    if (!shutter) return;
    setFromShutter(true);
    onShutterSeen();
    // Tombol rana kamera memakai setelan live view (setelan "saat jepret" hanya untuk jepret dari tablet).
    void shotSettings(camera, false).then((s) => keep(shutter, s));
  }, [shutter, onShutterSeen, camera, keep]);
  const take = async () => {
    if (busy) return;
    setFromShutter(false);
    if (testUrl) return setTestUrl(null);
    setBusy(true);
    try {
      const s = await shotSettings(camera, true); // dibaca sebelum jepret: itulah yang dipakai kamera
      keep(URL.createObjectURL(await camera.capture()), s);
    } catch (e) {
      console.error("tes jepret gagal", e);
    } finally {
      setBusy(false);
    }
  };
  const apply = async (t: TestShot) => {
    try {
      await applyShot(camera, t.s);
      setPropsRun((n) => n + 1);
      setViewer(null);
      setNote({ text: b.cam.applied(t.n, shotLine(t.s)) });
    } catch (e) {
      console.error("setelan tes ditolak", e);
      setPropsRun((n) => n + 1);
      setNote({ text: b.cam.applyFailed, bad: true });
    }
  };
  useEffect(() => {
    const c = ref.current;
    const g = c?.getContext("2d");
    if (!c || !g) return;
    const rot = tall ? rotate : 0;
    void camera.startLiveView(({ source, width, height }) => {
      // Sama dengan live view tamu: kamera tegak → gambar diputar dulu.
      const [fw, fh] = rot ? [height, width] : [width, height];
      const s = Math.max(c.width / fw, c.height / fh);
      g.save();
      g.translate(c.width / 2, c.height / 2);
      g.rotate((rot * Math.PI) / 180);
      g.drawImage(source, (-width * s) / 2, (-height * s) / 2, width * s, height * s);
      g.restore();
    });
    return () => void camera.stopLiveView();
  }, [camera, tall, rotate]);
  const testBtn = (
    <Act dark onClick={() => void take()}>
      <CameraIcon size={20} />
      {busy ? b.cam.shooting : testUrl ? b.cam.backLive : b.cam.test}
    </Act>
  );
  return (
    <Page title={b.nav.cam} sub={(source === "dslr" && conn?.model) || info.model}>
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] gap-4 portrait:grid-cols-[360px_minmax(0,1fr)]">
        <div className="flex max-h-full min-h-0 flex-col gap-3.5 self-start overflow-y-auto rounded-[30px] bg-surface p-5 shadow-soft">
          {/* Layar penuh = kartu live view yang sama dibentangkan (kanvas tetap digambar, tanpa live view kedua). */}
          <div
            data-testid="cam-live"
            className={
              full
                ? "fixed inset-0 z-40 flex flex-col items-center justify-center gap-4 bg-graphite p-6"
                : "relative overflow-hidden rounded-[24px] bg-graphite"
            }
          >
            <div className={full ? "relative overflow-hidden rounded-[20px]" : "contents"}>
              <canvas
                key={tall ? "t" : "w"}
                ref={ref}
                width={tall ? 600 : 900}
                height={tall ? 900 : 600}
                className={`block ${full ? "h-[calc(100dvh-136px)] w-auto max-w-full" : "w-full"} ${tall ? "aspect-[2/3]" : "aspect-[3/2]"} ${camera.mirror ? "-scale-x-100" : ""}`}
              />
              {testUrl && (
                <img
                  src={testUrl}
                  alt=""
                  className={`absolute inset-0 size-full ${full ? "bg-graphite object-contain" : "object-cover"}`}
                />
              )}
              <span className="absolute top-3.5 left-3.5 flex h-[38px] items-center gap-2 rounded-full bg-surface/90 px-3.5 text-[15px] font-semibold">
                <i
                  className={`size-2.5 rounded-full ${testUrl ? "bg-sage-deep" : "bg-blush-deep"}`}
                />
                {testUrl ? b.cam.testShot : b.cam.live}
              </span>
              {!full && (
                <button
                  type="button"
                  aria-label={b.cam.full}
                  onClick={() => setFull(true)}
                  className="absolute top-3.5 right-3.5 grid size-11 place-items-center rounded-full bg-surface/90 active:scale-[0.95]"
                >
                  <Maximize size={20} />
                </button>
              )}
            </div>
            {full && (
              <div className="flex items-center gap-3">
                {testBtn}
                <Act onClick={() => setFull(false)}>
                  <Minimize size={19} />
                  {b.cam.fullExit}
                </Act>
              </div>
            )}
          </div>
          <div className="flex items-center gap-4">
            {testBtn}
            <span
              className={`text-[15px] font-medium ${fromShutter && testUrl ? "text-graphite" : "text-graphite-2"}`}
            >
              {fromShutter && testUrl ? b.cam.shutterNote : b.cam.testNote}
            </span>
          </div>
          {note && (
            <p
              role="status"
              className={`rounded-[18px] px-4 py-3 text-[15px] font-semibold ${note.bad ? "bg-blush-soft text-blush-deep" : "bg-sage text-sage-deep"}`}
            >
              {note.text}
            </p>
          )}
          {shots.length > 0 && (
            <div data-testid="cam-shots" className="grid gap-2">
              <div className="flex items-center justify-between gap-3">
                <b className="text-[17px] font-semibold">{b.cam.shots}</b>
                {shots.length >= 2 && (
                  <Act onClick={() => setViewer("compare")}>{b.cam.compare}</Act>
                )}
              </div>
              <div className="flex gap-2.5">
                {shots.map((t, i) => (
                  <button
                    key={t.n}
                    type="button"
                    onClick={() => setViewer(i)}
                    className="grid w-[104px] flex-none gap-1 text-left active:scale-[0.97]"
                  >
                    <img
                      src={t.url}
                      alt=""
                      className="aspect-[3/2] w-full rounded-[12px] object-cover"
                    />
                    <span className="text-[13px] font-semibold">{b.cam.shotNo(t.n)}</span>
                  </button>
                ))}
              </div>
              <p className="text-[15px] font-medium text-graphite-2">{b.cam.shotsHint}</p>
            </div>
          )}
        </div>
        <div className="flex min-h-0 flex-col gap-2 overflow-y-auto pb-2">
          <Group title={b.groups.status}>
            {source === "dslr" && (
              // Status asli dari kamera, bukan teks tetap (Rama 16 Des: kamera dimatikan tapi tertulis tersambung).
              <Item
                icon={conn ? <Check size={22} /> : <Unplug size={22} />}
                warn={conn === null}
                title={conn ? b.cam.connOk : conn === null ? b.cam.connOff : b.cam.connCheck}
                sub={
                  conn
                    ? conn.model
                    : conn === null
                      ? usbBusy
                        ? b.cam.connBusy
                        : b.cam.connOffSub
                      : ""
                }
              />
            )}
            {source === "dslr" && conn === null && camera.reconnect && (
              <div className="px-3.5 py-3">
                <Act
                  disabled={trying}
                  onClick={() => {
                    setTrying(true);
                    camera.reconnect?.();
                  }}
                >
                  <RefreshCw size={19} className={trying ? "animate-spin" : ""} />
                  {trying ? b.cam.reconnecting : b.cam.reconnect}
                </Act>
              </div>
            )}
            <Item
              icon={<Clock size={22} />}
              title={b.cam.last}
              sub={last ? b.cam.lastSub(clock(last), photos) : b.cam.none}
            />
            {rotate !== 0 && (
              <Item
                icon={<RotateCw size={22} />}
                title={b.cam.rotate}
                sub={b.cam.rotateSub}
                action={
                  <Act onClick={() => onRotate(rotate === 90 ? 270 : 90)}>{b.cam.rotateBtn}</Act>
                }
              />
            )}
          </Group>
          {source === "dslr" && conn && (
            <CamSettings key={`${conn.model}-${propsRun}`} camera={camera} />
          )}
          {source === "dslr" && brand !== "tablet" && (
            // Panduan merek juga di sini: kamera yang sudah benar mode USB-nya tersambung seketika, jadi crew tidak
            // sempat membaca langkah setel ukuran/kualitas foto di layar sambung kamera (Rama 16 Des).
            <Group title={copy.camera.brands[brand].title}>
              <div data-testid="cam-guide" className="grid gap-2 px-3.5 py-3">
                {copy.camera.brands[brand].paths.map((path) => (
                  <div key={path.join(">")} className="flex flex-wrap items-center gap-1">
                    {path.map((p, i) => (
                      <span key={p} className="inline-flex items-center gap-1">
                        {i > 0 && <ChevronRight size={16} className="text-graphite-2" />}
                        <span
                          className={`inline-flex h-9 items-center rounded-full px-3 text-[15px] font-semibold ${i === path.length - 1 ? "bg-sage shadow-[inset_0_0_0_2px_var(--sage-deep)]" : "bg-canvas"}`}
                        >
                          {p}
                        </span>
                      </span>
                    ))}
                  </div>
                ))}
                <p className="pt-1 text-[15px] leading-snug font-medium text-graphite-2">
                  {copy.camera.brands[brand].why}
                </p>
              </div>
            </Group>
          )}
          <Group title={b.cam.sourceTitle}>
            <Item
              icon={<Tablet size={22} />}
              title={b.cam.tablet}
              sub={source === "dslr" ? b.cam.tabletOff : b.cam.tabletOn}
              action={
                source === "dslr" ? (
                  <Act onClick={() => onSource("back")}>{b.cam.use}</Act>
                ) : undefined
              }
            />
            {source !== "dslr" && (
              <div className="grid gap-2.5 px-3.5 pt-1 pb-3.5">
                <span className="grid h-12 grid-cols-2 gap-0.5 rounded-full bg-canvas p-1">
                  {(["back", "front"] as const).map((k) => (
                    <button
                      key={k}
                      type="button"
                      aria-pressed={source === k}
                      onClick={() => onSource(k)}
                      className={`rounded-full text-base font-semibold transition-colors duration-150 ${source === k ? "bg-graphite text-[#f6f7f3]" : "text-graphite-2"}`}
                    >
                      {b.cam[k]}
                    </button>
                  ))}
                </span>
                <Act onClick={() => onSource("dslr")}>
                  <CameraIcon size={19} />
                  {b.cam.toDslr}
                </Act>
              </div>
            )}
          </Group>
          <p className="px-2 pt-2 text-[15px] leading-relaxed font-medium text-graphite-2">
            {source === "dslr" && `${b.cam.mfTip} `}
            {b.cam.tip}
          </p>
        </div>
      </div>
      {viewer !== null && (
        <div
          data-testid="shot-viewer"
          className="fixed inset-0 z-50 flex flex-col gap-5 bg-graphite p-6 text-[#f6f7f3]"
        >
          <div className="flex min-h-0 flex-1 gap-4">
            {(viewer === "compare"
              ? shots.slice(0, 3).reverse()
              : shots.slice(viewer, viewer + 1)
            ).map((t) => (
              <figure key={t.n} className="flex min-w-0 flex-1 flex-col gap-3">
                <img src={t.url} alt="" className="min-h-0 flex-1 rounded-[20px] object-contain" />
                <figcaption className="flex flex-wrap items-end justify-between gap-3">
                  <span className="grid gap-0.5">
                    <b className="text-[19px] font-semibold">{b.cam.shotNo(t.n)}</b>
                    <span className="text-[17px] font-medium tabular-nums text-[#f6f7f3]/75">
                      {shotLine(t.s)}
                    </span>
                  </span>
                  {(t.s.iso || t.s.shutter) && camera.setProp && (
                    <button
                      type="button"
                      onClick={() => void apply(t)}
                      className="inline-flex h-12 items-center rounded-full bg-sage px-5 text-base font-semibold text-graphite active:scale-[0.97]"
                    >
                      {b.cam.useSettings}
                    </button>
                  )}
                </figcaption>
              </figure>
            ))}
          </div>
          <div className="flex justify-center gap-3">
            {viewer !== "compare" && (
              <>
                <Act onClick={() => setViewer(Math.min(shots.length - 1, viewer + 1))}>
                  <ChevronLeft size={19} />
                  {b.cam.older}
                </Act>
                <Act onClick={() => setViewer(Math.max(0, viewer - 1))}>
                  {b.cam.newer}
                  <ChevronRight size={19} />
                </Act>
                {shots.length >= 2 && (
                  <Act onClick={() => setViewer("compare")}>{b.cam.compare}</Act>
                )}
              </>
            )}
            <Act onClick={() => setViewer(null)}>{b.cam.closeView}</Act>
          </div>
        </div>
      )}
    </Page>
  );
}

function TabPage({
  device,
  token,
  eventId,
  onEvents,
}: {
  device: string;
  token: string;
  eventId: string;
  onEvents: () => void;
}) {
  const battery = useBattery();
  const space = useSpace();
  const st = b.storage;
  const [openFail, setOpenFail] = useState(false);
  const [old, setOld] = useState<SessionManifest[]>([]);
  const [ask, setAsk] = useState(false);
  useEffect(() => {
    void oldSafeSessions(eventId).then(setOld);
  }, [eventId]);
  return (
    <Page title={b.nav.tab} sub={device}>
      <div className="grid grid-cols-2 content-start gap-4 portrait:grid-cols-1">
        <Group title={b.groups.app}>
          <AppRow token={token} />
          {battery !== null && (
            <Item icon={<BatteryMedium size={22} />} title={b.battery} sub={`${battery}%`} />
          )}
        </Group>
        <Group title={st.group}>
          {space && (
            <Item
              icon={<HardDrive size={22} />}
              title={st.title}
              sub={
                space.free < LOW_SPACE
                  ? st.low(gb(space.free))
                  : st.free(gb(space.free), gb(space.total))
              }
              warn={space.free < LOW_SPACE}
            />
          )}
          <Item
            icon={<FolderOpen size={22} />}
            title={st.folder}
            sub={openFail ? st.openFail : st.folderSub}
            action={
              <Act onClick={() => void openFolder().then((ok) => setOpenFail(!ok))}>{st.open}</Act>
            }
          />
          {old.length > 0 && (
            <Item
              icon={<Trash2 size={22} />}
              title={st.old}
              sub={st.oldSub(old.length)}
              action={<Act onClick={() => setAsk(true)}>{st.clean}</Act>}
            />
          )}
        </Group>
        <Group title={b.groups.event}>
          <Item
            icon={<ArrowLeftRight size={22} />}
            title={t.switchEvent}
            sub={b.switchSub}
            action={<Act onClick={onEvents}>{t.switchEvent}</Act>}
          />
        </Group>
      </div>
      {ask && (
        <div className="fixed inset-0 z-30 grid place-items-center bg-graphite/50">
          <div className="grid w-[620px] max-w-[calc(100%-48px)] gap-3.5 rounded-[36px] bg-surface p-8 shadow-float">
            <b className="text-[30px] font-semibold tracking-[-0.03em]">
              {st.confirmTitle(old.length)}
            </b>
            <p className="text-lg leading-relaxed font-medium text-graphite-2">{st.confirmBody}</p>
            <div className="mt-1.5 flex items-center gap-3">
              <Btn
                onClick={() => setAsk(false)}
                className="shadow-[inset_0_0_0_2px_var(--hairline)]! bg-transparent!"
              >
                {st.no}
              </Btn>
              <span className="flex-1" />
              <Btn
                primary
                knob={<Trash2 size={21} />}
                onClick={() => {
                  setAsk(false);
                  void removeSessions(old).then(() => setOld([]));
                }}
              >
                {st.yes}
              </Btn>
            </div>
          </div>
        </div>
      )}
    </Page>
  );
}

/** Rekap serah terima (mockup M16c): yang harus beres sebelum crew pulang, otomatis dari sistem atau ditandai crew. */
function Rekap({
  event,
  run,
  shots,
  notUp,
  failed,
  queued,
  photos,
  sheets,
  onRun,
  onRetry,
  onDesk,
  onClose,
}: {
  event: MingleEvent;
  run: Run;
  shots: Shot[];
  notUp: number;
  failed: number;
  queued: number;
  photos: number;
  sheets: number;
  onRun: (r: Run) => void;
  onRetry: () => void;
  onDesk: () => void;
  onClose: () => void;
}) {
  const ms = runMs(run);
  const hours = event.schedule.hours;
  const overMin = hours && ms ? Math.round(ms / 60_000 - hours * 60) : null;
  const tickNow = (k: string) =>
    onRun({ ...run, ticks: { ...run.ticks, [k]: new Date().toISOString() } });
  const ticked = (k: string) => run.ticks[k];
  const items = [
    { k: "upload", done: notUp === 0 },
    { k: "print", done: failed === 0 && queued === 0 },
    { k: "galeri", done: !!ticked("galeri") },
    { k: "paket", done: overMin === null || overMin <= 0 || !!ticked("paket") },
    // Tanpa paket di Ops durasinya tidak bisa dicek: tidak dihitung sebagai beres (audit 15 Des).
  ].filter((x) => x.k !== "paket" || overMin !== null);
  const doneN = items.filter((x) => x.done).length;
  const share = typeof navigator.share === "function" && event.publicUrl;
  const doneTag = (
    <span className="inline-flex h-11 flex-none items-center gap-2 rounded-full bg-sage pr-4 pl-3 text-base font-semibold text-sage-deep">
      <Check size={18} strokeWidth={2.6} />
      {b.rk.done}
    </span>
  );
  const span = run.startedAt
    ? `${clock(run.startedAt)}–${run.endedAt ? clock(run.endedAt) : "…"} · ${dur(ms)}`
    : b.rk.noRun;
  return (
    <>
      <Page
        title={b.rekap}
        sub={`${event.name}${run.endedAt ? ` · ${b.rk.ended(clock(run.endedAt))}` : ""}`}
      >
        <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_300px] gap-4 portrait:grid-cols-1">
          <div className="flex flex-col rounded-[30px] bg-surface px-[30px] py-6 shadow-soft">
            <div className="flex items-center gap-4 border-b border-hairline pb-4">
              <b className="text-[26px] font-semibold tracking-[-0.025em]">{b.rk.title}</b>
              <span className="grid flex-1 grid-cols-4 gap-1.5">
                {items.map((x) => (
                  <i
                    key={x.k}
                    className={`h-2 rounded-full ${x.done ? "bg-sage-deep" : "bg-hairline"}`}
                  />
                ))}
              </span>
              <small className="text-[17px] font-semibold whitespace-nowrap text-graphite-2">
                {b.rk.progress(doneN, items.length)}
              </small>
            </div>
            <div className="grid flex-1 [&>*+*]:border-t [&>*+*]:border-hairline">
              <Item
                icon={notUp ? <CloudUpload size={22} /> : <Check size={22} />}
                warn={notUp > 0}
                title={b.rk.upload}
                sub={notUp ? b.rk.uploadWait(notUp) : b.rk.uploadOk}
                action={notUp ? <Act onClick={onRetry}>{b.retry}</Act> : doneTag}
              />
              <Item
                icon={failed || queued ? <Printer size={22} /> : <Check size={22} />}
                warn={failed > 0}
                title={b.rk.print}
                sub={
                  failed
                    ? b.rk.printFailed(failed)
                    : queued
                      ? b.rk.printQueued(queued)
                      : b.rk.printOk(sheets)
                }
                action={failed || queued ? <Act onClick={onDesk}>{b.rk.openDesk}</Act> : doneTag}
              />
              <Item
                icon={ticked("galeri") ? <Check size={22} /> : <QrIcon size={22} />}
                title={b.rk.galeri}
                sub={
                  ticked("galeri") ? b.rk.tickedAt(clock(ticked("galeri") ?? "")) : b.rk.galeriSub
                }
                action={
                  ticked("galeri") ? (
                    doneTag
                  ) : (
                    <Act dark onClick={() => tickNow("galeri")}>
                      {b.rk.tick}
                    </Act>
                  )
                }
              />
              <Item
                icon={
                  overMin === null || (overMin > 0 && !ticked("paket")) ? (
                    <Timer size={22} />
                  ) : (
                    <Check size={22} />
                  )
                }
                title={
                  overMin === null
                    ? b.rk.noPkg
                    : overMin > 0
                      ? b.rk.over(dur(overMin * 60_000))
                      : b.rk.inPkg
                }
                sub={
                  hours
                    ? b.rk.pkgSub(hours, event.schedule.start, event.schedule.end)
                    : b.rk.noPkgSub
                }
                action={
                  overMin && overMin > 0 && !ticked("paket") ? (
                    <Act dark onClick={() => tickNow("paket")}>
                      {b.rk.tick}
                    </Act>
                  ) : overMin === null ? (
                    <span className="inline-flex h-11 flex-none items-center rounded-full bg-canvas px-4 text-base font-semibold text-graphite-2">
                      {b.rk.skip}
                    </span>
                  ) : (
                    doneTag
                  )
                }
              />
            </div>
            <div className="flex gap-3 border-t border-hairline pt-3.5 text-[15px] font-medium whitespace-nowrap text-graphite-2">
              <span>
                <b className="font-semibold text-graphite">{shots.length}</b> {b.rk.sessions}
              </span>
              <span>
                <b className="font-semibold text-graphite">{photos}</b> {b.rk.photos}
              </span>
              <span>
                <b className="font-semibold text-graphite">{sheets}</b> {b.rk.sheets}
              </span>
              <span>{span}</span>
            </div>
          </div>
          <div className="flex flex-col items-center justify-center gap-3.5 rounded-[30px] bg-surface p-6 text-center shadow-soft">
            <b className="text-[22px] font-semibold tracking-[-0.02em]">{b.rk.client}</b>
            {event.publicUrl ? (
              <>
                <div className="rounded-[22px] p-3.5 shadow-[inset_0_0_0_2px_var(--hairline)]">
                  <QrCode url={event.publicUrl} size={200} />
                </div>
                <p className="text-base leading-snug font-medium text-graphite-2">
                  {b.rk.clientSub}
                </p>
                {share && (
                  <Act
                    dark
                    onClick={() =>
                      void navigator.share({ url: event.publicUrl ?? "" }).catch(() => {})
                    }
                  >
                    {b.rk.share}
                  </Act>
                )}
              </>
            ) : (
              <p className="text-base leading-snug font-medium text-graphite-2">{b.rk.clientOff}</p>
            )}
          </div>
        </div>
      </Page>
      <div className="absolute inset-x-0 -bottom-[88px] flex h-[72px] items-center gap-3">
        {doneN < items.length && (
          <span className="flex items-center gap-2.5 text-[17px] font-semibold text-blush-deep">
            <Info size={20} />
            {b.rk.left(items.length - doneN)}
          </span>
        )}
        <span className="flex-1" />
        <Btn primary knob={<Check size={22} />} onClick={onClose}>
          {b.rk.close}
        </Btn>
      </div>
    </>
  );
}

type AppState =
  | { kind: "idle" | "checking" | "installing" }
  | { kind: "downloading"; pct: number }
  | UpdateCheck;

/** Versi aplikasi + update dari mode crew: hanya saat crew menekan, tidak pernah otomatis (DECISIONS #348). */
function AppRow({ token }: { token: string }) {
  const a = t.app;
  const [version, setVersion] = useState("");
  const [st, setSt] = useState<AppState>({ kind: "idle" });
  useEffect(() => {
    void installedVersion().then(setVersion, () => setVersion("?"));
  }, []);
  const check = async () => {
    setSt({ kind: "checking" });
    setSt(await checkUpdate(token));
  };
  const update = async () => {
    if (st.kind !== "available") return;
    if (!st.canInstall) {
      await allowInstall();
      // Kembali dari setelan Android: tombol berikutnya memeriksa ulang izin (uji emulator 1 Des).
      setSt({ kind: "idle" });
      return;
    }
    try {
      await installUpdate(st.release, (pct) => setSt({ kind: "downloading", pct }));
      setSt({ kind: "installing" });
    } catch {
      setSt({ kind: "error", code: "download" });
    }
  };
  const sub =
    st.kind === "checking"
      ? a.checking
      : st.kind === "latest"
        ? a.latest
        : st.kind === "available"
          ? st.canInstall
            ? a.available(st.version)
            : a.allowSub
          : st.kind === "downloading"
            ? a.downloading(st.pct)
            : st.kind === "installing"
              ? a.installing
              : st.kind === "error"
                ? a.error
                : a.idle;
  const busy = st.kind === "checking" || st.kind === "downloading";
  return (
    <Row
      icon={<Download size={22} />}
      warn={st.kind === "error"}
      title={a.title(version)}
      sub={sub}
      action={
        <button
          type="button"
          disabled={busy}
          onClick={() => void (st.kind === "available" ? update() : check())}
          className={`h-12 rounded-full px-4 text-[15px] font-semibold active:scale-[0.97] disabled:opacity-40 ${st.kind === "available" ? "bg-graphite text-[#f6f7f3]" : "bg-canvas"}`}
        >
          {st.kind === "available" ? (st.canInstall ? a.update : a.allow) : a.check}
        </button>
      }
    />
  );
}

function Row({
  icon,
  title,
  sub,
  warn,
  action,
}: {
  icon: ReactNode;
  title: string;
  sub: string;
  warn?: boolean;
  action?: ReactNode;
}) {
  return (
    <div className="grid min-h-[84px] grid-cols-[48px_minmax(0,1fr)_auto] items-center gap-3 rounded-[28px] bg-surface pr-3 pl-3.5 shadow-soft">
      <span
        className={`grid size-12 place-items-center rounded-full ${warn ? "bg-blush-soft text-blush-deep" : "bg-sage text-sage-deep"}`}
      >
        {icon}
      </span>
      <span className="min-w-0">
        <b className="block truncate text-[17px] font-semibold tracking-[-0.015em]">{title}</b>
        <small
          className={`mt-0.5 block truncate text-sm font-medium ${warn ? "text-blush-deep" : "text-graphite-2"}`}
        >
          {sub}
        </small>
      </span>
      {action ?? <span />}
    </div>
  );
}

function Pin({
  device,
  deviceToken,
  problem,
  onBack,
  onOk,
}: {
  device: string;
  deviceToken: string;
  problem: ReactNode;
  onBack: () => void;
  onOk: () => void;
}) {
  const [mode, setMode] = useState<"enter" | "create" | "reset" | null>(null);
  const [text, setText] = useState("");
  const [err, setErr] = useState(false);
  useEffect(() => {
    void hasPin().then((has) => setMode(has ? "enter" : "create"));
  }, []);

  const making = mode === "create" || mode === "reset";
  const max = making ? 4 : 6; // 6 = kode darurat admin
  const ready = text.length === 4 || (!making && text.length === 6);
  const press = (d: string) => {
    setErr(false);
    setText((x) => (x.length < max ? x + d : x));
  };
  const submit = async () => {
    if (!ready) return;
    if (making) {
      await setPin(text);
      return onOk();
    }
    const r = await verifyPin(text, deviceToken);
    if (r === "ok") return onOk();
    setText("");
    if (r === "reset") setMode("reset");
    else setErr(true);
  };
  const slots = Math.max(4, text.length);
  return (
    <section
      className="absolute inset-0 bg-canvas text-graphite tabular-nums"
      data-screen="crew-pin"
    >
      <TopBar device={device} />
      <div className="absolute top-[150px] left-12 w-[560px] portrait:top-[110px] portrait:right-12 portrait:w-auto">
        <h1 className="text-[46px] leading-[1.04] font-semibold tracking-[-0.042em]">
          {making ? t.newPin : t.title}
        </h1>
        <p className="mt-3.5 text-lg leading-[1.45] font-medium text-graphite-2">
          {mode === "reset" ? t.resetLead : mode === "create" ? t.newPinLead : t.lead}
        </p>
        {err ? (
          <Alert title={t.wrong} sub={t.forgot} className="mt-8" />
        ) : (
          problem && <div className="mt-[34px] max-w-[520px]">{problem}</div>
        )}
        {!making && !err && (
          <p className="mt-[30px] flex gap-3 text-base leading-[1.45] font-medium text-graphite-2">
            <Info size={21} className="mt-px shrink-0 text-graphite" />
            {t.forgot}
          </p>
        )}
      </div>
      <Btn icon={<ArrowLeft size={21} />} onClick={onBack} className="absolute bottom-8 left-10">
        {t.back}
      </Btn>
      <Pad
        title={making ? t.newPin : t.pin}
        hint={
          <>
            <Lock size={16} />
            {t.pinDigits}
          </>
        }
      >
        <output
          className="mt-4 grid gap-2.5"
          style={{ gridTemplateColumns: `repeat(${slots}, minmax(0,1fr))` }}
          aria-label={`${text.length} angka`}
        >
          {Array.from({ length: slots }, (_, i) => (
            <span
              // biome-ignore lint/suspicious/noArrayIndexKey: posisi slot tetap
              key={i}
              className={`grid h-[86px] place-items-center rounded-[22px] ${i === text.length ? "bg-surface shadow-[inset_0_0_0_2.5px_var(--sage-deep),0_0_0_5px_var(--sage)]" : "bg-canvas"}`}
            >
              {i < text.length && <i className="size-[18px] rounded-full bg-graphite" />}
            </span>
          ))}
        </output>
        <div className="mt-5 grid grid-cols-3 gap-3">
          {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
            <button key={d} type="button" className={KEY} onPointerDown={() => press(d)}>
              {d}
            </button>
          ))}
          <button
            type="button"
            onPointerDown={() => setText((x) => x.slice(0, -1))}
            className={KEY_RING}
          >
            <Delete size={22} />
            {t.del}
          </button>
          <button type="button" className={KEY} onPointerDown={() => press("0")}>
            0
          </button>
          <button
            type="button"
            disabled={!ready}
            onPointerDown={() => void submit()}
            className={keyOk(ready)}
          >
            {making ? t.save : t.enter}
          </button>
        </div>
      </Pad>
    </section>
  );
}
