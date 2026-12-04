"use client";
import { Check, CloudUpload, LoaderCircle, RotateCw } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import type { DriveView } from "@/lib/drive";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Hasil kembali dari login Google (`?drive=`), dijelaskan sekali lalu dihapus dari alamat. */
const RESULT: Record<string, string> = {
  batal: "Batal menyambung ke Google Drive.",
  izin: "Centang izin Google Drive di layar Google supaya fotonya bisa disimpan.",
  gagal: "Gagal menyambung ke Google Drive. Coba lagi sebentar lagi.",
};
const ERROR: Record<string, string> = {
  token_expired:
    "Sambungan Google habis sebelum selesai. Tekan Lanjutkan untuk meneruskan dari file terakhir.",
  drive_full: "Google Drive kamu penuh. Kosongkan ruang dulu, lalu coba lagi.",
  no_permission: "Izin Google Drive tidak diberikan. Coba lagi dan centang izin Drive.",
  folder_missing:
    "Folder di Google Drive tidak ditemukan (dihapus atau beda akun). Coba lagi untuk folder baru.",
};

/**
 * Tombol "Simpan ke Drive" di kartu atas galeri klien (#367) + tombol Bagikan di sebelahnya (`children`). Saat
 * pengiriman berjalan, tombol berubah jadi progres; halaman ini yang menggerakkan pengiriman (tahap 1), jadi
 * klien diminta membiarkannya terbuka.
 */
export function DriveBackup({
  token,
  initial,
  children,
}: {
  token: string;
  initial: DriveView | null;
  children: ReactNode;
}) {
  const [v, setV] = useState(initial);
  const [note, setNote] = useState<string | null>(null);
  const start = `/api/drive/start?token=${encodeURIComponent(token)}`;

  useEffect(() => {
    const url = new URL(window.location.href);
    const r = url.searchParams.get("drive");
    if (r && RESULT[r]) setNote(RESULT[r]);
    if (r && r !== "uji") {
      url.searchParams.set("drive", "uji");
      history.replaceState(null, "", url);
    }
  }, []);

  const running = v?.status === "running";
  useEffect(() => {
    if (!running) return;
    let stop = false;
    (async () => {
      let last = -1;
      while (!stop) {
        const res = await fetch(`/api/drive/step?token=${encodeURIComponent(token)}`, {
          method: "POST",
        }).catch(() => null);
        const j = res?.ok ? ((await res.json()) as DriveView | { status: "none" }) : null;
        if (stop) return;
        if (j && j.status !== "none") setV(j);
        if (j && j.status !== "running") return;
        // Tidak maju (tab lain sedang mengirim, galat sementara, atau server sibuk): tunggu sebentar.
        if (!j || j.error === "retry" || j.done === last) await sleep(4000);
        last = j?.done ?? last;
      }
    })();
    return () => {
      stop = true;
    };
  }, [running, token]);

  const pct = v && v.total > 0 ? Math.min(100, Math.floor((v.done / v.total) * 100)) : 0;
  const pill =
    "pressable relative flex h-12 min-w-0 items-center justify-center gap-2 overflow-hidden rounded-full px-4 text-[15px] font-semibold whitespace-nowrap no-underline";
  const message = running
    ? `Biarkan halaman ini terbuka sampai selesai · ${v.done} dari ${v.total} file`
    : v?.status === "done"
      ? `Tersimpan di Google Drive: ${v.total} file.`
      : v?.status === "failed"
        ? `${ERROR[v.error ?? ""] ?? "Pengiriman ke Google Drive terhenti. Coba lagi."}${v.total ? ` (${v.done} dari ${v.total} file)` : ""}`
        : note;

  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2 [&>button]:min-w-0 [&>button]:px-4">
        {running ? (
          <div
            role="progressbar"
            aria-label="Menyimpan ke Google Drive"
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
            className={`${pill} cursor-default bg-press`}
          >
            <span
              aria-hidden
              className="absolute inset-y-0 left-0 bg-sage transition-[width] duration-700 ease-out"
              style={{ width: `${pct}%` }}
            />
            <LoaderCircle
              size={17}
              strokeWidth={2}
              aria-hidden
              className="relative animate-spin motion-reduce:animate-none"
            />
            <span className="relative tabular-nums">Menyimpan {pct}%</span>
          </div>
        ) : v?.status === "done" ? (
          <a
            href={v.folderUrl}
            target="_blank"
            rel="noreferrer"
            className={`${pill} bg-sage-deep text-[#f6f7f3]`}
          >
            <Check size={17} strokeWidth={2.25} aria-hidden />
            Buka di Drive
          </a>
        ) : (
          <a href={start} className={`${pill} bg-graphite text-[#f6f7f3]`}>
            {v?.status === "failed" ? (
              <RotateCw size={16} strokeWidth={2} aria-hidden />
            ) : (
              <CloudUpload size={17} strokeWidth={2} aria-hidden />
            )}
            {v?.status === "failed" && v.error === "token_expired"
              ? "Lanjutkan"
              : v?.status === "failed"
                ? "Coba lagi"
                : "Simpan ke Drive"}
          </a>
        )}
        {children}
      </div>
      {message && (
        <p aria-live="polite" className="text-[13px] leading-snug text-pretty text-graphite-2">
          {message}
        </p>
      )}
    </div>
  );
}
