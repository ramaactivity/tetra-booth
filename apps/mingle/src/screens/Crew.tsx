import { files } from "@tetra/platform-capacitor";
import { QrCode } from "@tetra/ui";
import {
  ArrowLeft,
  ArrowLeftRight,
  Camera as CameraIcon,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  Clock,
  CloudUpload,
  Delete,
  Download,
  Info,
  Lock,
  Maximize2,
  Printer,
  QrCode as QrIcon,
  Tablet,
  X,
} from "lucide-react";
import { type ReactNode, useCallback, useEffect, useState } from "react";
import type { MingleEvent } from "../bundle";
import type { CameraInfo } from "../camera";
import { copy } from "../copy";
import { hasPin, setPin, verifyPin } from "../crew";
import { type DeskState, type PrintState, sessionPrint } from "../desk";
import {
  galleryPaths,
  listSessions,
  requestPrint,
  requestReprint,
  type SessionManifest,
} from "../sessions";
import {
  allowInstall,
  checkUpdate,
  installedVersion,
  installUpdate,
  type UpdateCheck,
} from "../update";
import type { UploadState } from "../upload";
import { GUEST_BASE } from "./Result";

const t = copy.crew;

/** Mode crew = state machine kecil: PIN → riwayat → detail foto (mockup v4 M07a–c). */
/** `full` = foto layar penuh untuk ditunjukkan ke tamu (tetap saat pindah foto). */
type View =
  | { name: "pin" }
  | { name: "home" }
  | { name: "shot"; id: string; full: boolean; kind: "photo" | "sheet" };
type Shot = { m: SessionManifest; print: PrintState };

/** Tombol v4 versi tablet (mockup M01–M07): pill, tanpa garis tinta tebal. */
function Btn({
  primary,
  icon,
  knob,
  className = "",
  children,
  ...rest
}: {
  primary?: boolean;
  icon?: ReactNode;
  knob?: ReactNode;
  className?: string;
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className={`inline-flex items-center gap-3 rounded-full font-semibold whitespace-nowrap transition-transform duration-150 ease-[var(--ease-soft)] active:scale-[0.97] disabled:opacity-40 ${
        primary
          ? "h-[72px] justify-between bg-graphite pr-2.5 pl-8 text-[22px] tracking-[-0.015em] text-[#f6f7f3]"
          : "h-16 bg-surface pr-6 pl-5 text-lg text-graphite shadow-soft"
      } ${className}`}
      {...rest}
    >
      {icon}
      {children}
      {knob && (
        <span className="grid size-[52px] place-items-center rounded-full bg-sage text-graphite">
          {knob}
        </span>
      )}
    </button>
  );
}

function TopBar({ device }: { device: string }) {
  return (
    <header className="absolute inset-x-10 top-[22px] flex h-12 items-center justify-between">
      <span className="flex items-center gap-3 text-xl font-semibold tracking-[-0.03em]">
        Mingle
        <span aria-hidden className="mt-[3px] flex gap-[5px]">
          <i className="h-1 w-[30px] rounded-full bg-sage-2" />
          <i className="h-1 w-[15px] rounded-full bg-cream" />
          <i className="h-1 w-[9px] rounded-full bg-blush" />
        </span>
      </span>
      <span className="flex items-center gap-2 text-[15px] font-semibold text-graphite-2">
        <Tablet size={18} />
        {device}
      </span>
    </header>
  );
}

function Alert({
  title,
  sub,
  action,
  className = "",
}: {
  title: string;
  sub: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`grid items-center gap-3.5 rounded-[30px] bg-blush-soft py-2.5 pr-2.5 pl-3 ${action ? "grid-cols-[52px_minmax(0,1fr)_auto]" : "grid-cols-[52px_minmax(0,1fr)]"} ${className}`}
    >
      <span className="grid size-[52px] place-items-center rounded-full bg-surface text-blush-deep">
        <CircleAlert size={24} />
      </span>
      <span className="min-w-0">
        <b className="block truncate text-lg font-semibold tracking-[-0.015em] text-[#5e321f]">
          {title}
        </b>
        <small className="mt-0.5 block text-[15px] font-medium text-blush-deep">{sub}</small>
      </span>
      {action}
    </div>
  );
}

