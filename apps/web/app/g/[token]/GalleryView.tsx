"use client";
import { Download, Heart, Images, Play } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { PROMO_SAVED } from "@/components/GuestPromo";
import { HourTabs } from "@/components/HourTabs";
import { PhotoViewer } from "@/components/PhotoViewer";
import { useResignOnError } from "@/components/useResignOnError";
import type { GalleryPhoto } from "@/lib/gallery";
import { GuestRows, VoiceList } from "./GuestTabs";

type Filter = "strip" | "original" | "animation" | "stage" | "guest" | "ucapan" | "favorit";
const CHIPS: [Filter, string][] = [
  // Tab utama booth: satu kartu per sesi = foto asli pertama (Rama 4 Des, sama dengan galeri booth & publik #355/#356).
  ["strip", "Foto"],
  ["original", "Original"],
  ["animation", "Animasi"],
  ["stage", "Photo Stage"],
  ["guest", "Snapbook"],
  ["ucapan", "Ucapan"],
  ["favorit", "Favorit"],
];
const ext = (p: GalleryPhoto) =>
  p.kind === "animation"
    ? "gif"
    : p.kind === "audio"
      ? p.full.includes(".m4a")
        ? "m4a"
        : "webm"
      : "jpg";
const hh = (h: number) => `${String(h).padStart(2, "0")}.00`;

/**
 * Grid seragam per jenis: seluruh foto terlihat utuh (object-contain) dalam kotak berukuran tetap,
 * satu strip utuh muat di layar tanpa scroll. Grid memakai thumb; ukuran penuh hanya di penampil & unduhan.
 */
const GRID = {
  strip: { cols: "grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-8" },
  photo: { cols: "grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5" },
};

/** Unduh langsung lewat URL attachment (R2 mengirim Content-Disposition), tidak membuka tab gambar. */
function download(p: GalleryPhoto) {
  const a = document.createElement("a");
  a.href = p.download;
  a.download = `tetra-${p.sessionId}-${p.kind}.${ext(p)}`;
  a.rel = "noopener";
  document.body.append(a);
  a.click();
  a.remove();
  window.dispatchEvent(new Event(PROMO_SAVED));
}

/**
 * Isi galeri (C1–C2): toolbar lengket (filter, lompat ke jam, slideshow, ZIP), grid seragam per jam,
 * PhotoViewer dengan favorit/download/bagikan. `readOnly` = galeri publik tamu: tanpa favorit & ZIP (FSD §3).
 */
