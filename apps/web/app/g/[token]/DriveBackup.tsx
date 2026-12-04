"use client";
import {
  CircleAlert,
  CircleCheck,
  CloudUpload,
  ExternalLink,
  Info,
  Link2,
  RotateCw,
} from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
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
    "Sambungan Google habis sebelum selesai. Lanjutkan untuk meneruskan dari file terakhir.",
  drive_full:
    "Google Drive kamu penuh. Kosongkan ruang dulu, atau tekan Coba lagi lalu pilih akun Google lain.",
  no_permission: "Izin Google Drive tidak diberikan. Coba lagi dan centang izin Drive.",
  folder_missing:
    "Folder di Google Drive tidak ditemukan (dihapus atau beda akun). Coba lagi untuk folder baru.",
};

/** Ukuran seperti yang ditulis Google Drive (GB = 1024³ byte). */
const size = (b: number) =>
  b >= 1024 ** 3
    ? `${(b / 1024 ** 3).toLocaleString("id-ID", { maximumFractionDigits: 1 })} GB`
    : `${Math.max(0, Math.round(b / 1024 ** 2)).toLocaleString("id-ID")} MB`;

/** "± 12 menit lagi" dari laju yang terlihat di halaman ini; kosong sampai ada cukup data. */
function eta(samples: { t: number; done: number }[], v: DriveView) {
  const first = samples[0];
  const last = samples.at(-1);
  if (!first || !last || last.done - first.done < 4 || last.t - first.t < 8_000) return "";
  const perMs = (last.done - first.done) / (last.t - first.t);
  const min = Math.ceil((v.total - v.done) / perMs / 60_000);
  return min <= 1 ? "kurang dari 1 menit lagi" : `± ${min} menit lagi`;
}

