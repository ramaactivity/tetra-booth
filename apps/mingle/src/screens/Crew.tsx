import { QrCode } from "@tetra/ui";
import {
  ArrowLeft,
  ArrowLeftRight,
  Camera as CameraIcon,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  CloudUpload,
  Delete,
  Info,
  Lock,
  Printer,
  QrCode as QrIcon,
  Tablet,
} from "lucide-react";
import { type ReactNode, useCallback, useEffect, useState } from "react";
import type { MingleEvent } from "../bundle";
import type { CameraInfo } from "../camera";
import { copy } from "../copy";
import { hasPin, setPin, verifyPin } from "../crew";
import { type DeskState, type PrintState, sessionPrint } from "../desk";
import {
  listSessions,
  requestPrint,
  requestReprint,
  type SessionManifest,
  stripUrl,
} from "../sessions";
import type { UploadState } from "../upload";
import { GUEST_BASE } from "./Result";

const t = copy.crew;

/** Mode crew = state machine kecil: PIN → riwayat → detail foto (mockup v4 M07a–c). */
type View = { name: "pin" } | { name: "home" } | { name: "shot"; id: string };
type Shot = { m: SessionManifest; url: string; print: PrintState };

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

const chip = (p: PrintState) =>
  p.kind === "failed" ? (
    <span className="inline-flex h-8 items-center gap-1.5 rounded-full bg-blush-soft pr-3 pl-2.5 text-[15px] font-semibold whitespace-nowrap text-blush-deep">
      <CircleAlert size={17} />
      {t.chip.failed}
    </span>
  ) : (
    <span className="inline-flex h-8 items-center gap-1.5 rounded-full bg-surface pr-3 pl-2.5 text-[15px] font-semibold whitespace-nowrap text-graphite-2">
      {p.kind === "done" && <Printer size={17} className="text-sage-deep" />}
      {t.chip[p.kind]}
    </span>
  );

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

  // Riwayat dibaca ulang tiap 5 dtk selama mode crew terbuka: hasil cetak datang dari meja cetak di belakang layar.
  const load = useCallback(async () => {
    const list = await listSessions(event.id);
    const next = await Promise.all(list.map(async (m) => ({ m, print: await sessionPrint(m) })));
    setShots(next.map((s) => ({ ...s, url: shotsUrl.get(s.m.id) ?? "" })));
    // Gambar dibaca sekali per sesi.
    for (const { m } of next) {
      if (shotsUrl.has(m.id)) continue;
      shotsUrl.set(m.id, "");
      void stripUrl(m.id).then((url) => {
        shotsUrl.set(m.id, url);
        setShots((cur) => cur.map((x) => (x.m.id === m.id ? { ...x, url } : x)));
      });
    }
  }, [event.id]);

  useEffect(() => {
    void load();
    const id = setInterval(() => void load(), 5000);
    return () => clearInterval(id);
  }, [load]);
  useEffect(
    () => () => {
      for (const url of shotsUrl.values()) URL.revokeObjectURL(url);
      shotsUrl.clear();
    },
    [],
  );

  // Belum pernah ditandai Cetak = cetakan pertama (job = id sesi); sesudahnya tiap tekan = job cetak lagi baru.
  const reprint = async (m: SessionManifest) => {
    await (m.print === "queued" ? requestReprint(m) : requestPrint(m.id));
    onReprint();
    await load();
  };

  const failed = shots.filter((s) => s.print.kind === "failed");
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

  if (view.name === "shot") {
    const i = shots.findIndex((x) => x.m.id === view.id);
    const s = shots[i];
    if (!s) return null;
    // Riwayat urut terbaru dulu: kiri = lebih baru, kanan = lebih lama (masukan Rama 30 Nov).
    const go = (d: number) => {
      const n = shots[i + d];
      return n ? () => setView({ name: "shot", id: n.m.id }) : undefined;
    };
    return (
      <Detail
        key={s.m.id}
        shot={s}
        pos={`${i + 1} / ${shots.length}`}
        deskName={deskName}
        onPrev={go(-1)}
        onNext={go(1)}
        onBack={() => setView({ name: "home" })}
        onReprint={() => void reprint(s.m)}
      />
    );
  }

  return (
    <section className="absolute inset-0 bg-canvas text-graphite tabular-nums" data-screen="crew">
      <TopBar device={device} />
      <aside className="absolute top-[104px] bottom-8 left-10 flex w-[352px] flex-col gap-3">
        <h1 className="px-1 text-[40px] leading-[1.04] font-semibold tracking-[-0.042em] text-balance">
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
        <span className="flex-1" />
        <Btn icon={<ArrowLeftRight size={21} />} onClick={onEvents} className="self-start">
          {t.switchEvent}
        </Btn>
      </aside>

      <div className="absolute top-[88px] right-8 bottom-[120px] left-[416px] flex flex-col overflow-hidden rounded-[40px] bg-surface px-[18px] pt-[18px] shadow-soft">
        {problem}
        <div className="flex items-baseline justify-between px-1.5 pt-3 pb-2.5">
          <b className="text-[21px] font-semibold tracking-[-0.02em]">{t.history}</b>
          <span className="text-[15px] font-medium text-graphite-2">{t.newest}</span>
        </div>
        {shots.length === 0 ? (
          <p className="px-1.5 pt-6 text-lg font-medium text-graphite-2">{t.empty}</p>
        ) : (
          <div className="-mx-1 grid min-h-0 grid-cols-3 content-start gap-3 overflow-y-auto px-1 pb-[18px]">
            {shots.map((s) => (
              <button
                type="button"
                key={s.m.id}
                onClick={() => setView({ name: "shot", id: s.m.id })}
                className={`rounded-[22px] p-[7px] pb-2 text-left active:scale-[0.98] ${s.print.kind === "failed" ? "bg-sage shadow-[inset_0_0_0_2.5px_var(--sage-deep)]" : "bg-canvas"}`}
              >
                <span
                  className="block aspect-[16/10] rounded-[14px] bg-hairline bg-cover bg-center"
                  style={s.url ? { backgroundImage: `url(${s.url})` } : undefined}
                />
                <span className="mt-1.5 flex items-center justify-between gap-2 px-1">
                  <b className="text-lg font-semibold tracking-[-0.01em]">{s.m.pickupCode}</b>
                  {chip(s.print)}
                </span>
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

/** Object URL gambar riwayat (dibuat sekali per sesi, dilepas saat mode crew ditutup). */
const shotsUrl = new Map<string, string>();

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
    <div className="grid min-h-[88px] grid-cols-[48px_minmax(0,1fr)_auto] items-center gap-3.5 rounded-[30px] bg-surface pr-3 pl-3.5 shadow-soft">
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

function Detail({
  shot,
  pos,
  deskName,
  onPrev,
  onNext,
  onBack,
  onReprint,
}: {
  shot: Shot;
  pos: string;
  deskName: string | null;
  /** Foto lebih baru / lebih lama; undefined di ujung riwayat. */
  onPrev: (() => void) | undefined;
  onNext: (() => void) | undefined;
  onBack: () => void;
  onReprint: () => void;
}) {
  const [qr, setQr] = useState(false);
  const { m, print } = shot;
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
      <Btn icon={<ArrowLeft size={21} />} onClick={onBack} className="absolute top-[22px] left-10">
        {t.toHistory}
      </Btn>
      <div className="absolute top-[104px] bottom-[128px] left-8 grid w-[780px] place-items-center rounded-[44px] bg-sage px-[104px] py-8">
        {shot.url && (
          <img
            src={shot.url}
            alt=""
            className="max-h-full max-w-full rounded-md bg-print shadow-float"
          />
        )}
        {[
          { on: onPrev, icon: <ChevronLeft size={30} />, side: "left-5", label: t.prev },
          { on: onNext, icon: <ChevronRight size={30} />, side: "right-5", label: t.next },
        ].map((b) => (
          <button
            key={b.side}
            type="button"
            aria-label={b.label}
            disabled={!b.on}
            onClick={b.on}
            className={`absolute top-1/2 ${b.side} grid size-16 -translate-y-1/2 place-items-center rounded-full bg-surface text-graphite shadow-soft transition-transform duration-150 active:scale-[0.94] disabled:opacity-0`}
          >
            {b.icon}
          </button>
        ))}
        <span className="absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full bg-surface px-4 py-1.5 text-[15px] font-semibold text-graphite-2 tabular-nums">
          {pos}
        </span>
      </div>
      <div className="absolute top-[104px] right-8 left-[844px] grid gap-3.5">
        {qr ? (
          <div className="grid justify-items-center gap-4 rounded-[36px] bg-surface px-6 pt-6 pb-7 shadow-soft">
            <p className="text-2xl font-semibold tracking-[-0.025em]">{copy.result.scan}</p>
            <QrCode url={`${GUEST_BASE}${m.id}`} size={268} />
          </div>
        ) : (
          <div className="rounded-[36px] bg-surface px-[26px] pt-[22px] pb-6 shadow-soft">
            <small className="block text-[15px] font-medium text-graphite-2">{t.pickup}</small>
            <b className="mt-0.5 block text-[56px] leading-[1.05] font-semibold tracking-[-0.035em]">
              {m.pickupCode}
            </b>
            <div className="mt-4 grid gap-2.5">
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
      </div>
      <Btn
        primary
        knob={<Printer size={22} />}
        onClick={onReprint}
        className="absolute right-8 bottom-7 w-[404px]"
      >
        {m.print === "queued" ? t.reprint : copy.result.print}
      </Btn>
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
