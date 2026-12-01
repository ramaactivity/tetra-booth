"use client";
import { EyeOff } from "lucide-react";
import { useState } from "react";
import { copy } from "@/lib/copy";

const t = copy.guest;

/** Tamu menyembunyikan fotonya dari galeri publik acara & layar TV (audit 27 Nov). */
export function PrivateToggle({
  sessionId,
  on,
  divided = false,
}: {
  sessionId: string;
  on: boolean;
  /** Ada baris lain di atasnya dalam kartu yang sama: garis tipis pemisah. */
  divided?: boolean;
}) {
  const [v, setV] = useState(on);
  const [busy, setBusy] = useState(false);
  return (
    <div
      className={`flex items-center gap-3.5 px-[18px] py-4 ${divided ? "border-t border-hairline" : ""}`}
    >
      <span className="flex size-10 flex-none items-center justify-center rounded-full bg-press">
        <EyeOff size={18} strokeWidth={2} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold">{v ? t.privateOn : t.privateTitle}</span>
        <span className="mt-0.5 block text-[13px] leading-[1.45] text-graphite-2">
          {t.privateBody}
        </span>
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={v}
        aria-label={t.privateTitle}
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          const res = await fetch(`/api/s/${sessionId}/private`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ on: !v }),
          }).catch(() => null);
          if (res?.ok) setV(!v);
          setBusy(false);
        }}
        className={`relative h-[28px] w-[46px] flex-none rounded-full transition-colors ${v ? "bg-sage-deep" : "bg-press shadow-[inset_0_0_0_1.5px_var(--hairline)]"}`}
      >
        <span
          aria-hidden
          className={`absolute top-[3px] size-[22px] rounded-full bg-surface shadow-soft transition-[left] ${v ? "left-[21px]" : "left-[3px]"}`}
        />
      </button>
    </div>
  );
}
