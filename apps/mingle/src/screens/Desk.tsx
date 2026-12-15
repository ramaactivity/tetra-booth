import {
  ArrowLeft,
  ArrowRight,
  Check,
  Delete,
  Laptop,
  Pencil,
  Printer,
  RefreshCw,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { copy } from "../copy";
import {
  checkDesk,
  type DeskState,
  type DeskTarget,
  deskUrl,
  type FoundDesk,
  findDesks,
  loadDesk,
  saveDesk,
} from "../desk";
import { Alert, Ask, Btn, KEY, KEY_RING, KeyKnob, keyOk, Pad, Slot, TopBar } from "../ui";

const t = copy.desk;
const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"] as const;
/** "http://192.168.8.20:8790" → "192.168.8.20" (alamat yang crew kenali dari halaman Printer). */
const host = (url: string) => url.replace(/^\w+:\/\//, "").replace(/[:/].*$/, "");

/**
 * Pasang meja cetak (MG5, mode crew): pilih laptop printer yang ketemu lewat siaran WiFi (atau ketik alamatnya),
 * lalu ketik Kode printer 4 angka. Pola layar & keypad sama dengan M01 (jangkauan jempol kanan).
 */
export function Desk({
  device,
  desk,
  onDone,
}: {
  device: string;
  /** Status meja cetak dari pemantau App (sama dengan Backstage). */
  desk: DeskState;
  onDone: () => void;
}) {
  const [saved, setSaved] = useState<DeskTarget | null>(null);
  const [found, setFound] = useState<FoundDesk[] | null>(null);
  /** Langkah keypad: ketik alamat, atau kode untuk laptop printer terpilih. */
  const [pick, setPick] = useState<FoundDesk | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  /** Ketik alamat dipilih sendiri (atau tidak ada laptop yang ketemu). */
  const [typing, setTyping] = useState(false);
  /** Lepas butuh ketukan kedua dalam 3 dtk: sekali senggol dulu memutus cetak di tengah acara. */
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const id = setTimeout(() => setArmed(false), 3000);
    return () => clearTimeout(id);
  }, [armed]);
  const sending = useRef(false);
  const pickRef = useRef(pick);
  pickRef.current = pick;

  const search = useCallback(async () => {
    setFound(null);
    const list = await findDesks();
    setFound(list);
    // Satu laptop printer ketemu = langsung dipilih, keypad langsung minta kode (Hick: satu langkah lebih sedikit).
    const only = list.length === 1 ? list[0] : undefined;
    if (only && !pickRef.current) {
      setPick(only);
      setText("");
    }
  }, []);
  useEffect(() => {
    void loadDesk().then(setSaved);
    void search();
  }, [search]);

  const codeStep = pick !== null;
  // Ada laptop yang ketemu (atau masih mencari) dan belum dipilih: keypad menunggu pilihan, bukan mengajak ketik alamat.
  const choosing = !codeStep && !typing && found?.length !== 0;
  const max = codeStep ? 4 : 21;
  const ready = codeStep ? text.length === 4 : /^\d{1,3}(\.\d{1,3}){3}$/.test(text);
  const choose = (d: FoundDesk) => {
    setPick(d);
    setTyping(false);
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

  const ring = "shadow-[inset_0_0_0_2px_var(--hairline)]";
  // Status asli hanya kalau meja yang dipantau App memang meja tersimpan ini.
  const live = saved && desk.target?.id === saved.id ? desk.check : undefined;
  const st = copy.crew.desk;
  const status =
    live === undefined ? t.saved : live === "badkey" ? st.badkey : live ? st.ok : st.off;
  const delKey = (
    <button
      type="button"
      onPointerDown={() => !busy && setText((x) => x.slice(0, -1))}
      className={KEY_RING}
    >
      <Delete size={22} />
      {t.del}
    </button>
  );
  return (
    <section className="absolute inset-0 bg-canvas text-graphite tabular-nums" data-screen="desk">
      <TopBar device={device} />
      <div className="absolute top-[104px] left-12 w-[580px]">
        <h1 className="text-[44px] leading-[1.04] font-semibold tracking-[-0.042em] text-balance">
          {t.title}
        </h1>
        <p className="mt-3 max-w-[520px] text-[17px] leading-[1.45] font-medium text-graphite-2">
          {t.lead}
        </p>
        <Ask items={t.ask} small />
        <div className="mt-[22px] flex flex-wrap gap-2.5" data-testid="desk-found">
          {found === null && (
            <span className="flex h-[68px] items-center text-[17px] font-medium text-graphite-2">
              {t.searching}
            </span>
          )}
          {found?.map((d) => {
            const on = pick?.url === d.url;
            return (
              <button
                key={d.id}
                type="button"
                onClick={() => choose(d)}
                className={`inline-flex h-[68px] items-center gap-3 rounded-full pr-[22px] pl-3 text-left transition-transform duration-150 ease-[var(--ease-soft)] active:scale-[0.97] ${on ? "bg-sage shadow-[inset_0_0_0_2.5px_var(--sage-deep)]" : "bg-surface shadow-soft"}`}
              >
                <span
                  className={`grid size-11 place-items-center rounded-full ${on ? "bg-sage-deep text-[#f6f7f3]" : "bg-canvas"}`}
                >
                  {on ? <Check size={21} strokeWidth={2.6} /> : <Laptop size={21} />}
                </span>
                <span>
                  <b className="block text-[17px] leading-[1.15] font-semibold tracking-[-0.015em]">
                    {d.name}
                  </b>
                  <small className="block text-[13px] font-medium text-graphite-2">
                    {host(d.url)}
                  </small>
                </span>
              </button>
            );
          })}
          {/* Jalan cadangan: ketik alamat yang tampil di halaman Printer laptop. */}
          {found !== null && (codeStep || (!typing && found.length > 0)) && (
            <button
              type="button"
              onClick={() => {
                setPick(null);
                setTyping(true);
                setText("");
                setErr(null);
              }}
              className={`inline-flex h-[68px] items-center gap-2.5 rounded-full pr-[22px] pl-[18px] text-[17px] font-semibold transition-transform duration-150 ease-[var(--ease-soft)] active:scale-[0.97] ${ring}`}
            >
              <Pencil size={20} />
              {t.typeAddr}
            </button>
          )}
        </div>
        {found?.length === 0 && (
          <p className="mt-3 text-[15px] leading-[1.45] font-medium text-graphite-2">{t.none}</p>
        )}
        {/* Di kolom kiri supaya keypad tidak bergeser saat pesan muncul. */}
        {err && (
          <div role="alert" className="mt-5">
            <Alert sub={err} />
          </div>
        )}
      </div>
      <div className="absolute bottom-8 left-10 flex items-center gap-3">
        <Btn icon={<ArrowLeft size={21} />} onClick={onDone}>
          {t.back}
        </Btn>
        <Btn
          icon={<RefreshCw size={21} className={found === null ? "animate-spin" : ""} />}
          onClick={() => void search()}
        >
          {t.again}
        </Btn>
        {saved && (
          <span className="ml-2 flex min-w-0 items-center gap-2.5 text-[15px] font-medium text-graphite-2">
            <Printer size={18} className="shrink-0" />
            <span className="max-w-[190px] truncate" data-testid="desk-current">
              {t.current(saved.name, status)}
            </span>
            <button
              type="button"
              onClick={() => {
                if (!armed) return setArmed(true);
                setArmed(false);
                void saveDesk(null).then(() => setSaved(null));
              }}
              className={`h-11 shrink-0 rounded-full px-4 text-[15px] font-semibold transition-colors duration-150 ${armed ? "bg-blush-deep text-[#fcfcfa]" : `text-graphite ${ring}`}`}
            >
              {armed ? t.forgetAsk : t.forget}
            </button>
          </span>
        )}
      </div>
      <Pad
        title={codeStep ? t.codeTitle : choosing ? t.pickTitle : t.addrTitle}
        hint={
          <span className="truncate">
            {codeStep ? t.codeHint(pick.name) : choosing ? t.pickHint : t.addrHint}
          </span>
        }
      >
        {choosing ? (
          <p
            data-testid="desk-choose"
            className="mt-4 rounded-[22px] bg-canvas px-6 py-5 text-[17px] leading-[1.45] font-medium text-graphite-2"
          >
            {found === null ? t.searching : t.pickBody}
          </p>
        ) : codeStep ? (
          <output
            aria-label={t.codeTitle}
            data-testid="desk-input"
            className="mt-4 grid grid-cols-4 gap-2.5"
          >
            {[0, 1, 2, 3].map((i) => (
              <Slot key={i} ch={text[i]} now={i === text.length} />
            ))}
          </output>
        ) : (
          <output
            aria-label={t.addrTitle}
            data-testid="desk-input"
            className="mt-4 flex h-[86px] items-center gap-1 rounded-[22px] bg-surface px-6 text-[42px] font-semibold tracking-[-0.03em] shadow-[inset_0_0_0_2.5px_var(--sage-deep),0_0_0_5px_var(--sage)]"
          >
            {text}
            <i className="h-10 w-[3px] rounded-full bg-sage-deep" />
          </output>
        )}
        {!choosing && (
          <div className="mt-5 grid grid-cols-3 gap-3">
            {KEYS.map((d) => (
              <button key={d} type="button" onPointerDown={() => press(d)} className={KEY}>
                {d}
              </button>
            ))}
            {codeStep ? (
              delKey
            ) : (
              <button type="button" onPointerDown={() => press(".")} className={KEY}>
                .
              </button>
            )}
            <button type="button" onPointerDown={() => press("0")} className={KEY}>
              0
            </button>
            {codeStep ? (
              <button
                type="button"
                disabled={!ready || busy}
                onPointerDown={submit}
                className={keyOk(ready)}
              >
                {busy ? t.busy : t.ok}
                {ready && !busy && (
                  <KeyKnob>
                    <Check size={19} strokeWidth={2.6} />
                  </KeyKnob>
                )}
              </button>
            ) : (
              delKey
            )}
          </div>
        )}
        {!codeStep && !choosing && (
          <button
            type="button"
            disabled={!ready}
            onPointerDown={submit}
            className={`${keyOk(ready)} mt-3 h-[72px] w-full`}
          >
            {t.next}
            {ready && (
              <KeyKnob>
                <ArrowRight size={19} />
              </KeyKnob>
            )}
          </button>
        )}
      </Pad>
    </section>
  );
}
