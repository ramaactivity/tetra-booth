import { Delete, Printer, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { copy } from "../copy";
import {
  checkDesk,
  type DeskTarget,
  deskUrl,
  type FoundDesk,
  findDesks,
  loadDesk,
  saveDesk,
} from "../desk";
import { BottomBar, Disc, TopBar } from "../ui";

const t = copy.desk;
const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"] as const;

/**
 * Pasang meja cetak (MG5, mode crew): pilih laptop printer yang ketemu lewat siaran WiFi (atau ketik alamatnya),
 * lalu ketik Kode printer 4 angka. Pola layar & keypad sama dengan M01 (jangkauan jempol kanan).
 */
export function Desk({ device, onDone }: { device: string; onDone: () => void }) {
  const [saved, setSaved] = useState<DeskTarget | null>(null);
  const [found, setFound] = useState<FoundDesk[] | null>(null);
  /** Langkah keypad: ketik alamat, atau kode untuk laptop printer terpilih. */
  const [pick, setPick] = useState<FoundDesk | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const sending = useRef(false);

  const search = useCallback(async () => {
    setFound(null);
    setFound(await findDesks());
  }, []);
  useEffect(() => {
    void loadDesk().then(setSaved);
    void search();
  }, [search]);

  const codeStep = pick !== null;
  const max = codeStep ? 4 : 21;
  const ready = codeStep ? text.length === 4 : /^\d{1,3}(\.\d{1,3}){3}$/.test(text);
  const choose = (d: FoundDesk) => {
    setPick(d);
    setText("");
    setErr(null);
  };
  const press = (d: string) => {
    if (busy) return;
    setErr(null);
    setText((x) => (x.length < max ? x + d : x));
  };
  const submit = async () => {
    if (!ready || sending.current) return;
    if (!codeStep) return choose({ id: "", name: text, url: deskUrl(text) });
    if (!pick) return;
    sending.current = true;
    setBusy(true);
    const st = await checkDesk(pick.url, text, device);
    sending.current = false;
    setBusy(false);
    if (st === null || st === "badkey") {
      setErr(t.errors[st === "badkey" ? "badkey" : "unreachable"] ?? "");
      setText("");
      return;
    }
    // Id & nama dari jawaban laptop printer (alamat ketik manual belum punya id).
    await saveDesk({ id: st.id, name: st.name, key: text, url: pick.url });
    onDone();
  };

  const key =
    "flex h-[62px] items-center justify-center gap-2 rounded-[22px] border-[2.5px] border-ink font-extrabold select-none active:translate-x-1 active:translate-y-1";
  const chip = (on: boolean) =>
    `flex h-16 items-center gap-3 rounded-[18px] border-[2.5px] border-ink px-5 text-left text-[18px] font-extrabold ${on ? "bg-mint-soft" : "bg-white"}`;
  return (
    <section className="absolute inset-0 bg-paper" data-screen="desk">
      <TopBar step={1} device={device} />
      <Disc className="bg-sky" style={{ left: -170, bottom: -260, width: 560, height: 560 }} />
      <div className="absolute top-[118px] left-14 w-[560px]">
        <h1 className="text-[44px] leading-[1.04] font-extrabold tracking-[-0.04em] text-balance">
          {t.title}
        </h1>
        <p className="mt-3 text-[18px] leading-[1.45] font-medium text-text-2">{t.lead}</p>
        <ol className="mt-5 grid gap-2.5">
          {t.ask.map((s, i) => (
            <li
              key={s}
              className="grid grid-cols-[28px_1fr] gap-3 text-[16px] leading-[1.4] font-medium text-text-3"
            >
              <span className="grid size-7 place-items-center rounded-full bg-ink text-[13px] font-extrabold text-white">
                {i + 1}
              </span>
              {s}
            </li>
          ))}
        </ol>
        <div className="mt-6 flex flex-wrap gap-3" data-testid="desk-found">
          {found === null && (
            <span className="text-[17px] font-semibold text-text-2">{t.searching}</span>
          )}
          {found?.map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => choose(d)}
              className={chip(pick?.url === d.url)}
            >
              <Printer size={22} strokeWidth={2.25} />
              {d.name}
            </button>
          ))}
          {/* Keypad = ketik alamat sampai laptop printer dipilih; tombol ini kembali ke sana. */}
          {codeStep && (
            <button
              type="button"
              onClick={() => {
                setPick(null);
                setText("");
                setErr(null);
              }}
              className={`${chip(false)} border-dashed`}
            >
              {t.typeAddr}
            </button>
          )}
        </div>
        {found?.length === 0 && (
          <p className="mt-3 text-[16px] font-medium text-text-2">{t.none}</p>
        )}
        {/* Di kolom kiri supaya keypad tidak bergeser saat pesan muncul. */}
        {err && (
          <p
            role="alert"
            className="mt-5 rounded-[18px] border-2 border-dashed border-ink bg-coral px-5 py-4 text-[17px] leading-[1.45] font-semibold"
          >
            {err}
          </p>
        )}
      </div>
      <div className="layered absolute top-[104px] right-12 w-[520px] rounded-[36px] border-[2.5px] border-ink bg-white px-8 pt-6 pb-7 [--lx:12px] [--under:var(--sky)]">
        <div className="flex items-baseline justify-between gap-4">
          <b className="text-[22px] font-extrabold tracking-[-0.02em]">
            {codeStep ? t.codeTitle : t.addrTitle}
          </b>
          <span className="truncate text-[15px] font-semibold text-text-2">
            {codeStep ? t.codeHint(pick.name) : t.addrHint}
          </span>
        </div>
        <output
          aria-label={codeStep ? t.codeTitle : t.addrTitle}
          data-testid="desk-input"
          className={`mt-3 flex h-[72px] items-center rounded-[18px] border-[2.5px] border-ink px-6 font-mono text-[40px] font-medium ${text ? "bg-white" : "border-dashed bg-paper text-muted"} ${codeStep ? "tracking-[0.3em]" : ""}`}
        >
          {text || (codeStep ? "····" : "")}
        </output>
        <div className="mt-4 grid grid-cols-3 gap-2.5">
          {KEYS.map((d) => (
            <button
              key={d}
              type="button"
              onPointerDown={() => press(d)}
              className={`${key} bg-paper text-[30px]`}
            >
              {d}
            </button>
          ))}
          {codeStep ? (
            <button
              type="button"
              onPointerDown={() => !busy && setText((x) => x.slice(0, -1))}
              className={`${key} bg-white text-lg`}
            >
              <Delete size={24} strokeWidth={2.25} />
              {t.del}
            </button>
          ) : (
            <button
              type="button"
              onPointerDown={() => press(".")}
              className={`${key} bg-paper text-[30px]`}
            >
              .
            </button>
          )}
          <button
            type="button"
            onPointerDown={() => press("0")}
            className={`${key} bg-paper text-[30px]`}
          >
            0
          </button>
          {codeStep ? (
            <button
              type="button"
              disabled={!ready || busy}
              onPointerDown={submit}
              className={`${key} text-[22px] ${ready ? "layered bg-butter [--lx:6px]" : "border-dashed bg-neutral text-muted"}`}
            >
              {busy ? t.busy : t.ok}
            </button>
          ) : (
            <button
              type="button"
              onPointerDown={() => !busy && setText((x) => x.slice(0, -1))}
              className={`${key} bg-white text-lg`}
            >
              <Delete size={24} strokeWidth={2.25} />
              {t.del}
            </button>
          )}
        </div>
        {!codeStep && (
          <button
            type="button"
            disabled={!ready}
            onPointerDown={submit}
            className={`${key} mt-3 w-full text-[22px] ${ready ? "layered bg-butter [--lx:6px]" : "border-dashed bg-neutral text-muted"}`}
          >
            {t.next}
          </button>
        )}
      </div>
      <BottomBar>
        <button
          type="button"
          onClick={onDone}
          className="layered flex h-16 items-center gap-3 rounded-[20px] border-[2.5px] border-ink bg-white px-6 text-[19px] font-extrabold [--lx:6px]"
        >
          {t.back}
        </button>
        {saved && (
          <span className="flex items-center gap-3 text-[17px] font-bold">
            <Printer size={22} strokeWidth={2.25} />
            {t.current(saved.name)}
            <button
              type="button"
              onClick={() => void saveDesk(null).then(() => setSaved(null))}
              className="h-11 rounded-full border-2 border-dashed border-ink px-4 text-[15px] font-bold"
            >
              {t.forget}
            </button>
          </span>
        )}
        <button
          type="button"
          onClick={() => void search()}
          className="layered flex h-16 items-center gap-3 rounded-[20px] border-[2.5px] border-ink bg-white px-6 text-[19px] font-extrabold [--lx:6px]"
        >
          <RefreshCw size={20} strokeWidth={2.5} />
          {t.again}
        </button>
      </BottomBar>
    </section>
  );
}