/**
 * Simpan ke Google Drive di kaki kartu atas galeri klien (#367): panel status (progres / selesai / gagal) di atas,
 * lalu baris tombol (Simpan atau Buka folder + Bagikan ke tamu = `children`). Selama terbuka halaman ikut mengirim
 * (lebih cepat) dan membaca progres tiap 3 dtk; pengiriman bertanda `background` (#370) lanjut di server walau ditutup.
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
  const [note, setNote] = useState<{ text: string; warn: boolean } | null>(null);
  const samples = useRef<{ t: number; done: number }[]>([]);
  const q = `token=${encodeURIComponent(token)}`;

  useEffect(() => {
    const url = new URL(window.location.href);
    const r = url.searchParams.get("drive");
    const text = r ? RESULT[r] : undefined;
    if (r === "ruang") {
      // Dicek sebelum folder dibuat (callback): tidak ada yang terkirim, izin Google sudah dicabut.
      const need = Number(url.searchParams.get("butuh"));
      const free = Number(url.searchParams.get("sisa"));
      setNote({
        text: `Ruang Google Drive di akun itu tidak cukup: butuh ± ${size(need)}, sisa ${size(free)}. Kosongkan ruang dulu, atau tekan tombol di bawah lalu pilih akun Google lain.`,
        warn: true,
      });
    } else if (text) setNote({ text, warn: false });
    if (r && r !== "uji") {
      url.searchParams.set("drive", "uji");
      url.searchParams.delete("butuh");
      url.searchParams.delete("sisa");
      history.replaceState(null, "", url);
    }
  }, []);

  const running = v?.status === "running";
  useEffect(() => {
    if (!running) return;
    let stop = false;
    const show = (j: DriveView | { status: "none" } | null) => {
      if (stop || !j || j.status === "none") return;
      samples.current = [...samples.current, { t: Date.now(), done: j.done }].slice(-20);
      setV(j);
    };
    const read = async (peek: boolean) => {
      const res = await fetch(`/api/drive/step?${q}${peek ? "&peek=1" : ""}`, {
        method: "POST",
      }).catch(() => null);
      return res?.ok ? ((await res.json()) as DriveView | { status: "none" }) : null;
    };
    // Pengirim: satu panggilan ±40 dtk mengirim file berikutnya. Pembaca: progres tiap 3 dtk selama itu.
    (async () => {
      let last = -1;
      while (!stop) {
        const j = await read(false);
        show(j);
        if (stop || (j && j.status !== "running")) return;
        const done = j && "done" in j ? j.done : last;
        if (!j || ("error" in j && j.error === "retry") || done === last) await sleep(4000);
        last = done;
      }
    })();
    const peek = setInterval(() => read(true).then(show), 3000);
    return () => {
      stop = true;
      clearInterval(peek);
    };
  }, [running, q]);

  const pct = v && v.total > 0 ? Math.min(100, Math.floor((v.done / v.total) * 100)) : 0;
  const btn =
    "pressable flex h-12 min-w-0 items-center justify-center gap-2.5 rounded-full px-5 text-[15px] font-semibold whitespace-nowrap no-underline";
  const failed = v?.status === "failed";
  // Pesan peringatan dari login barusan (ruang kurang) didahulukan dari galat pengiriman lama.
  const msg =
    note && !running && (note.warn || !failed)
      ? note
      : failed
        ? {
            text: `${ERROR[v.error ?? ""] ?? "Pengiriman ke Google Drive terhenti. Coba lagi."}${v.total ? ` Sudah ${v.done} dari ${v.total} file.` : ""}`,
            warn: true,
          }
        : null;

  return (
    <div className="flex flex-col gap-3">
      {running && (
        <div role="status" className="flex flex-col gap-3 rounded-[20px] bg-canvas p-4">
          <div className="flex items-center gap-3">
            <span className="flex size-10 flex-none items-center justify-center rounded-full bg-sage">
              <CloudUpload size={19} strokeWidth={2} aria-hidden />
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-[15px] font-semibold">Menyimpan ke Drive</span>
              <span className="text-[13px] text-graphite-2">
                {v.background ? "Tetap jalan walau halaman ditutup" : "Jangan tutup halaman ini"}
              </span>
            </span>
            <span className="text-[20px] font-semibold tracking-[-0.02em] tabular-nums">
              {pct}%
            </span>
          </div>
          <div
            role="progressbar"
            aria-label="Progres simpan ke Google Drive"
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
            className="h-2.5 overflow-hidden rounded-full bg-press"
          >
            <div
              className="h-full rounded-full bg-sage-deep transition-[width] duration-700 ease-out motion-reduce:transition-none"
              style={{ width: `${Math.max(pct, 2)}%` }}
            />
          </div>
          <div className="flex justify-between gap-3 text-[13px] text-graphite-2 tabular-nums">
            <span>
              {v.done.toLocaleString("id-ID")} dari {v.total.toLocaleString("id-ID")} file
            </span>
            <span>{eta(samples.current, v)}</span>
          </div>
        </div>
      )}
      {v?.status === "done" && (
        <div role="status" className="flex items-center gap-3 rounded-[20px] bg-canvas p-4">
          <span className="flex size-10 flex-none items-center justify-center rounded-full bg-sage-deep text-[#f6f7f3]">
            <CircleCheck size={19} strokeWidth={2} aria-hidden />
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="text-[15px] font-semibold">Tersimpan di Google Drive</span>
            <span className="text-[13px] text-graphite-2">
              {v.total.toLocaleString("id-ID")} file sudah ada di Drive kamu
            </span>
          </span>
        </div>
      )}
      {msg && (
        <div
          role="status"
          data-testid="drive-note"
          className={`flex items-start gap-3 rounded-[20px] p-4 ${msg.warn ? "bg-blush-soft" : "bg-canvas"}`}
        >
          {msg.warn ? (
            <CircleAlert
              size={19}
              strokeWidth={2}
              aria-hidden
              className="mt-0.5 flex-none text-blush-deep"
            />
          ) : (
            <Info
              size={19}
              strokeWidth={2}
              aria-hidden
              className="mt-0.5 flex-none text-graphite-2"
            />
          )}
          <span className="text-[14px] leading-snug text-pretty">{msg.text}</span>
        </div>
      )}
      <div
        className={`grid grid-cols-1 gap-3 ${running ? "" : "sm:grid-cols-2"} [&>button]:h-12 [&>button]:gap-2.5 [&>button]:px-5`}
      >
        {v?.status === "done" ? (
          <a
            href={v.folderUrl}
            target="_blank"
            rel="noreferrer"
            className={`${btn} bg-graphite text-[#f6f7f3]`}
          >
            <ExternalLink size={17} strokeWidth={2} aria-hidden />
            Buka di Google Drive
          </a>
        ) : running ? null : (
          <a href={`/api/drive/start?${q}`} className={`${btn} bg-graphite text-[#f6f7f3]`}>
            {failed ? (
              <RotateCw size={17} strokeWidth={2} aria-hidden />
            ) : (
              <CloudUpload size={18} strokeWidth={2} aria-hidden />
            )}
            {failed && v.error === "token_expired"
              ? "Lanjutkan simpan"
              : failed
                ? "Coba lagi"
                : "Simpan ke Google Drive"}
          </a>
        )}
        {children}
      </div>
      {!running && v?.status !== "done" && (
        // Folder dibagikan lewat link (#371) — klien perlu tahu sebelum menekan tombol.
        <p className="flex items-start gap-2 text-[13px] leading-snug text-pretty text-graphite-2">
          <Link2 size={15} strokeWidth={2} aria-hidden className="mt-px flex-none" />
          Folder Drive bisa dibuka siapa pun yang punya link-nya, supaya QR di cetakan tetap bisa
          dipakai tamu setelah galeri ini berakhir.
        </p>
      )}
    </div>
  );
}