type Kind = "photo" | "sheet";
type Filter = "all" | "unprinted" | "failed";

/** URL gambar galeri per path (server lokal Capacitor), di-cache: file sesi tidak berubah setelah ditulis. */
const srcCache = new Map<string, Promise<string>>();
const src = (path: string) => {
  const hit = srcCache.get(path);
  if (hit) return hit;
  const p = files.src(path);
  srcCache.set(path, p);
  return p;
};

/** `<img>` dari path file data aplikasi. */
function Pic({
  path,
  className = "",
  alt = "",
}: {
  path: string;
  className?: string;
  alt?: string;
}) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    let live = true;
    void src(path).then((u) => live && setUrl(u));
    return () => {
      live = false;
    };
  }, [path]);
  return url ? <img src={url} alt={alt} draggable={false} className={className} /> : null;
}

const time = (iso: string) =>
  new Date(iso).toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  });

/** Lencana status di pojok foto riwayat: hanya yang perlu dilihat crew (belum dicetak = tanpa lencana). */
function Badge({ p }: { p: PrintState }) {
  if (p.kind === "none") return null;
  if (p.kind === "failed")
    return (
      <span className="absolute top-2.5 right-2.5 inline-flex h-8 items-center gap-1.5 rounded-full bg-blush-soft pr-3 pl-2 text-sm font-semibold text-blush-deep shadow-over">
        <CircleAlert size={17} />
        {t.chip.failed}
      </span>
    );
  return (
    <span
      role="img"
      aria-label={t.chip[p.kind]}
      className={`absolute top-2.5 right-2.5 grid size-8 place-items-center rounded-full shadow-over ${p.kind === "done" ? "bg-sage text-sage-deep" : "bg-surface text-graphite-2"}`}
    >
      {p.kind === "done" ? <Printer size={17} /> : <Clock size={17} />}
    </span>
  );
}

