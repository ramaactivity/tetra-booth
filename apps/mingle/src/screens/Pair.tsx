import { kv } from "@tetra/platform-capacitor";
import type { PairResponse } from "@tetra/shared";
import { Check, Clock, Delete } from "lucide-react";
import { useRef, useState } from "react";
import { ApiError, api } from "../api";
import { copy } from "../copy";
import { Alert, Ask, KEY, KEY_RING, KeyKnob, keyOk, Pad, Slot, TopBar } from "../ui";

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

  return (
    <section className="absolute inset-0 bg-canvas text-graphite tabular-nums" data-screen="pair">
      <TopBar step={0} />
      <div className="absolute top-[150px] left-12 w-[560px]">
        <h1 className="text-[46px] leading-[1.04] font-semibold tracking-[-0.042em] text-balance">
          {t.title}
        </h1>
        <p className="mt-3.5 max-w-[520px] text-lg leading-[1.45] font-medium text-graphite-2">
          {t.lead}
        </p>
        <Ask items={t.ask} />
        {/* Di kolom kiri supaya keypad tidak bergeser saat pesan muncul. */}
        {err && (
          <div role="alert" className="mt-8 max-w-[540px]">
            <Alert sub={err} />
          </div>
        )}
      </div>
      <Pad
        title={t.padTitle}
        hint={
          <>
            <Clock size={16} />
            {t.padHint}
          </>
        }
      >
        <output
          aria-label={code}
          data-testid="pair-digits"
          className="mt-4 grid grid-cols-[repeat(3,1fr)_14px_repeat(3,1fr)] gap-2.5"
        >
          {[0, 1, 2, -1, 3, 4, 5].map((i) =>
            i < 0 ? (
              <span key="sep" className="h-[3px] self-center rounded-full bg-hairline" />
            ) : (
              <Slot key={i} ch={code[i]} now={i === code.length} />
            ),
          )}
        </output>
        <div className="mt-5 grid grid-cols-3 gap-3">
          {KEYS.map((d) => (
            <button key={d} type="button" onPointerDown={() => press(d)} className={KEY}>
              {d}
            </button>
          ))}
          <button
            type="button"
            onPointerDown={() => !busy && setCode((c) => c.slice(0, -1))}
            className={KEY_RING}
          >
            <Delete size={22} />
            {t.del}
          </button>
          <button type="button" onPointerDown={() => press("0")} className={KEY}>
            0
          </button>
          <button
            type="button"
            disabled={code.length !== 6 || busy}
            onPointerDown={submit}
            className={keyOk(code.length === 6)}
          >
            {busy ? t.busy : t.ok}
            {code.length === 6 && !busy && (
              <KeyKnob>
                <Check size={19} strokeWidth={2.6} />
              </KeyKnob>
            )}
          </button>
        </div>
      </Pad>
    </section>
  );
}
