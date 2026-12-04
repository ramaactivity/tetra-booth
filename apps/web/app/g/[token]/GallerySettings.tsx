"use client";
import { Check, Copy, Lock, Share2, Users, X } from "lucide-react";
import { useRef, useState } from "react";

/** Pengaturan galeri (C4, v4 #366): toggle galeri publik, salin link, tanggal penghapusan. */
export function GallerySettings({
  token,
  enabled: initial,
  deleteOn,
}: {
  token: string;
  enabled: boolean;
  deleteOn: string | null;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [enabled, setEnabled] = useState(initial);
  const [copied, setCopied] = useState(false);
  const toggle = async () => {
    const res = await fetch(`/api/g/${token}/public-gallery`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ enabled: !enabled }),
    });
    if (res.ok) setEnabled(!enabled);
  };
  return (
    <>
      <button
        type="button"
        onClick={() => ref.current?.showModal()}
        className="pressable flex h-12 min-w-0 flex-none items-center justify-center gap-2 rounded-full bg-sage px-6 text-[15px] font-semibold whitespace-nowrap"
      >
        <Share2 size={17} strokeWidth={2} aria-hidden />
        Bagikan ke tamu
      </button>
      <dialog
        ref={ref}
        aria-label="Bagikan ke tamu"
        className="mx-auto mt-auto mb-3 w-[calc(100vw-24px)] max-w-[480px] rounded-[32px] bg-surface p-6 text-graphite shadow-over backdrop:bg-graphite/40 md:m-auto"
      >
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2 className="text-[22px] font-semibold tracking-[-0.02em]">Bagikan ke tamu</h2>
            <button
              type="button"
              aria-label="Tutup"
              onClick={() => ref.current?.close()}
              className="pressable flex size-11 items-center justify-center rounded-full bg-press"
            >
              <X size={18} strokeWidth={2} aria-hidden />
            </button>
          </div>
          <label className="flex cursor-pointer items-center gap-3 rounded-[24px] bg-canvas p-4">
            <span className="flex size-10 flex-none items-center justify-center rounded-full bg-sage">
              <Users size={18} strokeWidth={2} aria-hidden />
            </span>
            <span className="flex-1">
              <span className="block text-[15px] font-semibold">Galeri publik</span>
              <span className="mt-0.5 block text-[13px] leading-normal text-graphite-2">
                Kalau aktif, tamu bisa lihat semua foto acara dari halaman foto mereka
              </span>
            </span>
            <input
              type="checkbox"
              role="switch"
              aria-checked={enabled}
              checked={enabled}
              onChange={toggle}
              className="peer sr-only"
            />
            <span className="relative h-8 w-[52px] flex-none rounded-full bg-press transition-colors peer-checked:bg-sage-deep after:absolute after:top-1 after:left-1 after:size-6 after:rounded-full after:bg-surface after:shadow-soft after:transition-transform peer-checked:after:translate-x-5 peer-focus-visible:outline-[2.5px] peer-focus-visible:outline-offset-2 peer-focus-visible:outline-sage-deep" />
          </label>
          <div className="flex flex-col gap-2.5 rounded-[24px] bg-canvas p-4">
            <span className="flex items-center gap-1.5 text-[13px] font-semibold">
              <Lock size={14} strokeWidth={2} aria-hidden />
              Link galeri privat
            </span>
            <div className="flex gap-2">
              <span className="flex h-11 min-w-0 flex-1 items-center truncate rounded-full bg-surface px-4 text-[13px] text-graphite-2">
                /g/{token}
              </span>
              <button
                type="button"
                onClick={() =>
                  navigator.clipboard.writeText(window.location.href).then(() => setCopied(true))
                }
                className="pressable flex h-11 flex-none items-center gap-1.5 rounded-full bg-graphite px-4 text-[14px] font-medium text-[#f6f7f3]"
              >
                {copied ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}
                {copied ? "Tersalin" : "Salin Link"}
              </button>
            </div>
            <p className="text-[13px] leading-normal text-graphite-2">
              Link ini hanya untuk kamu dan keluarga. Jangan dibagikan ke publik kalau galeri
              privat.
            </p>
          </div>
          {deleteOn && (
            <p className="text-center text-[13px] font-medium text-graphite-2">
              Semua foto tersedia sampai {deleteOn}, setelah itu dihapus
            </p>
          )}
        </div>
      </dialog>
    </>
  );
}