export function Crew({
  device,
  deviceToken,
  event,
  info,
  upload,
  desk,
  onBack,
  onEvents,
  onDesk,
  onReprint,
}: {
  device: string;
  deviceToken: string;
  event: MingleEvent;
  info: CameraInfo;
  upload: UploadState;
  desk: DeskState;
  onBack: () => void;
  onEvents: () => void;
  onDesk: () => void;
  /** Cetak lagi diantrekan: App menyuruh meja cetak mengirim sekarang. */
  onReprint: () => void;
}) {
  const [view, setView] = useState<View>({ name: "pin" });
  const [shots, setShots] = useState<Shot[]>([]);
  const [filter, setFilter] = useState<Filter>("all");

  // Riwayat dibaca ulang tiap 5 dtk selama mode crew terbuka: hasil cetak datang dari meja cetak di belakang layar.
  const load = useCallback(async () => {
    const list = await listSessions(event.id);
    setShots(await Promise.all(list.map(async (m) => ({ m, print: await sessionPrint(m) }))));
  }, [event.id]);

  useEffect(() => {
    void load();
    const id = setInterval(() => void load(), 5000);
    return () => clearInterval(id);
  }, [load]);

  // Belum pernah ditandai Cetak = cetakan pertama (job = id sesi); sesudahnya tiap tekan = job cetak lagi baru.
  const reprint = async (m: SessionManifest) => {
    await (m.print === "queued" ? requestReprint(m) : requestPrint(m.id));
    onReprint();
    await load();
  };

  const failed = shots.filter((s) => s.print.kind === "failed");
  const unprinted = shots.filter((s) => s.print.kind === "none");
  const deskName = desk.target?.name ?? null;
  const first = failed[0];
  // Masalah yang menunggu crew tampil juga sebelum PIN (M07a).
  const problem = first && (
    <Alert
      title={t.failedTitle(first.m.pickupCode, failed.length - 1)}
      sub={t.failedSub(
        deskName ?? "meja cetak",
        first.print.kind === "failed" ? first.print.error : null,
      )}
      action={
        view.name === "home" ? (
          <Btn
            primary
            knob={<Printer size={19} />}
            onClick={() => void reprint(first.m)}
            className="h-[60px]! pl-6! text-lg!"
          >
            {t.reprint}
          </Btn>
        ) : undefined
      }
    />
  );

  if (view.name === "pin")
    return (
      <Pin
        device={device}
        deviceToken={deviceToken}
        problem={problem}
        onBack={onBack}
        onOk={() => setView({ name: "home" })}
      />
    );

  const list = filter === "failed" ? failed : filter === "unprinted" ? unprinted : shots;

  if (view.name === "shot") {
    const i = list.findIndex((x) => x.m.id === view.id);
    const s = list[i];
    if (!s) return null;
    // Riwayat urut terbaru dulu: kiri = lebih baru, kanan = lebih lama (masukan Rama 30 Nov).
    const go = (d: number) => {
      const n = list[i + d];
      return n ? () => setView({ ...view, id: n.m.id }) : undefined;
    };
    return (
      <Detail
        key={s.m.id}
        shot={s}
        pos={`${i + 1} / ${list.length}`}
        deskName={deskName}
        kind={view.kind}
        full={view.full}
        onKind={(kind) => setView({ ...view, kind })}
        onFull={(full) => setView({ ...view, full })}
        onPrev={go(-1)}
        onNext={go(1)}
        onBack={() => setView({ name: "home" })}
        onReprint={() => void reprint(s.m)}
      />
    );
  }

  const tabs: [Filter, string, number][] = [
    ["all", t.filter.all, shots.length],
    ["unprinted", t.filter.unprinted, unprinted.length],
    ["failed", t.filter.failed, failed.length],
  ];
  return (
    <section className="absolute inset-0 bg-canvas text-graphite tabular-nums" data-screen="crew">
      <TopBar device={device} />
      <aside className="absolute top-[104px] bottom-8 left-10 flex w-[312px] flex-col gap-3">
        <h1 className="px-1 text-[36px] leading-[1.04] font-semibold tracking-[-0.04em] text-balance">
          {event.name}
        </h1>
        <p className="-mt-0.5 px-1 pb-1.5 text-[15px] font-medium text-graphite-2">
          {event.date} · {t.count(shots.length)}
        </p>
        <Row icon={<CameraIcon size={22} />} title={info.model} sub={t.camera} />
        <Row
          icon={<Printer size={22} />}
          warn={!desk.target || !desk.check || desk.check === "badkey"}
          title={deskName ?? t.desk.none}
          sub={
            !desk.target
              ? t.desk.noneSub
              : desk.check === "badkey"
                ? t.desk.badkey
                : desk.check
                  ? t.desk.ok
                  : t.desk.off
          }
          action={
            <button
              type="button"
              onClick={onDesk}
              className="h-12 rounded-full bg-canvas px-4 text-[15px] font-semibold active:scale-[0.97]"
            >
              {t.desk.change}
            </button>
          }
        />
        <p
          className={`flex items-center gap-2.5 px-1.5 text-base font-medium ${upload.pending && upload.error ? "text-blush-deep" : "text-graphite-2"}`}
        >
          {upload.pending ? (
            <CloudUpload size={20} />
          ) : (
            <CircleCheck size={20} className="text-sage-deep" />
          )}
          {!upload.pending
            ? t.upload.done
            : upload.error
              ? t.upload.offline(upload.pending)
              : t.upload.pending(upload.pending)}
        </p>
        <AppRow token={deviceToken} />
        <span className="flex-1" />
        <Btn icon={<ArrowLeftRight size={21} />} onClick={onEvents} className="self-start">
          {t.switchEvent}
        </Btn>
      </aside>

      <div className="absolute top-[80px] right-8 bottom-[116px] left-[376px] flex flex-col">
        {problem && <div className="pb-3">{problem}</div>}
        <div role="tablist" className="flex items-center gap-2 pb-3">
          {tabs
            .filter(([k, , n]) => k !== "failed" || n > 0)
            .map(([k, label, n]) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={filter === k}
                onClick={() => setFilter(k)}
                className={`inline-flex h-12 items-center gap-2 rounded-full pr-4 pl-5 text-base font-semibold transition-colors duration-150 ${filter === k ? "bg-graphite text-[#f6f7f3]" : "bg-surface text-graphite shadow-soft"}`}
              >
                {label}
                <span
                  className={`min-w-7 rounded-full px-2 py-0.5 text-center text-sm ${filter === k ? "bg-[#f6f7f3]/15" : k === "failed" ? "bg-blush-soft text-blush-deep" : "bg-canvas text-graphite-2"}`}
                >
                  {n}
                </span>
              </button>
            ))}
          <span className="ml-auto text-[15px] font-medium text-graphite-2">{t.newest}</span>
        </div>
        {list.length === 0 ? (
          <p className="grid flex-1 place-items-center rounded-[36px] bg-surface text-lg font-medium text-graphite-2 shadow-soft">
            {shots.length ? t.emptyFilter : t.empty}
          </p>
        ) : (
          <div className="-m-1 grid min-h-0 grid-cols-3 content-start gap-3 overflow-y-auto p-1 pb-4">
            {list.map((s) => (
              <button
                type="button"
                key={s.m.id}
                onClick={() => setView({ name: "shot", id: s.m.id, full: false, kind: "photo" })}
                className={`relative block aspect-[3/2] overflow-hidden rounded-[22px] bg-hairline text-left shadow-soft transition-transform duration-150 active:scale-[0.98] ${s.print.kind === "failed" ? "ring-[3px] ring-blush-deep" : ""}`}
              >
                <Pic path={galleryPaths(s.m).thumb} className="size-full object-cover" />
                <span className="absolute bottom-2.5 left-2.5 rounded-full bg-surface px-3 py-1 text-[15px] font-semibold tracking-[-0.01em] shadow-over">
                  {s.m.pickupCode}
                </span>
                <Badge p={s.print} />
              </button>
            ))}
          </div>
        )}
      </div>

      <Btn
        primary
        knob={<CameraIcon size={22} />}
        onClick={onBack}
        className="absolute right-8 bottom-7 w-[404px]"
      >
        {t.back}
      </Btn>
    </section>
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

/** Pilihan Foto | Cetakan (segmen pill). */
function KindSwitch({
  kind,
  onKind,
  dark,
}: {
  kind: Kind;
  onKind: (k: Kind) => void;
  dark?: boolean;
}) {
  return (
    <div
      role="tablist"
      className={`inline-flex h-14 items-center gap-1 rounded-full p-1.5 shadow-over ${dark ? "bg-[#2c3135]" : "bg-surface"}`}
    >
      {(["photo", "sheet"] as const).map((k) => (
        <button
          key={k}
          type="button"
          role="tab"
          aria-selected={kind === k}
          onClick={() => onKind(k)}
          className={`h-11 rounded-full px-5 text-base font-semibold transition-colors duration-150 ${
            kind === k
              ? dark
                ? "bg-[#f6f7f3] text-graphite"
                : "bg-graphite text-[#f6f7f3]"
              : dark
                ? "text-[#c9ccc7]"
                : "text-graphite-2"
          }`}
        >
          {t.kind[k]}
        </button>
      ))}
    </div>
  );
}

function Detail({
  shot,
  pos,
  deskName,
  kind,
  full,
  onKind,
  onFull,
  onPrev,
  onNext,
  onBack,
  onReprint,
}: {
  shot: Shot;
  pos: string;
  deskName: string | null;
  kind: Kind;
  full: boolean;
  onKind: (k: Kind) => void;
  onFull: (full: boolean) => void;
  /** Foto lebih baru / lebih lama; undefined di ujung riwayat. */
  onPrev: (() => void) | undefined;
  onNext: (() => void) | undefined;
  onBack: () => void;
  onReprint: () => void;
}) {
  const [qr, setQr] = useState(false);
  const { m, print } = shot;
  const paths = galleryPaths(m);
  const path = kind === "photo" ? paths.photo : paths.sheet;
  // Geser jari kiri/kanan pindah foto (layar penuh & panggung detail).
  const [x0, setX0] = useState<number | null>(null);
  const swipe = {
    onPointerDown: (e: React.PointerEvent) => setX0(e.clientX),
    onPointerUp: (e: React.PointerEvent) => {
      if (x0 === null) return;
      const dx = e.clientX - x0;
      setX0(null);
      if (dx > 60) onPrev?.();
      else if (dx < -60) onNext?.();
      else if (!full) onFull(true);
    },
  };
  // Tombol di atas panggung tidak ikut dihitung sebagai ketuk/geser panggung.
  const stop = {
    onPointerDown: (e: React.PointerEvent) => e.stopPropagation(),
    onPointerUp: (e: React.PointerEvent) => e.stopPropagation(),
  };
  const arrows = (dark: boolean) =>
    [
      { on: onPrev, icon: <ChevronLeft size={30} />, side: "left-4", label: t.prev },
      { on: onNext, icon: <ChevronRight size={30} />, side: "right-4", label: t.next },
    ].map((b) => (
      <button
        key={b.side}
        type="button"
        aria-label={b.label}
        disabled={!b.on}
        onClick={b.on}
        {...stop}
        className={`absolute top-1/2 ${b.side} grid size-16 -translate-y-1/2 place-items-center rounded-full shadow-over transition-transform duration-150 active:scale-[0.94] disabled:opacity-0 ${dark ? "bg-[#2c3135] text-[#f6f7f3]" : "bg-surface text-graphite"}`}
      >
        {b.icon}
      </button>
    ));

  if (full)
    return (
      <section className="absolute inset-0 bg-[#141618] select-none" data-screen="crew-full">
        <div className="absolute inset-0 grid place-items-center px-24 py-20" {...swipe}>
          <Pic
            path={path}
            className={`max-h-[640px] max-w-[1088px] object-contain ${kind === "sheet" ? "rounded-md bg-print" : "rounded-lg"}`}
          />
        </div>
        {arrows(true)}
        <div className="absolute inset-x-6 top-5 flex items-center justify-between">
          <button
            type="button"
            onClick={() => onFull(false)}
            className="inline-flex h-14 items-center gap-2.5 rounded-full bg-[#2c3135] pr-6 pl-5 text-lg font-semibold text-[#f6f7f3] shadow-over active:scale-[0.97]"
          >
            <X size={21} />
            {t.close}
          </button>
          <span className="rounded-full bg-[#2c3135] px-5 py-2.5 text-lg font-semibold text-[#f6f7f3] tabular-nums shadow-over">
            {m.pickupCode} · {pos}
          </span>
          <KindSwitch kind={kind} onKind={onKind} dark />
        </div>
      </section>
    );

  const fact =
    print.kind === "failed"
      ? t.fact.failed(print.error)
      : print.kind === "waiting"
        ? t.fact.waiting(deskName)
        : print.kind === "sent"
          ? t.fact.sent(deskName ?? "meja cetak")
          : print.kind === "done"
            ? t.fact.done
            : t.fact.none;
  return (
    <section
      className="absolute inset-0 bg-canvas text-graphite tabular-nums"
      data-screen="crew-shot"
    >
      <Btn icon={<ArrowLeft size={21} />} onClick={onBack} className="absolute top-[22px] left-8">
        {t.toHistory}
      </Btn>
      <div className="absolute top-[22px] left-[396px]">
        <KindSwitch kind={kind} onKind={onKind} />
      </div>
      <div
        className="absolute top-[100px] bottom-8 left-8 grid w-[848px] place-items-center overflow-hidden rounded-[36px] bg-[#141618] select-none"
        {...swipe}
      >
        <Pic
          path={path}
          className={`max-h-[620px] max-w-[808px] object-contain ${kind === "sheet" ? "rounded-md bg-print" : "rounded-lg"}`}
        />
        {arrows(true)}
        <span className="absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full bg-[#2c3135] px-4 py-1.5 text-[15px] font-semibold text-[#f6f7f3] tabular-nums">
          {pos}
        </span>
        <button
          type="button"
          aria-label={t.zoom}
          onClick={() => onFull(true)}
          {...stop}
          className="absolute top-4 right-4 grid size-14 place-items-center rounded-full bg-[#2c3135] text-[#f6f7f3] shadow-over active:scale-[0.94]"
        >
          <Maximize2 size={22} />
        </button>
      </div>
      <div className="absolute top-[100px] right-8 bottom-8 left-[904px] flex flex-col gap-3">
        {qr ? (
          <div className="grid justify-items-center gap-3 rounded-[32px] bg-surface px-5 pt-5 pb-6 shadow-soft">
            <p className="text-xl font-semibold tracking-[-0.02em]">{copy.result.scan}</p>
            <QrCode url={`${GUEST_BASE}${m.id}`} size={248} />
            <p className="text-[15px] font-medium text-graphite-2">
              {t.pickup} {m.pickupCode}
            </p>
          </div>
        ) : (
          <div className="rounded-[32px] bg-surface px-6 pt-5 pb-6 shadow-soft">
            <small className="block text-[15px] font-medium text-graphite-2">{t.pickup}</small>
            <b className="mt-0.5 block text-[52px] leading-[1.05] font-semibold tracking-[-0.035em]">
              {m.pickupCode}
            </b>
            <p className="mt-1 text-[15px] font-medium text-graphite-2">
              {t.taken(time(m.createdAt))}
            </p>
            <div className="mt-4 grid gap-2.5 border-t border-hairline pt-4">
              <Fact
                bad={print.kind === "failed"}
                icon={print.kind === "failed" ? <CircleAlert size={20} /> : <Printer size={20} />}
              >
                {fact}
              </Fact>
              <Fact icon={m.uploaded ? <CircleCheck size={20} /> : <CloudUpload size={20} />}>
                {m.uploaded ? t.fact.uploaded : t.fact.notUploaded}
              </Fact>
              {m.reprints > 0 && (
                <Fact icon={<Info size={20} />}>{t.fact.reprints(m.reprints)}</Fact>
              )}
            </div>
          </div>
        )}
        <Btn
          icon={<QrIcon size={21} />}
          onClick={() => setQr((x) => !x)}
          className="justify-center"
        >
          {qr ? t.hideQr : t.showQr}
        </Btn>
        <span className="flex-1" />
        <Btn primary knob={<Printer size={22} />} onClick={onReprint} className="w-full">
          {m.print === "queued" ? t.reprint : copy.result.print}
        </Btn>
      </div>
    </section>
  );
}

function Fact({ icon, bad, children }: { icon: ReactNode; bad?: boolean; children: ReactNode }) {
  return (
    <p className="grid grid-cols-[22px_1fr] items-start gap-2.5 text-[17px] leading-[1.4] font-medium text-graphite-2">
      <span className={`mt-px ${bad ? "text-blush-deep" : "text-sage-deep"}`}>{icon}</span>
      <span>{children}</span>
    </p>
  );
}

/** M07a: PIN 4 angka (buat sekali), atau kode darurat 6 angka dari admin. */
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
  const key =
    "grid h-20 place-items-center rounded-full bg-canvas text-[30px] font-semibold transition-transform duration-100 active:scale-[0.96] active:bg-sage";

  return (
    <section
      className="absolute inset-0 bg-canvas text-graphite tabular-nums"
      data-screen="crew-pin"
    >
      <TopBar device={device} />
      <div className="absolute top-[150px] left-12 w-[560px]">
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
      <div className="absolute top-32 right-10 w-[548px] rounded-[40px] bg-surface p-[26px] shadow-soft">
        <div className="flex items-baseline justify-between px-1.5">
          <b className="text-[21px] font-semibold tracking-[-0.02em]">
            {making ? t.newPin : t.pin}
          </b>
          <span className="flex items-center gap-[7px] text-[15px] font-medium text-graphite-2">
            <Lock size={16} />
            {t.pinDigits}
          </span>
        </div>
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
            <button key={d} type="button" className={key} onPointerDown={() => press(d)}>
              {d}
            </button>
          ))}
          <button
            type="button"
            onPointerDown={() => setText((x) => x.slice(0, -1))}
            className="flex h-20 items-center justify-center gap-2.5 rounded-full text-[17px] font-semibold shadow-[inset_0_0_0_2px_var(--hairline)] active:scale-[0.96]"
          >
            <Delete size={22} />
            {t.del}
          </button>
          <button type="button" className={key} onPointerDown={() => press("0")}>
            0
          </button>
          <button
            type="button"
            disabled={!ready}
            onPointerDown={() => void submit()}
            className={`h-20 rounded-full text-[22px] font-semibold active:scale-[0.96] ${ready ? "bg-graphite text-[#f6f7f3]" : "text-[#8d9397] shadow-[inset_0_0_0_2px_var(--hairline)]"}`}
          >
            {making ? t.save : t.enter}
          </button>
        </div>
      </div>
    </section>
  );
}
