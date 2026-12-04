"use client";
import { type CSSProperties, useEffect, useState } from "react";
import type { GalleryPhoto } from "@/lib/gallery";
import { useResignOnError } from "./useResignOnError";

const EVERY = 5000;
const FADE = 1600;
// Arah geser tiap ganti foto (bergantian dengan zoom masuk/keluar) supaya tidak monoton.
const PAN = [
  ["-2%", "-1.5%"],
  ["2%", "-1%"],
  ["-1.5%", "1.5%"],
  ["2%", "1.5%"],
] as const;

/**
 * Sampul galeri yang berganti sendiri (Rama 4 Des): foto asli pertama dari beberapa sesi yang tersebar sepanjang acara.
 * Tiap foto zoom pelan (masuk/keluar bergantian, arah geser berganti) dan foto berikutnya memudar DI ATAS foto lama
 * yang tetap utuh, jadi tidak ada kedip atau lompatan skala. Foto berikutnya dimuat sesaat sebelum tampil (hemat kuota
 * tamu); tab tersembunyi = jeda; "kurangi gerakan" = diam di foto pertama.
 */
export function CoverSlides({ photos, className }: { photos: GalleryPhoto[]; className: string }) {
  const [t, setT] = useState(0);
  const resign = useResignOnError();
  const n = photos.length;
  const i = n ? t % n : 0;

  useEffect(() => {
    if (n < 2 || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = setInterval(() => {
      if (!document.hidden) setT((x) => x + 1);
    }, EVERY);
    return () => clearInterval(id);
  }, [n]);
  useEffect(() => {
    const next = photos[(i + 1) % n];
    if (n > 1 && next) new Image().src = next.thumb;
  }, [i, n, photos]);

  // Dua lapis: foto lama (tetap utuh, zoom-nya jalan terus) di bawah, foto baru memudar di atasnya.
  // Kunci = nomor giliran, jadi lapisan lama tidak di-mount ulang dan animasinya tidak loncat.
  const layers = t > 0 ? [t - 1, t] : [0];
  return (
    <div className={`relative overflow-hidden bg-press ${className}`}>
      {layers.map((k) => {
        const p = photos[k % n];
        if (!p) return null;
        const [kx, ky] = PAN[k % PAN.length] ?? PAN[0];
        const kb = `${k % 2 ? "kb-out" : "kb-in"} ${EVERY + FADE}ms linear both`;
        return (
          <img
            key={k}
            src={p.thumb}
            alt=""
            data-kb
            fetchPriority={k === 0 ? "high" : "low"}
            onError={resign}
            className="absolute inset-0 size-full object-cover will-change-transform"
            style={
              {
                "--kx": kx,
                "--ky": ky,
                animation: k === 0 ? kb : `fade ${FADE}ms ease-in-out both, ${kb}`,
              } as CSSProperties
            }
          />
        );
      })}
      {n > 1 && (
        <span
          aria-hidden
          className="absolute bottom-3 left-1/2 z-10 flex -translate-x-1/2 gap-1.5 rounded-full bg-graphite/30 px-2 py-1.5"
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
