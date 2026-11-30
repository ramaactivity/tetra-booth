import { Play, X } from "lucide-react";
import type { ReactNode } from "react";
import { copy } from "../copy";
import { V4Button } from "../v4";

const t = copy.cancel;

/**
 * Tombol "Batal" di pojok kanan atas selama sesi mode event (Rama 14 Okt: tamu sering salah pencet, lalu harus
 * menunggu sesi selesai untuk kembali ke awal). Selalu lewat konfirmasi. Digeser dari pojok: area 72 px di kanan atas
 * adalah pintu masuk crew (5 ketukan, harus tetap bisa di layar kamera bermasalah, #170).
 */
export function CancelButton({
  disabled = false,
  right = false,
  onClick,
}: {
  disabled?: boolean;
  /** Layar kertas (cek foto / filter): tombol kedua kecil kiri atas; tanpa ini = layar live view, kanan bawah (v4). */
  right?: boolean;
  onClick: () => void;
}) {
  return (
    <V4Button
      kind={right ? "secondary" : "live"}
      small={right}
      disabled={disabled}
      // v4 (#342): live view = kanan bawah di samping Tunggu dulu (atas untuk cincin & info, wajah bebas);
      // layar kertas = kiri atas kolom isi (kerangka v4), jauh dari hotspot crew di pojok kanan atas.
      className={`absolute z-20 ${right ? "top-14 left-[720px] portrait:left-12" : "right-10 bottom-10"}`}
      onClick={onClick}
    >
      <X size={right ? 26 : 32} strokeWidth={2} />
      {t.button}
    </V4Button>
  );
}

/** Kartu dialog v4 di atas layar yang diredupkan (batal & jeda). */
export function DialogCard({ children }: { children: ReactNode }) {
  return (
    <div className="absolute inset-0 z-40 grid place-items-center bg-graphite/45">
      <div className="w-[1040px] max-w-[calc(100%-96px)] rounded-[40px] bg-surface p-16 text-graphite shadow-float">
        {children}
      </div>
    </div>
  );
}

/** Konfirmasi batal. Sesi ditahan selama tampil: timer berhenti, kamera tidak memotret. "Lanjut foto" = bawaan. */
export function CancelConfirm({ onYes, onNo }: { onYes: () => void; onNo: () => void }) {
  return (
    <DialogCard>
      <h2 className="text-[56px] leading-[1.08] font-semibold tracking-[-0.025em]">{t.title}</h2>
      <p className="mt-4 text-[32px] leading-[1.4] text-graphite-2">{t.sub}</p>
      <div className="mt-12 grid grid-cols-2 gap-5">
        <V4Button kind="secondary" className="h-[120px]! text-blush-deep" onClick={onYes}>
          <X size={32} strokeWidth={2} />
          {t.yes}
        </V4Button>
        <V4Button onClick={onNo}>
          <Play size={32} strokeWidth={2} fill="currentColor" />
          {t.no}
        </V4Button>
      </div>
    </DialogCard>
  );
}