export function GalleryView({
  token,
  photos: initial,
  readOnly = false,
  stripRatio = 1 / 3,
}: {
  token: string;
  photos: GalleryPhoto[];
  readOnly?: boolean;
  /** Lebar ÷ tinggi desain strip event (polaroid 3:4, strip 1:3); kotak menyesuaikan sebelum gambar termuat. */
  stripRatio?: number;
}) {
  const resign = useResignOnError();
  // Rasio asli tiap gambar setelah termuat (sesi beda desain / foto potret-lanskap), menggantikan perkiraan.
  const [ratio, setRatio] = useState<Record<string, number>>({});
  const [photos, setPhotos] = useState(initial);
  const hasStage = initial.some((p) => p.source === "stage");
  const hasBooth = initial.some((p) => p.source === "booth");
  const [filter, setFilter] = useState<Filter>(!hasBooth && hasStage ? "stage" : "strip");
  // Photo Stage (#180): cari rombongan lewat nama grup.
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<number | null>(null);
  /** Semua foto satu sesi di penampil (tab Foto): cetakan berdesain dulu (Rama 4 Des), lalu foto asli & animasi. */
  const [sess, setSess] = useState<{ items: GalleryPhoto[]; i: number } | null>(null);
  const bySession = useMemo(() => {
    const rank = { strip: 0, original: 1, animation: 2, audio: 3 } as const;
    const m = new Map<string, GalleryPhoto[]>();
    for (const p of photos)
      if (p.source === "booth" && p.kind !== "audio")
        m.set(p.sessionId, [...(m.get(p.sessionId) ?? []), p]);
    for (const items of m.values())
      items.sort((a, b) => rank[a.kind] - rank[b.kind] || a.idx - b.idx);
    return m;
  }, [photos]);
  const [playing, setPlaying] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return photos.filter((p) =>
      filter === "favorit"
        ? p.favorite
        : filter === "stage" || filter === "guest"
          ? p.source === filter &&
            (p.kind === "original" || (filter === "guest" && p.kind === "strip")) &&
            (!needle || (p.group ?? "").toLowerCase().includes(needle))
          : filter === "ucapan"
            ? p.kind === "audio"
            : p.source === "booth" && p.kind === filter,
    );
  }, [photos, filter, q]);
  /** Bagian grid: per jam (booth), per rombongan (Photo Stage). */
  const sections = useMemo(() => {
    const m = new Map<string, { id: string; title: string; sub: string; idx: number[] }>();
    for (const [i, p] of shown.entries()) {
      const grouped = filter === "stage" || filter === "guest";
      const k = grouped ? p.sessionId : String(p.hour);
      const sec = m.get(k) ?? {
        id: grouped ? `rombongan-${p.sessionId}` : `jam-${p.hour}`,
        title: grouped ? (p.group ?? "") : hh(p.hour),
        sub: grouped ? p.time : "",
        idx: [],
      };
      sec.idx.push(i);
      m.set(k, sec);
    }
    return [...m.values()];
  }, [shown, filter]);
  // Photo Stage (#191, desain C8/D9): rombongan dikelompokkan per jam mulai; chip Jam lompat ke blok jam.
  const stageHours = useMemo(() => {
    if (filter !== "stage" && filter !== "guest") return [];
    const m = new Map<
      number,
      { id: string; title: string; idx: number[]; groups: typeof sections }
    >();
    for (const sec of sections) {
      const h = shown[sec.idx[0] ?? 0]?.hour ?? 0;
      const b = m.get(h) ?? { id: `jam-${h}`, title: hh(h), idx: [], groups: [] };
      b.groups.push(sec);
      b.idx.push(...sec.idx);
      m.set(h, b);
    }
    return [...m.values()];
  }, [filter, sections, shown]);
  const grouped = filter === "stage" || filter === "guest";
  /** Foto/Original/Animasi/Favorit: grid rata, jam = penyaring (bukan judul per jam; Rama: "dibagi per jam malah jelek"). */
  const flat = !grouped && filter !== "ucapan";
  const [hourF, setHourF] = useState<number | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: penyaring jam kembali ke Semua tiap ganti tab
  useEffect(() => setHourF(null), [filter]);
  const hourList = useMemo(() => {
    const m = new Map<number, number>();
    for (const p of shown) m.set(p.hour, (m.get(p.hour) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => a[0] - b[0]);
  }, [shown]);
  const flatIdx = shown.flatMap((p, i) => (hourF === null || p.hour === hourF ? [i] : []));
  const hours = filter === "guest" || filter === "ucapan" ? [] : grouped ? stageHours : sections;
  const [zipped, setZipped] = useState<Set<string>>(new Set());
  const favCount = photos.filter((p) => p.favorite).length;
  const chips = CHIPS.filter(([k]) =>
    k === "favorit"
      ? !readOnly
      : k === "stage"
        ? hasStage
        : k === "guest"
          ? photos.some((p) => p.source === "guest" && p.kind !== "audio")
          : k === "ucapan"
            ? photos.some((p) => p.kind === "audio")
            : (k === "strip" && !hasStage) ||
              photos.some((p) => p.source === "booth" && p.kind === k),
  );
  // Strip panjang (≤ 1:2) muat banyak kolom; polaroid/4R lebih lebar → kolom foto.
  // Tab Foto = kartu foto 3:2 per sesi; kolom strip sempit hanya kalau tab lain menampilkan cetakan panjang.
  const grid = GRID.photo;
  void stripRatio;
  // Slideshow (C1 "Putar Slideshow"): viewer maju sendiri tiap 4 dtk, berulang.
  useEffect(() => {
    if (!playing || open === null || !shown.length) return;
    const t = setTimeout(() => setOpen((open + 1) % shown.length), 4000);
    return () => clearTimeout(t);
  }, [playing, open, shown.length]);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > window.innerHeight);
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  // Daftar menyusut saat viewer terbuka (mis. batal favorit di filter Favorit): pindah ke foto terakhir, atau
  // tutup lewat history.back() supaya entri history viewer ikut hilang.
  useEffect(() => {
    if (open === null || open < shown.length) return;
    if (shown.length) setOpen(shown.length - 1);
    else {
      history.back();
      setOpen(null);
      setPlaying(false);
    }
  }, [open, shown.length]);
  // Jam yang sedang terlihat → chip Jam disorot (bagian teratas yang masih tampil di bawah toolbar).
  const [activeHour, setActiveHour] = useState<number | null>(null);
  useEffect(() => {
    const els = hours
      .map((h) => document.getElementById(h.id))
      .filter((e): e is HTMLElement => !!e);
    if (!els.length) return;
    const obs = new IntersectionObserver(
      (entries) => {
        const top = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (top) setActiveHour(Number(top.target.id.slice(4)));
      },
      { rootMargin: "-140px 0px -55% 0px" },
    );
    for (const el of els) obs.observe(el);
    return () => obs.disconnect();
  }, [hours]);
  const cur = open !== null ? shown[open] : undefined;
  const act =
    "flex h-12 min-w-0 flex-1 flex-col items-center justify-center leading-tight md:flex-row md:gap-1.5";

  const toggleFav = async (p: GalleryPhoto) => {
    const res = await fetch(`/api/g/${token}/favorites`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ assetId: p.id }),
    });
    if (!res.ok) return;
    const { favorite } = (await res.json()) as { favorite: boolean };
    setPhotos((all) => all.map((x) => (x.id === p.id ? { ...x, favorite } : x)));
  };
  const share = async (p: GalleryPhoto) => {
    try {
      // no-store: cache <img> tanpa header CORS membuat fetch gagal → jatuh ke unduhan (sama dengan #297 di /s).
      const blob = await (await fetch(p.full, { cache: "no-store" })).blob();
      const file = new File([blob], `tetra-${p.sessionId}.${ext(p)}`, {
        type: p.kind === "animation" ? "image/gif" : "image/jpeg",
      });
      if (navigator.canShare?.({ files: [file] }))
        return void (await navigator.share({ files: [file] }));
    } catch {}
    await download(p);
  };

  /** Favorit · Download · Bagikan untuk foto yang sedang dibuka di penampil. */
  const viewerActions = (cur: GalleryPhoto) => (
    <div className="flex overflow-hidden rounded-full bg-surface text-[13px] font-medium text-graphite md:mx-auto md:w-[420px]">
      {!readOnly && (
        <button
          type="button"
          onClick={() => toggleFav(cur)}
          className={`${act} border-r border-hairline ${cur.favorite ? "bg-blush-soft text-blush-deep" : ""}`}
        >
          <span>{cur.favorite ? "♥" : "♡"}</span> <span>Favorit</span>
        </button>
      )}
      <button type="button" onClick={() => download(cur)} className={act}>
        <span>↓</span> <span>Download</span>
      </button>
      <button
        type="button"
        onClick={() => share(cur)}
        className={`${act} border-l border-hairline`}
      >
        <span>↗</span> <span>Bagikan</span>
      </button>
    </div>
  );

  const btn =
    "pressable flex h-11 flex-none items-center gap-2 rounded-full px-4 text-[14px] sm:px-5 font-medium whitespace-nowrap no-underline";
  // Dirender dua kali (HP: di atas toolbar, tidak lengket; laptop: di dalam toolbar lengket).
  const actions = (cls: string) => (
    <div className={`items-center gap-2 ${cls}`}>
      <span className="mr-auto text-[13px] whitespace-nowrap text-graphite-2 tabular-nums lg:mr-1">
        {shown.length.toLocaleString("id-ID")} foto
      </span>
      {shown.length > 0 && filter !== "ucapan" && (
        <button
          type="button"
          onClick={() => {
            setPlaying(true);
            setOpen(0);
          }}
          aria-label="Putar Slideshow"
          className={`${btn} bg-graphite text-[#f6f7f3]`}
        >
          <Play size={14} strokeWidth={0} fill="currentColor" aria-hidden />
          <span>
            <span className="hidden sm:inline">Putar </span>Slideshow
          </span>
        </button>
      )}
      {!readOnly && filter !== "animation" && filter !== "ucapan" && shown.length > 0 && !q && (
        <a
          href={`/api/g/${token}/zip?kind=${filter}`}
          className={`${btn} bg-surface shadow-[inset_0_0_0_1.5px_var(--hairline)]`}
        >
          <Download size={16} strokeWidth={2} aria-hidden />
          {filter === "stage"
            ? "Unduh semua Photo Stage"
            : filter === "guest"
              ? "Unduh Snapbook"
              : filter === "favorit"
                ? `Unduh favorit (${favCount})`
                : "Download Semua"}
        </a>
      )}
    </div>
  );

  const groupSection = ({ id, title, sub, idx }: (typeof sections)[number]) => (
    <section key={id} id={id} className="flex scroll-mt-32 flex-col gap-3 md:scroll-mt-20">
      {title && (
        <div className="flex items-center gap-3">
          <h2 className="text-lg font-semibold tracking-[-0.02em] md:text-[22px]">{title}</h2>
          {sub && <span className="text-xs text-graphite-2 tabular-nums">{sub}</span>}
          <span className="flex-1 border-t border-hairline" />
          <span className="text-xs text-graphite-2 tabular-nums">{idx.length} foto</span>
          {grouped && !readOnly && (
            <a
              href={`/api/g/${token}/zip?kind=${filter}&session=${id.slice(10)}`}
              onClick={() => setZipped((z) => new Set(z).add(id))}
              className={`${btn} h-9 ${zipped.has(id) ? "bg-sage" : "bg-surface shadow-[inset_0_0_0_1.5px_var(--hairline)]"}`}
            >
              {zipped.has(id)
                ? "Diunduh ✓"
                : filter === "guest"
                  ? "Unduh foto tamu"
                  : "Unduh rombongan"}
            </a>
          )}
        </div>
      )}
      <div className={`grid items-start gap-3 md:gap-4 ${grid.cols}`}>
        {idx.map((i) => {
          const p = shown[i];
          if (!p) return null;
          const items = filter === "strip" ? bySession.get(p.sessionId) : undefined;
          if (items) {
            const cover = items.find((x) => x.kind === "original") ?? p;
            const n = items.filter((x) => x.kind === "original").length || items.length;
            return (
              <button
                key={p.id}
                type="button"
                data-testid="gallery-photo"
                aria-label={`Sesi ${p.time}`}
                onClick={() => setSess({ items, i: 0 })}
                className="group flex flex-col rounded-[22px] bg-surface px-2 pt-2 text-left shadow-soft transition-[transform,box-shadow] duration-200 active:scale-[0.98] motion-reduce:transition-none [@media(hover:hover)]:hover:-translate-y-0.5 [@media(hover:hover)]:hover:shadow-float"
              >
                <span className="block aspect-[3/2] w-full overflow-hidden rounded-[16px] bg-press">
                  <img
                    onError={resign}
                    src={cover.thumb}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    className={`size-full transition-transform duration-500 ease-out motion-reduce:transition-none [@media(hover:hover)]:group-hover:scale-[1.03] ${cover.kind === "original" ? "object-cover" : "bg-print object-contain"}`}
                  />
                </span>
                <span className="flex h-11 items-center justify-between px-1.5">
                  <span className="text-[16px] font-semibold tabular-nums">{p.time}</span>
                  <span className="flex items-center gap-1 text-[13px] text-graphite-2">
                    <Images size={14} strokeWidth={2} />
                    {n} foto
                  </span>
                </span>
              </button>
            );
          }
          const w = p.kind === "original" || p.kind === "strip";
          // Kotak = bentuk asli gambar (dulu dipaksa 1:3 untuk semua strip, polaroid jadi kecil di kotak abu).
          const ar = ratio[p.id] ?? (p.kind === "strip" ? stripRatio : 3 / 2);
          return (
            <button
              key={p.id}
              type="button"
              data-testid="gallery-photo"
              aria-label={`Foto ${i + 1} dari ${shown.length}`}
              onClick={() => setOpen(i)}
              className="group relative flex flex-col overflow-hidden rounded-[22px] bg-surface px-2 pt-2 text-left shadow-soft transition-transform hover:-translate-y-0.5 focus-visible:outline-[2.5px] focus-visible:outline-offset-2 focus-visible:outline-sage-deep active:scale-[0.98] motion-reduce:transition-none"
            >
              <span
                className="block w-full overflow-hidden rounded-[16px] bg-press"
                style={{ aspectRatio: String(ar) }}
              >
                {/* Grid selalu gambar kecil (thumb 960 px, ±170 KB). Dulu srcSet menganggap thumb 160 px sehingga HP
                    memilih strip_web 3600 px (±2 MB per kotak, ±85 MB satu layar galeri, audit 27 Nov). */}
                <img
                  onError={resign}
                  src={w ? p.thumb : p.full}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  onLoad={(e) => {
                    const { naturalWidth: nw, naturalHeight: nh } = e.currentTarget;
                    if (nw && nh && Math.abs(nw / nh - ar) > 0.02)
                      setRatio((r) => ({ ...r, [p.id]: nw / nh }));
                  }}
                  className="size-full object-contain"
                />
              </span>
              <span className="flex h-11 items-center justify-between px-1.5">
                <span className="text-[16px] font-semibold tabular-nums">{p.time}</span>
                <span className="text-[13px] text-graphite-2 tabular-nums">#{i + 1}</span>
              </span>
              {p.favorite && (
                <span className="absolute top-3.5 right-3.5 grid size-7 place-items-center rounded-full bg-surface text-xs text-blush-deep shadow-soft">
                  ♥
                </span>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );

  return (
    <>
      {actions("flex lg:hidden")}
      <div className="sticky top-0 z-20 -mx-3.5 flex flex-col gap-2.5 border-b border-hairline bg-canvas/95 px-3.5 py-3 md:-mx-12 md:flex-row md:flex-wrap md:items-center md:gap-x-4 md:gap-y-3 md:px-12">
        <div className="-mx-3.5 overflow-x-auto px-3.5 [scrollbar-width:none] md:mx-0 md:flex-none md:px-0">
          <div className="flex w-max gap-1 rounded-full bg-press p-1">
            {chips.map(([k, t]) => (
              <button
                key={k}
                type="button"
                aria-pressed={filter === k}
                onClick={() => setFilter(k)}
                className={`flex h-10 flex-none items-center rounded-full px-4 text-[14px] font-medium whitespace-nowrap transition-transform active:scale-[0.97] ${filter === k ? "bg-surface text-graphite shadow-soft" : "text-graphite-2"}`}
              >
                {k === "favorit" && (
                  <Heart
                    size={14}
                    strokeWidth={0}
                    fill="currentColor"
                    className="mr-1.5 text-blush-deep"
                    aria-hidden
                  />
                )}
                {k === "favorit" ? `${t} (${favCount})` : t}
                {(k === "stage" || k === "guest" || k === "ucapan") && (
                  <span className="ml-1.5 text-[12px] font-normal text-graphite-2/70 tabular-nums">
                    {k === "stage"
                      ? new Set(photos.filter((p) => p.source === k).map((p) => p.sessionId)).size
                      : photos
                          .filter((p) =>
                            k === "ucapan"
                              ? p.kind === "audio"
                              : p.source === "guest" && p.kind === "original",
                          )
                          .length.toLocaleString("id-ID")}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
        {grouped && (
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={
              filter === "guest" ? "Cari nama tamu" : "Cari nama grup, mis. Keluarga Bpk. Hadi"
            }
            aria-label={filter === "guest" ? "Cari nama tamu" : "Cari nama grup"}
            className="h-11 min-w-0 rounded-full bg-surface px-5 text-[14px] shadow-[inset_0_0_0_1.5px_var(--hairline)] outline-none focus:shadow-[inset_0_0_0_1.5px_var(--sage-deep)] md:w-80"
          />
        )}
        {!flat && hours.length > 1 && (
          // min-w 240: kalau toolbar penuh (tab Photo Stage: cari + "Unduh semua Photo Stage"), baris jam turun ke
          // baris baru, bukan terjepit sampai label "Jam" terpotong (Rama 4 Des).
          <nav
            aria-label="Lompat ke jam"
            className="-mx-3.5 flex items-center gap-1.5 overflow-x-auto px-3.5 [scrollbar-width:none] md:mx-0 md:min-w-[240px] md:flex-1 md:pl-2"
          >
            <span className="mr-1 flex-none text-xs font-medium text-graphite-2">Jam</span>
            {hours.map((h) => {
              const hour = Number(h.id.slice(4));
              return (
                <button
                  key={h.id}
                  type="button"
                  onClick={() =>
                    document
                      .getElementById(h.id)
                      ?.scrollIntoView({ behavior: "smooth", block: "start" })
                  }
                  aria-current={activeHour === hour ? "true" : undefined}
                  className={`flex h-10 flex-none items-center gap-1.5 rounded-full px-4 text-[14px] font-medium tabular-nums ${activeHour === hour ? "bg-sage" : "bg-surface shadow-[inset_0_0_0_1.5px_var(--hairline)]"}`}
                >
                  {h.title}
                  <span className="text-[12px] font-normal text-graphite-2">{h.idx.length}</span>
                </button>
              );
            })}
          </nav>
        )}
        {actions("hidden lg:order-2 lg:ml-auto lg:flex")}
      </div>

      {flat && hourList.length > 1 && (
        <HourTabs hours={hourList} total={shown.length} value={hourF} onChange={setHourF} />
      )}

      {filter === "ucapan" ? (
        <VoiceList items={shown} onDownload={download} />
      ) : filter === "guest" ? (
        <GuestRows shown={shown} all={photos} token={token} readOnly={readOnly} onOpen={setOpen} />
      ) : grouped ? (
        stageHours.map((h) => (
          <section
            key={h.id}
            id={h.id}
            className="flex scroll-mt-32 flex-col gap-5 md:scroll-mt-20"
          >
            <div className="flex items-center gap-2.5">
              <span className="rounded-full bg-sage-2 px-3 py-1 text-[13px] font-semibold">
                {h.title} – {hh((Number(h.id.slice(4)) + 1) % 24)}
              </span>
              <span className="font-mono text-xs text-graphite-2">{h.groups.length} rombongan</span>
            </div>
            {h.groups.map((g) => groupSection(g))}
          </section>
        ))
      ) : (
        groupSection({ id: "semua", title: "", sub: "", idx: flatIdx })
      )}
      {grouped && q.trim() && !shown.length && (
        <div className="rounded-[24px] bg-surface p-5 text-center shadow-soft">
          <p className="text-base font-semibold">“{q.trim()}” belum ketemu</p>
          <p className="mt-1 text-sm text-graphite-2">
            Rombongan tanpa nama tercatat sebagai “Tamu · jam”. Coba cari jamnya, mis. 19.42.
          </p>
        </div>
      )}
      {!shown.length && (
        <p className="py-10 text-center text-sm text-graphite-2">Belum ada foto di sini.</p>
      )}

      {scrolled && open === null && (
        <button
          type="button"
          aria-label="Kembali ke atas"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          className="pressable fixed right-4 bottom-[max(16px,env(safe-area-inset-bottom))] z-30 flex size-12 items-center justify-center rounded-full bg-surface text-xl shadow-over"
        >
          ↑
        </button>
      )}

      {sess && (
        <PhotoViewer
          items={sess.items.map((p) => ({
            src: p.full,
            thumb: p.kind === "animation" ? p.full : p.thumb,
          }))}
          index={sess.i}
          onIndex={(i) => setSess({ ...sess, i })}
          onClose={() => setSess(null)}
        >
          {sess.items[sess.i] &&
            viewerActions(
              photos.find((x) => x.id === sess.items[sess.i]?.id) ??
                (sess.items[sess.i] as GalleryPhoto),
            )}
        </PhotoViewer>
      )}

      {cur && open !== null && (
        <PhotoViewer
          items={shown.map((p) => ({
            src: p.full,
            thumb: p.kind === "animation" ? p.full : p.thumb,
          }))}
          index={open}
          onIndex={setOpen}
          onClose={() => {
            setOpen(null);
            setPlaying(false);
          }}
        >
          {viewerActions(cur)}
        </PhotoViewer>
      )}
    </>
  );
}
