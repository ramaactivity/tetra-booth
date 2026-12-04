"use client";
import { useEffect, useState } from "react";
import type { GalleryPhoto } from "@/lib/gallery";
import { useResignOnError } from "./useResignOnError";

const EVERY = 4500;

/**
 * Sampul galeri yang berganti sendiri (Rama 4 Des): foto asli pertama dari beberapa sesi yang tersebar sepanjang acara,
 * fade pelan tiap 4,5 dtk. Foto tamu Guest Cam bukan sampul. Gambar berikutnya baru dimuat sesaat sebelum tampil
 * (hemat kuota tamu); tab tersembunyi atau "kurangi gerakan" = berhenti di foto pertama.
 */
export function CoverSlides({ photos, className }: { photos: GalleryPhoto[]; className: string }) {
  const [i, setI] = useState(0);
  const [seen, setSeen] = useState(1);
  const resign = useResignOnError();
  const n = photos.length;

  useEffect(() => {
    if (n < 2 || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = setInterval(() => {
      if (document.hidden) return;
      setI((x) => (x + 1) % n);
    }, EVERY);
    return () => clearInterval(id);
  }, [n]);
  // Muat foto berikutnya satu langkah lebih awal supaya fade tidak menampilkan kotak kosong.
  useEffect(() => setSeen((s) => Math.max(s, Math.min(n, i + 2))), [i, n]);

  return (
    <div className={`relative overflow-hidden bg-press ${className}`}>
      {photos.slice(0, seen).map((p, k) => (
        <img
          key={p.id}
          src={p.thumb}
          alt=""
          fetchPriority={k === 0 ? "high" : "low"}
          onError={resign}
          className={`absolute inset-0 size-full object-cover transition-[opacity,transform] ease-out motion-reduce:transition-none ${k === i ? "scale-[1.04] opacity-100 duration-[1200ms,6000ms]" : "scale-100 opacity-0 duration-[1200ms,0ms]"}`}
        />
      ))}
      {n > 1 && (
        <span
          aria-hidden
          className="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-1.5 rounded-full bg-graphite/30 px-2 py-1.5"
        >
          {photos.map((p, k) => (
            <i
              key={p.id}
              className={`h-1.5 rounded-full bg-[#f6f7f3] transition-all duration-500 ${k === i ? "w-4" : "w-1.5 opacity-60"}`}
            />
          ))}
        </span>
      )}
    </div>
  );
}
