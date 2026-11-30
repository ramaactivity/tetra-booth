import { kv } from "@tetra/platform-capacitor";
import type { PairResponse } from "@tetra/shared";
import { Delete } from "lucide-react";
import { useRef, useState } from "react";
import { ApiError, api } from "../api";
import { copy } from "../copy";
import { Disc, TopBar } from "../ui";

const t = copy.pair;
const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"] as const;

/** M01: sambungkan tablet ke akun Tetra dengan 6 angka dari admin (keypad di jangkauan jempol kanan). */
export function Pair({ onPaired }: { onPaired: (d: PairResponse) => void }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  // Ref, bukan state: dua sentuhan OK beruntun tidak boleh mengirim kode dua kali (kode sekali pakai).
  const sending = useRef(false);

  const press = (d: string) => {
    if (busy) return;
    setErr(null);
    setCode((c) => (c.length < 6 ? c + d : c));
  };
  const submit = async () => {
    if (code.length !== 6 || sending.current) return;
    sending.current = true;
    setBusy(true);
    try {
      const d = await api.pair(code);
      await kv.set("device", JSON.stringify(d));
      onPaired(d);
    } catch (e) {
      const k = e instanceof ApiError ? e.code : "other";
      setErr(t.errors[k] ?? t.errors.other ?? "");
      setCode("");
      setBusy(false);
      sending.current = false;
    }
  };

  const key =
    "flex h-[82px] items-center justify-center gap-2 rounded-[22px] border-[2.5px] border-ink font-extrabold select-none active:translate-x-1 active:translate-y-1";
  return (
    <section className="absolute inset-0 bg-paper" data-screen="pair">
      <TopBar step={0} />
      <Disc
        className="bg-mint-soft"
        style={{ left: -170, bottom: -260, width: 560, height: 560 }}
      />
      <div className="absolute top-[150px] left-14 w-[520px]">
        <h1 className="text-[52px] leading-[1.02] font-extrabold tracking-[-0.04em] text-balance">
          {t.title}
        </h1>
        <p className="mt-4 text-[19px] leading-[1.45] font-medium text-text-2">{t.lead}</p>
        <ol className="mt-[34px] grid gap-3.5">
          {t.ask.map((s, i) => (
            <li
              key={s}
              className="grid grid-cols-[30px_1fr] gap-3.5 text-[17px] leading-[1.45] font-medium text-text-3"
            >
              <span className="grid size-[30px] place-items-center rounded-full bg-ink text-sm font-extrabold text-white">
                {i + 1}
              </span>
              {s}
            </li>
          ))}
        </ol>
        {/* Di kolom kiri supaya keypad tidak bergeser saat pesan muncul. */}
        {err && (
          <p
            role="alert"
            className="mt-7 rounded-[18px] border-2 border-dashed border-ink bg-coral px-5 py-4 text-[17px] leading-[1.45] font-semibold"
          >
            {err}
          </p>
        )}
      </div>
      <div className="layered absolute top-[120px] right-12 w-[572px] rounded-[36px] border-[2.5px] border-ink bg-white px-8 pt-[30px] pb-8 [--lx:12px] [--under:var(--mint-soft)]">
        <div className="flex items-baseline justify-between">
          <b className="text-[22px] font-extrabold tracking-[-0.02em]">{t.padTitle}</b>
          <span className="text-[15px] font-semibold text-text-2">{t.padHint}</span>
        </div>
        <output
          aria-label={code}
          data-testid="pair-digits"
          className="mt-[18px] grid grid-cols-[repeat(3,1fr)_14px_repeat(3,1fr)] gap-2.5"
        >
          {[0, 1, 2, -1, 3, 4, 5].map((i) =>
            i < 0 ? (
              <span key="sep" className="self-center border-t-[3px] border-ink" />
            ) : (
              <span
                key={i}
                className={`grid h-[92px] place-items-center rounded-[18px] border-[2.5px] border-ink font-mono text-[46px] font-medium ${code[i] ? "bg-white" : "border-dashed bg-paper"} ${i === code.length ? "border-solid shadow-[0_0_0_4px_var(--mint)]" : ""}`}
              >
                {code[i] ?? ""}
              </span>
            ),
          )}
        </output>
        <div className="mt-[26px] grid grid-cols-3 gap-3.5">
          {KEYS.map((d) => (
            <button
              key={d}
              type="button"
              onPointerDown={() => press(d)}
              className={`${key} bg-paper text-[32px]`}
            >
              {d}
            </button>
          ))}
          <button
            type="button"
            onPointerDown={() => !busy && setCode((c) => c.slice(0, -1))}
            className={`${key} bg-white text-lg`}
          >
            <Delete size={24} strokeWidth={2.25} />
            {t.del}
          </button>
          <button
            type="button"
            onPointerDown={() => press("0")}
            className={`${key} bg-paper text-[32px]`}
          >
            0
          </button>
          <button
            type="button"
            disabled={code.length !== 6 || busy}
            onPointerDown={submit}
            className={`${key} text-[22px] ${code.length === 6 ? "layered bg-butter [--lx:6px]" : "border-dashed bg-neutral text-muted"}`}
          >
            {busy ? t.busy : t.ok}
          </button>
        </div>
      </div>
    </section>
  );
}
