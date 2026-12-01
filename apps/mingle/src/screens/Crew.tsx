import {
  ArrowLeft,
  ArrowLeftRight,
  Camera as CameraIcon,
  ChevronRight,
  CircleCheck,
  CloudUpload,
  Delete,
  Download,
  Info,
  Lock,
  Printer,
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
import { Alert, Btn, KEY, KEY_RING, keyOk, Pad, TopBar } from "../ui";
import {
  allowInstall,
  checkUpdate,
  installedVersion,
  installUpdate,
  type UpdateCheck,
} from "../update";
import type { UploadState } from "../upload";
import { Pic } from "./Gallery";

const t = copy.crew;

/** Mode crew = PIN → setelan tablet & acara (M07). Riwayat foto pindah ke galeri seragam tamu & crew (#355). */
type View = { name: "pin" } | { name: "home" };
type Shot = { m: SessionManifest; print: PrintState };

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
  onGallery,
  print,
  onPrint,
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
  onGallery: () => void;
  /** Tombol Cetak di layar hasil (paket dengan cetak, #353); crew boleh mengubah di tablet ini. */
  print: boolean;
  onPrint: (on: boolean) => void;
}) {
  const [view, setView] = useState<View>({ name: "pin" });
  const [shots, setShots] = useState<Shot[]>([]);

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
        <Row
          icon={<Printer size={22} />}
          title={t.printPkg.title}
          sub={print ? t.printPkg.on : t.printPkg.off}
          action={
            <button
              type="button"
              role="switch"
              aria-checked={print}
              aria-label={t.printPkg.title}
              onClick={() => onPrint(!print)}
              className={`relative h-9 w-[60px] rounded-full transition-colors duration-200 ${print ? "bg-sage-deep" : "bg-hairline"}`}
            >
              <span
                className={`absolute top-1 left-1 size-7 rounded-full bg-surface shadow-soft transition-transform duration-200 ease-[var(--ease-soft)] ${print ? "translate-x-6" : ""}`}
              />
            </button>
          }
        />
        <AppRow token={deviceToken} />
        <span className="flex-1" />
        <Btn icon={<ArrowLeftRight size={21} />} onClick={onEvents} className="self-start">
          {t.switchEvent}
        </Btn>
      </aside>

      <div className="absolute top-[80px] right-8 bottom-[116px] left-[376px] flex flex-col gap-3">
        {problem}
        <button
          type="button"
          onClick={onGallery}
          className="flex flex-1 flex-col items-start justify-end gap-2 rounded-[36px] bg-surface p-7 text-left shadow-soft transition-transform duration-150 ease-[var(--ease-soft)] active:scale-[0.99]"
        >
          {shots.length > 0 && (
            <span className="mb-4 grid w-full grid-cols-3 gap-3">
              {shots.slice(0, 3).map((s) => (
                <span key={s.m.id} className="aspect-[3/2] overflow-hidden rounded-[18px] bg-press">
                  <Pic
                    path={galleryPaths(s.m).thumb}
                    className="size-full object-cover object-[50%_30%]"
                  />
                </span>
              ))}
            </span>
          )}
          <b className="text-[32px] font-semibold tracking-[-0.03em]">{t.gallery.title}</b>
          <span className="max-w-[560px] text-lg font-medium text-graphite-2">
            {t.gallery.sub(shots.length)}
          </span>
          <span className="mt-4 flex h-14 items-center gap-2.5 rounded-full bg-graphite pr-6 pl-7 text-lg font-semibold text-[#f6f7f3]">
            {t.gallery.open}
            <ChevronRight size={21} />
          </span>
        </button>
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
