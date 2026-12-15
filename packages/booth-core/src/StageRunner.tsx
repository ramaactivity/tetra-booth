import {
  DEFAULT_STAGE_PRESET,
  newSessionId,
  PHOTO_FILTERS,
  printPaper,
  STAGE_GAP,
  STAGE_MAX_SHOTS,
  type StagePreset,
  StagePresetSchema,
  stagePresetCss,
} from "@tetra/shared";
import { Camera, Check, ChevronDown, EyeOff, Printer, Search } from "lucide-react";
import type { ReactNode } from "react";
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { renderEvent } from "./compose";
import { copy } from "./copy";
import { useCrewKeys } from "./crew/CrewEntry";
import { errText } from "./errors";
import type { BoothEvent } from "./event";
import { ORIGINAL_LONG_SIDE, THUMB_LONG_SIDE } from "./finalize";
import { lutKey, parseCube, storedLut } from "./lut";
import { usePlatform } from "./PlatformContext";
import type { PrinterAlert, SessionAsset, StageRemote, StageStatus } from "./platform";
import { toneForPrint } from "./printTone";
import { StageColor } from "./StageColor";
import { printChoices, StageSetup } from "./StageSetup";
import {
  activeGroup,
  groupLabel,
  groupNo,
  initialStage,
  STAGE_ARCH,
  STAGE_SERIF,
  type StageGroup,
  type StagePrintChoice,
  type StageShot,
  stageDesigns,
  stagePrintLayout,
  stageReducer,
  tvState,
} from "./stage";
import { archImage, renderJpeg, stageCanvas } from "./stageImage";
import { QrCode } from "./ui";

const t = copy.stage;
// ponytail: preset & jeda disimpan per laptop (localStorage); pindah ke pengaturan event cloud di S4.
const presetKey = (eventId: string) => `tetra.stage.preset.${eventId}`;
const GAP_KEY = "tetra.stage.gap";
/** Hitung mundur sebelum Jepret dari laptop (#275): 0 = instan. Fotografer ikut berteriak ke tamu. */
const COUNTDOWN_KEY = "tetra.stage.countdown";
const COUNTDOWNS = [0, 3, 4, 5] as const;
const loadCountdown = () => {
  try {
    const n = Number(localStorage.getItem(COUNTDOWN_KEY));
    return (COUNTDOWNS as readonly number[]).includes(n) ? n : 0;
  } catch {
    return 0;
  }
};
const loadPreset = (eventId: string): StagePreset => {
  try {
    return StagePresetSchema.parse(JSON.parse(localStorage.getItem(presetKey(eventId)) ?? "{}"));
  } catch {
    return DEFAULT_STAGE_PRESET;
  }
};
/** Pisah otomatis: setelan laptop ini, kalau belum pernah diatur = bawaan event dari admin (#192). */
const loadGap = (fallback: number): number | null => {
  const v = localStorage.getItem(GAP_KEY);
  if (v === "off") return null;
  const n = Number(v);
  return v !== null && n >= STAGE_GAP.min && n <= STAGE_GAP.max ? n : fallback;
};
const iso = (ms: number) => new Date(ms).toISOString();

type SaveState = "saving" | "saved" | "failed";
type PrintState = { st: "printing" | "done" | "failed"; n: number };
const hms = (ms: number) =>
  new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit" })
    .format(ms)
    .replaceAll(":", ".");
const hm = (ms: number) =>
  new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit" }).format(ms);

/** Keycap kecil (⏎ Enter, Spasi, Tab). */
const Key = ({ children, big }: { children: ReactNode; big?: boolean }) => (
  <span
    className={`rounded-full bg-press px-3.5 py-0.5 font-medium text-graphite tabular-nums ${big ? "text-xl" : "text-lg"}`}
  >
    {children}
  </span>
);

/**
 * Layar operator Photo Stage (#178, docs/PLAN-PHOTO-STAGE.md §5): jepretan rana fotografer masuk otomatis,
 * dikelompokkan per rombongan (`stageReducer`), rombongan yang ditutup diproses (warna preset, 2400 px + thumb)
 * lalu jadi sesi `source: stage` di antrean upload yang sama dengan booth. Tampilan final #186
 * (docs/design/photo-stage, A2–A3): status bar, banner masalah, kartu rombongan aktif, baki jeda, daftar, riwayat.
 */
export function StageRunner({
  event,
  guestBaseUrl,
  onCrew,
  onRefresh,
}: {
  event: BoothEvent;
  guestBaseUrl: string;
  /** Sama dengan mode Event/Photobox: tombol Backstage + Ctrl+Shift+M; Ctrl+Shift+Q = tutup aplikasi lewat PIN. */
  onCrew: (intent?: "exit") => void;
  /** Tarik bundle event terbaru dari cloud + muat ulang (desain cetak baru dari admin, 17 Okt). */
  onRefresh?: (() => Promise<void>) | undefined;
}) {
  const p = usePlatform();
  const stage = p.stage;
  useCrewKeys(onCrew);
  const [s, dispatch] = useReducer(stageReducer, null, () =>
    initialStage(loadGap(event.settings.stageGapSec)),
  );
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [saves, setSaves] = useState<Record<string, SaveState>>({});
  const [preset, setPreset] = useState(() => loadPreset(event.id));
  const [colorOpen, setColorOpen] = useState(false);
  const [retry, setRetry] = useState(0);
  const [prints, setPrints] = useState<Record<string, PrintState>>({});
  // Desain cetak (#274) per event di laptop ini; printer/pusat dari peringatan printer yang sama dengan booth.
  const printKey = `tetra.stage.print.${event.id}`;
  const [printChoice, setPrintChoiceRaw] = useState<StagePrintChoice>(() => {
    try {
      return (localStorage.getItem(printKey) as StagePrintChoice | null) ?? "auto";
    } catch {
      return "auto";
    }
  });
  const setPrintChoice = (c: StagePrintChoice) => {
    setPrintChoiceRaw(c);
    try {
      localStorage.setItem(printKey, c);
    } catch {}
  };
  const [printer, setPrinter] = useState<PrinterAlert>(null);
  useEffect(() => {
    p.crew.printerAlert().then(setPrinter, () => {});
    return p.crew.onPrinterAlert(setPrinter);
  }, [p]);
  const [toast, setToast] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  const [openHist, setOpenHist] = useState<string | null>(null);
  const [sel, setSel] = useState<number[]>([]);
  // Cari di Riwayat (permintaan owner 15 Okt): nama atau "#12"; "/" memfokuskan.
  const [histQ, setHistQ] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const [designOpen, setDesignOpen] = useState(false);
  const [status, setStatus] = useState<StageStatus | null | undefined>(undefined);
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const say = useCallback((m: string) => {
    clearTimeout(toastTimer.current);
    setToast(m);
    toastTimer.current = setTimeout(() => setToast(null), 2200);
  }, []);
  const sRef = useRef(s);
  sRef.current = s;
  // Wizard persiapan (#188): sekali per event di laptop ini; jepretan selama wizard = foto tes.
  const readyKey = `tetra.stage.ready.${event.id}`;
  const [setupOpen, setSetupOpen] = useState(() => {
    try {
      return !localStorage.getItem(readyKey);
    } catch {
      return true;
    }
  });
  // Persiapan dibuka ulang dari layar operator (17 Okt): mulai di langkah Cetak, dan jepretan tetap masuk rombongan
  // (acara sudah jalan, foto tamu tidak boleh jadi foto tes).
  const [reopened, setReopened] = useState(false);
  const setupRef = useRef(setupOpen);
  const testRef = useRef(setupOpen);
  const nameRef = useRef<HTMLInputElement>(null);
  // Ketikan mentah: reducer men-trim tiap ketukan, jadi spasi yang baru diketik hilang ("KeluargaBesar").
  const [nameDraft, setNameDraft] = useState("");
  setupRef.current = setupOpen;
  testRef.current = setupOpen && !reopened;
  const [testShot, setTestShot] = useState<StageShot>();
  const [tvTest, setTvTest] = useState(false);
  const [shooting, setShooting] = useState(false);
  const [helperOpen, setHelperOpen] = useState(false);
  const presetRef = useRef(preset);
  presetRef.current = preset;
  const [lut, setLut] = useState(() => storedLut(lutKey(event.id)));
  const [lutError, setLutError] = useState<string | null>(null);
  const lutRef = useRef(lut);
  lutRef.current = lut;
  const started = useRef(new Map<string, Promise<void>>());
  const busy = useRef(new Set<string>());

  // Pratinjau 480 px dengan LUT (#184); filter preset dipasang lewat CSS supaya slider langsung terlihat.
  const makeThumb = useCallback(
    (path: string) =>
      void p.storage
        .readFile(path)
        .then((b) => renderJpeg(b, 480, "none", 0.8, lutRef.current?.lut ?? null))
        .then((j) =>
          setThumbs((x) => {
            if (x[path]) URL.revokeObjectURL(x[path]);
            return { ...x, [path]: URL.createObjectURL(new Blob([j], { type: "image/jpeg" })) };
          }),
        )
        .catch((e: unknown) => console.warn(`[stage] pratinjau gagal: ${errText(e)}`)),
    [p],
  );
  // LUT berganti → pratinjau yang tampil (rombongan aktif + foto tes terakhir) dirender ulang.
  const lutAt = lut?.at ?? 0;
  const thumbPaths = useRef<string[]>([]);
  thumbPaths.current = Object.keys(thumbs);
  // biome-ignore lint/correctness/useExhaustiveDependencies: dipicu pergantian LUT saja
  useEffect(() => {
    for (const path of thumbPaths.current.slice(-40)) makeThumb(path);
  }, [lutAt, makeThumb]);

  // Dengar rana fotografer selama layar ini terbuka.
  useEffect(() => {
    if (!stage) return;
    stage
      .listen(true)
      .catch((e: unknown) => console.error(`[stage] dengar rana gagal: ${errText(e)}`));
    const off = stage.onShot((sh) => {
      if (testRef.current) setTestShot({ ...sh, at: Date.now() });
      else dispatch({ type: "SHOT", shot: { ...sh, at: Date.now() }, id: newSessionId() });
      makeThumb(sh.path);
    });
    return () => {
      off();
      void stage.listen(false).catch(() => {});
    };
  }, [stage, makeThumb]);

  // Detik berjalan: pisah otomatis (toast saat rombongan ditutup karena jeda) dan teks "… dtk lalu".
  useEffect(() => {
    const id = setInterval(() => {
      const at = Date.now();
      const st = sRef.current;
      const a = activeGroup(st);
      if (
        a?.shots.length &&
        st.gapSec !== null &&
        st.lastShotAt !== null &&
        at - st.lastShotAt > st.gapSec * 1000
      )
        say(t.toastAutoClosed(st.gapSec, a.no));
      dispatch({ type: "TICK", now: at });
      setNow(at);
    }, 1000);
    return () => clearInterval(id);
  }, [say]);

  // Rombongan dengan foto pertama → sesi tercatat (nama grup ikut).
  useEffect(() => {
    for (const g of s.groups) {
      if (!g.shots.length || started.current.has(g.id)) continue;
      started.current.set(
        g.id,
        p.db.sessionStarted({
          id: g.id,
          eventId: event.id,
          layoutVersionId: "stage",
          startedAt: iso(g.startedAt),
          source: "stage",
          groupName: g.name,
        }),
      );
    }
  }, [s.groups, p, event.id]);

  // Foto diproses & diunggah begitu masuk (#202): QR rombongan bisa dipakai beberapa detik setelah jepretan, foto
  // berikutnya menyusul ke sesi yang sama (`stage.append`). Sebelumnya baru diproses saat rombongan ditutup.
  const done = useRef(new Map<string, number>());
  const complete = useCallback(
    async (g: StageGroup) => {
      busy.current.add(g.id);
      setSaves((x) => ({ ...x, [g.id]: "saving" }));
      try {
        await started.current.get(g.id);
        const from = done.current.get(g.id) ?? 0;
        const dir = await p.storage.sessionDir(g.id);
        const css = stagePresetCss(presetRef.current);
        const assets: SessionAsset[] = [];
        for (const [k, shot] of g.shots.slice(from).entries()) {
          const raw = await p.storage.readFile(shot.path);
          const idx = from + k + 1;
          for (const [kind, max, q] of [
            ["original", ORIGINAL_LONG_SIDE, 0.92],
            ["thumb_original", THUMB_LONG_SIDE, 0.85],
          ] as const) {
            const bytes = await renderJpeg(raw, max, css, q, lutRef.current?.lut ?? null);
            const path = `${dir}/out/${kind}_${idx}.jpg`;
            await p.storage.writeFile(path, bytes);
            assets.push({ kind, idx, path, bytes: bytes.length });
          }
        }
        if (from === 0)
          await p.db.sessionCompleted({
            id: g.id,
            completedAt: iso(Date.now()),
            photoCount: g.shots.length,
            retakeCount: 0,
            printCount: 0,
            assets,
          });
        else await stage?.append(g.id, g.shots.length, assets);
        done.current.set(g.id, g.shots.length);
        setSaves((x) => ({ ...x, [g.id]: "saved" }));
        busy.current.delete(g.id);
        // Foto yang masuk selama diproses ikut di putaran berikutnya.
        setRetry((n) => n + 1);
      } catch (e) {
        console.error(`[stage] rombongan ${g.no} gagal disimpan: ${errText(e)}`);
        setSaves((x) => ({ ...x, [g.id]: "failed" }));
        busy.current.delete(g.id);
        setTimeout(() => setRetry((n) => n + 1), 5000);
      }
    },
    [p, stage],
  );

  // Rombongan yang punya foto belum diproses (aktif maupun ditutup, hasil Pisah/Gabung) → proses & antre upload.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `retry` memicu putaran berikutnya / percobaan ulang
  useEffect(() => {
    for (const g of s.groups)
      if (!g.merged && !busy.current.has(g.id) && (done.current.get(g.id) ?? 0) < g.shots.length)
        void complete(g);
  }, [s.groups, complete, retry]);

  // Nama berikutnya untuk HP helper (#206); kunci string supaya publish TV tidak jalan tiap render.
  const nextKey = event.settings.stageGroups
    .filter((n) => !s.groups.some((g) => g.name?.toLowerCase() === n.toLowerCase()))
    .slice(0, 8)
    .join("\n");
  // Layar TV (#179): keadaan rombongan dikirim tiap berubah; status sambungan TV untuk operator.
  const [tvOn, setTvOn] = useState(false);
  useEffect(() => {
    const tv = stage?.tv;
    if (!tv) return;
    void tv.connected().then(setTvOn, () => {});
    return tv.onConnected(setTvOn);
  }, [stage]);
  useEffect(() => {
    stage?.tv.publish(
      tvState(s, {
        eventName: event.name,
        tagline: event.tagline,
        date: event.date,
        galleryUrl: event.slug && event.publicGallery ? `${guestBaseUrl}/l/${event.slug}` : null,
        guestBaseUrl,
        filter: stagePresetCss(preset),
        activeSec: event.settings.stageTvSec,
        lut: lut ? { key: lutKey(event.id), at: lut.at } : null,
        test: setupOpen && tvTest,
        next: nextKey ? nextKey.split("\n") : [],
        printDesigns: printChoices(stageDesigns(event)).map(([id, name, info]) => ({
          id,
          name,
          info,
        })),
        printChoice,
        prints: Object.fromEntries(Object.entries(prints).map(([k, v]) => [k, v.st])),
      }),
    );
  }, [nextKey, printChoice, prints, event, s, preset, lut, stage, guestBaseUrl, setupOpen, tvTest]);

  const newGroup = useCallback(() => {
    const a = activeGroup(sRef.current);
    if (a && !a.shots.length) return say(t.toastEmpty(a.no));
    dispatch({ type: "NEW_GROUP", id: newSessionId(), now: Date.now() });
    if (a) say(t.toastOpened(sRef.current.nextNo, a.no));
  }, [say]);
  const togglePause = useCallback(
    () => dispatch({ type: s.paused ? "RESUME" : "PAUSE" }),
    [s.paused],
  );
  const rename = (g: StageGroup, name: string) => {
    dispatch({ type: "RENAME", id: g.id, name });
    if (started.current.has(g.id))
      void started.current
        .get(g.id)
        ?.then(() => stage?.rename(g.id, name.trim() || null))
        .catch((e: unknown) => console.warn(`[stage] ganti nama gagal: ${errText(e)}`));
  };
  // Cetak instan (#183, #274): satu foto mengisi semua slot desain pilihan, warna preset, lewat antrean print yang
  // sama dengan booth (printer laptop ini atau laptop printer pusat #261). `g` kosong = tes cetak wizard.
  const printShot = async (
    g: StageGroup | null,
    sh: StageShot,
    choice: StagePrintChoice = printChoice,
  ) => {
    if (prints[sh.path]?.st === "printing") return;
    const n = prints[sh.path]?.n ?? 0;
    setPrints((x) => ({ ...x, [sh.path]: { st: "printing", n } }));
    try {
      const bmp = await createImageBitmap(new Blob([await p.storage.readFile(sh.path)]));
      try {
        const photo = stageCanvas(bmp, ORIGINAL_LONG_SIDE, "none", lutRef.current?.lut ?? null);
        const layout = stagePrintLayout(event, bmp, choice);
        const ov = layout.overlay;
        // Frame bawaan "Lengkung" (#194): lengkung putih + font serif khusus cetakan.
        const frame =
          ov?.assetId === STAGE_ARCH
            ? {
                images: {
                  ...event.render?.images,
                  [STAGE_ARCH]: await archImage(ov.w ?? 0, ov.h ?? 0),
                },
                fonts: { ...event.render?.fonts, [STAGE_SERIF]: "Cormorant Garamond" },
              }
            : event.render;
        if (frame !== event.render) await document.fonts.load('96px "Cormorant Garamond"');
        const { sheet } = await renderEvent(
          { ...event, layout, ...(frame && { render: frame }) },
          layout.slots.map(() => photo),
          stagePresetCss(presetRef.current),
          g ? `${guestBaseUrl}/s/${g.id}` : undefined,
        );
        const blob = await toneForPrint(sheet).convertToBlob({ type: "image/jpeg", quality: 0.92 });
        const stamp = Date.now().toString(36);
        // Tes cetak wizard: folder sesi sendiri (id sesi sah), file `test_*` supaya tidak dikira cetakan rombongan.
        const sid = g?.id ?? newSessionId();
        const path = `${await p.storage.sessionDir(sid)}/out/${g ? "print" : "test"}_${stamp}.jpg`;
        await p.storage.writeFile(path, new Uint8Array(await blob.arrayBuffer()));
        await p.printer.submit({
          jobId: `${sid}-s${stamp}`,
          path,
          copies: 1,
          paper: printPaper(layout.paper),
        });
      } finally {
        bmp.close();
      }
      setPrints((x) => ({ ...x, [sh.path]: { st: "done", n: n + 1 } }));
    } catch (e) {
      console.error(`[stage] cetak gagal: ${errText(e)}`);
      setPrints((x) => ({ ...x, [sh.path]: { st: "failed", n } }));
    }
  };
  // Jepret dari laptop (#201): Canon lewat Camera Service, hasilnya masuk seperti jepretan rana fotografer.
  const shoot = useCallback(async () => {
    if (shooting) return;
    setShooting(true);
    try {
      const a = activeGroup(sRef.current);
      const r = await p.camera.capture({
        sessionId: a?.id ?? newSessionId(),
        index: (a?.shots.length ?? 0) + 1,
      });
      const shot = { path: r.path, width: r.width, height: r.height, at: Date.now() };
      if (testRef.current) setTestShot(shot);
      else dispatch({ type: "SHOT", shot, id: newSessionId() });
      makeThumb(r.path);
    } catch (e) {
      say(errText(e));
    } finally {
      setShooting(false);
    }
  }, [shooting, p, makeThumb, say]);
  const shootRef = useRef(shoot);
  shootRef.current = shoot;
  // Hitung mundur (#275): angka besar di layar operator, Esc / ketuk = batal; foto tes wizard tetap instan.
  const [countdown, setCountdownRaw] = useState(loadCountdown);
  const nextCountdown = () => {
    const n = COUNTDOWNS[(COUNTDOWNS.indexOf(countdown as 0) + 1) % COUNTDOWNS.length] ?? 0;
    setCountdownRaw(n);
    try {
      localStorage.setItem(COUNTDOWN_KEY, String(n));
    } catch {}
  };
  const [count, setCount] = useState<number | null>(null);
  const countTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const cancelCount = useCallback(() => {
    clearTimeout(countTimer.current);
    countTimer.current = undefined;
    setCount(null);
  }, []);
  const shootCounted = useCallback(() => {
    if (shooting || countTimer.current) return;
    if (!countdown) return void shootRef.current();
    let n = countdown;
    setCount(n);
    const tick = () => {
      n -= 1;
      if (n > 0) {
        setCount(n);
        countTimer.current = setTimeout(tick, 1000);
        return;
      }
      countTimer.current = undefined;
      setCount(null);
      void shootRef.current();
    };
    countTimer.current = setTimeout(tick, 1000);
  }, [shooting, countdown]);
  const shootCountedRef = useRef(shootCounted);
  shootCountedRef.current = shootCounted;
  useEffect(() => () => clearTimeout(countTimer.current), []);

  // Riwayat (#195): sembunyikan, pisah, gabung. Cloud diperbarui lewat metadata sesi (hiddenIdx) & aset baru.
  const sync = (g: StageGroup, hidden: number[]) =>
    void started.current
      .get(g.id)
      ?.then(() => stage?.hide(g.id, hidden))
      .catch((e: unknown) => console.warn(`[stage] sembunyikan gagal: ${errText(e)}`));
  const hidePhotos = (g: StageGroup) => {
    if (!sel.length) return say(t.toastPickHide);
    const allHidden = sel.every((i) => g.hidden?.includes(i));
    dispatch({ type: "HIDE", id: g.id, idx: sel, hidden: !allHidden });
    const h = new Set(g.hidden ?? []);
    for (const i of sel) allHidden ? h.delete(i) : h.add(i);
    sync(g, [...h]);
    setSel([]);
    say(allHidden ? t.toastShown : t.toastHidden(sel.length));
  };
  const splitPhotos = (g: StageGroup) => {
    if (!sel.length) return say(t.toastPickSplit);
    const visible = g.shots.filter((_, i) => !g.hidden?.includes(i + 1)).length;
    if (sel.filter((i) => !g.hidden?.includes(i)).length >= visible) return say(t.toastKeepOne);
    dispatch({ type: "SPLIT", id: g.id, idx: sel, newId: newSessionId(), now: Date.now() });
    sync(g, [...new Set([...(g.hidden ?? []), ...sel])]);
    const part = String.fromCharCode(98 + s.groups.filter((x) => x.no === g.no && x.part).length);
    say(t.toastSplit(sel.length, `${g.no}${part}`));
    setSel([]);
    setOpenHist(null);
  };
  const mergePhotos = (g: StageGroup, into: StageGroup) => {
    const moved = g.shots.filter((_, i) => !g.hidden?.includes(i + 1));
    if (into.shots.length + moved.length > STAGE_MAX_SHOTS) return say(t.toastTooMany);
    // Foto pindah ke rombongan lama lewat reducer; pemrosesan & unggahnya mengikuti jalur foto baru (#202).
    dispatch({ type: "MERGE", id: g.id, into: into.id });
    sync(
      g,
      g.shots.map((_, i) => i + 1),
    );
    setSel([]);
    setOpenHist(null);
    say(t.toastMerged(groupNo(g), groupNo(into)));
  };
  const setGap = (gapSec: number | null) => {
    localStorage.setItem(GAP_KEY, gapSec === null ? "off" : String(gapSec));
    dispatch({ type: "SET_GAP", gapSec });
  };
  const pickLut = async (f: File) => {
    try {
      if (f.size > 8e6) throw new Error(t.lutTooBig);
      const text = await f.text();
      try {
        parseCube(text);
      } catch {
        throw new Error(t.lutBroken);
      }
      const at = Date.now();
      try {
        localStorage.setItem(lutKey(event.id), JSON.stringify({ name: f.name, text, at }));
      } catch {
        throw new Error(t.lutTooBig);
      }
      setLut(storedLut(lutKey(event.id)));
      setLutError(null);
    } catch (e) {
      setLutError(errText(e));
    }
  };
  const removeLut = () => {
    localStorage.removeItem(lutKey(event.id));
    setLut(null);
  };
  const savePreset = (next: StagePreset) => {
    setPreset(next);
    localStorage.setItem(presetKey(event.id), JSON.stringify(next));
  };

  const cur = activeGroup(s);
  // Daftar grup dari klien/WO (#181): yang belum dipakai rombongan mana pun, urut rundown.
  const list = event.settings.stageGroups;
  const used = new Set(s.groups.flatMap((g) => (g.name ? [g.name.toLowerCase()] : [])));
  const next = list.filter((n) => !used.has(n.toLowerCase()));
  const pickName = (name: string) => {
    if (cur && (!cur.shots.length || !cur.name)) return rename(cur, name);
    const id = newSessionId();
    dispatch({ type: "NEW_GROUP", id, now: Date.now() });
    dispatch({ type: "RENAME", id, name });
  };
  // HP helper lewat WiFi (#206): ganti nama / pasang nama dari daftar, sama seperti operator mengetik.
  const remoteRef = useRef<(m: StageRemote) => void>(() => {});
  remoteRef.current = (m) => {
    if (m.kind === "pick") return pickName(m.name);
    const g = s.groups.find((x) => x.id === m.id);
    if (!g) return;
    if (m.kind === "rename") return rename(g, m.name);
    // Cetak dari galeri layar staf: desain pilihan di galeri (bukan pilihan operator).
    const sh = g.shots.find((x) => x.path === m.path);
    if (sh) void printShot(g, sh, m.choice as StagePrintChoice);
  };
  useEffect(() => stage?.onRemote?.((m) => remoteRef.current(m)), [stage]);
  const pickRef = useRef(pickName);
  pickRef.current = () => next[0] && pickName(next[0]);

  // Keyboard (#186): ⏎ rombongan baru, Spasi jeda/lanjut, Tab isi nama dari daftar (juga di isian), Esc tutup.
  // N = ketik nama grup tanpa mouse: kursor Windows bisa "dicuri" tamu yang menyentuh monitor TV.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        cancelCount();
        setColorOpen(false);
        setOpenHist(null);
        setHelperOpen(false);
        setDesignOpen(false);
        return;
      }
      if (colorOpen || setupRef.current) return;
      if (e.key === "Tab" && e.target !== searchRef.current) {
        e.preventDefault();
        pickRef.current("");
        return;
      }
      if ((e.target as HTMLElement | null)?.tagName === "INPUT") return;
      if (e.key === "Enter") {
        e.preventDefault();
        newGroup();
      } else if (e.key === " ") {
        e.preventDefault();
        togglePause();
      } else if ((e.key === "n" || e.key === "N") && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        nameRef.current?.focus();
        nameRef.current?.select();
      } else if (e.key === "/") {
        e.preventDefault();
        searchRef.current?.focus();
      } else if ((e.key === "j" || e.key === "J") && canShootRef.current) {
        e.preventDefault();
        shootCountedRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [colorOpen, newGroup, togglePause, cancelCount]);

  // Status bar: kamera, internet, antrean upload rombongan (polling 3 dtk).
  const closed = s.groups.filter((g) => g.closedAt !== null && !g.merged).reverse();
  const idsKey = closed
    .slice(0, 12)
    .map((g) => g.id)
    .join(",");
  useEffect(() => {
    if (!stage) return;
    let live = true;
    const poll = () =>
      stage.status(idsKey ? idsKey.split(",") : []).then(
        (x) => live && setStatus(x),
        () => live && setStatus(null),
      );
    void poll();
    const id = setInterval(poll, 3000);
    return () => {
      live = false;
      clearInterval(id);
    };
  }, [stage, idsKey]);

  const cameraOk = status === undefined || !!status?.camera?.connected;
  // Folder pantau (merek lain lewat aplikasi tether) tidak bisa dipicu dari laptop.
  const canShoot = !!status?.camera?.connected && status.camera.model !== "Hot folder";
  const canShootRef = useRef(canShoot);
  canShootRef.current = canShoot;
  const model = status?.camera?.model === "Hot folder" ? "folder pantau" : status?.camera?.model;
  const online = status?.online ?? true;
  const queued = status?.pendingGroups ?? 0;
  const banner: [string, string, string] | null = !cameraOk
    ? ["bg-blush", ...(t.bannerCamera as [string, string])]
    : s.paused
      ? ["bg-blush-soft", ...(t.bannerPaused as [string, string])]
      : !tvOn
        ? ["bg-blush-soft", ...(t.bannerTv as [string, string])]
        : !online
          ? ["bg-sky", ...(t.bannerOffline(queued) as [string, string])]
          : null;
  const segments = [
    cameraOk
      ? { label: t.camera, sub: model ?? "", dot: "bg-green", bg: "bg-surface" }
      : { label: t.cameraLost, sub: "", dot: "bg-blush-deep", bg: "bg-blush" },
    tvOn
      ? { label: t.tv, sub: "", dot: "bg-green", bg: "bg-surface", id: "tv-status" }
      : { label: t.tvOff, sub: "", dot: "bg-cream", bg: "bg-blush-soft", id: "tv-status" },
    {
      label: t.upload,
      sub: queued ? t.queued(queued) : "",
      dot: online ? "bg-sage" : "bg-cream",
      bg: online ? "bg-surface" : "bg-blush-soft",
    },
    online
      ? { label: t.internet, sub: "", dot: "bg-green", bg: "bg-surface" }
      : { label: t.offline, sub: "", dot: "bg-cream", bg: "bg-blush-soft" },
  ];

  const shots = cur?.shots ?? [];
  const n = shots.length;
  const hero = shots.at(-1);
  const rest = shots.slice(Math.max(0, n - 5), -1).reverse();
  const elapsed = s.lastShotAt === null ? 0 : Math.max(0, Math.round((now - s.lastShotAt) / 1000));
  const autoOn = s.gapSec !== null;
  const autoPct = autoOn && n && !s.paused ? Math.min(100, (elapsed / (s.gapSec ?? 1)) * 100) : 0;
  const autoText = !autoOn
    ? t.autoOffText
    : s.paused
      ? t.autoPausedText
      : n
        ? t.autoIn(Math.max(0, (s.gapSec ?? 0) - elapsed))
        : t.autoAfter(s.gapSec ?? 0);
  const qrGroup = cur?.shots.length ? cur : closed[0];
  const css = stagePresetCss(preset);
  const q = histQ.trim().toLowerCase();
  const histRows = openHist
    ? closed.filter((g) => g.id === openHist)
    : q
      ? closed.filter((g) =>
          q.startsWith("#")
            ? groupNo(g).startsWith(q.slice(1))
            : groupLabel(g).toLowerCase().includes(q) || groupNo(g) === q,
        )
      : closed.slice(0, banner ? 2 : 3);
  const designs = printChoices(stageDesigns(event));
  const histStatus = (g: StageGroup): [string, string] =>
    saves[g.id] === "failed"
      ? [t.histFailed, "bg-blush"]
      : saves[g.id] !== "saved"
        ? [t.histSaving, "bg-sky"]
        : status?.pending.includes(g.id)
          ? online
            ? [t.histUploading, "bg-sky"]
            : [t.histQueued, "bg-blush-soft"]
          : [t.histUploaded, "bg-sage"];
  const big =
    "pressable flex h-24 items-center gap-5 rounded-full px-9 text-[30px] font-semibold tracking-[-0.02em] whitespace-nowrap shadow-[inset_0_0_0_2px_var(--hairline)]";

  // Tombol Cetak per foto: rombongan aktif & Riwayat, status dari `prints` yang sama.
  const printBtn = (g: StageGroup | null | undefined, sh: StageShot, size: string) => {
    const pr = prints[sh.path];
    return (
      <button
        type="button"
        disabled={pr?.st === "printing"}
        onClick={() => g && void printShot(g, sh)}
        className={`pressable flex items-center justify-center gap-1 whitespace-nowrap rounded-[11px] border-[1.5px] border-hairline font-bold ${size} ${pr?.st === "failed" ? "bg-blush" : pr?.st === "done" ? "bg-sage" : pr?.st === "printing" ? "bg-blush-soft" : "bg-surface"}`}
      >
        {pr?.st === "printing"
          ? t.printing
          : pr?.st === "failed"
            ? t.printFailed
            : pr?.st === "done"
              ? (pr.n > 1 ? t.printSentN(pr.n) : t.printSent).replace(" ✓", "")
              : t.print}
        {pr?.st === "done" && <Check className="size-4" strokeWidth={3} aria-hidden />}
      </button>
    );
  };

  const photo = (sh: StageShot, large: boolean) => {
    return (
      <div
        key={sh.path}
        className={`flex min-h-0 flex-col rounded-[18px] border-2 border-hairline bg-surface ${large ? "p-3 pb-0" : "p-2.5 pb-0"}`}
      >
        <div
          className={`min-h-0 flex-1 overflow-hidden bg-press ${large ? "rounded-lg" : "rounded-[7px]"}`}
        >
          {thumbs[sh.path] && (
            <img
              src={thumbs[sh.path]}
              alt=""
              style={{ filter: css }}
              className="size-full object-cover"
            />
          )}
        </div>
        <div
          className={`flex flex-none items-center justify-between gap-2 ${large ? "h-[60px]" : "h-[54px]"}`}
        >
          <span
            className={`whitespace-nowrap font-mono text-graphite-2 ${large ? "text-sm" : "text-[13px]"}`}
          >
            {hms(sh.at)}
            {large && ` · ${t.latest}`}
          </span>
          {printBtn(cur, sh, large ? "h-10 px-3.5 text-[15px]" : "h-9 px-[11px] text-sm")}
        </div>
      </div>
    );
  };

  return (
    <div className="relative flex h-full flex-col gap-6 px-10 py-8" data-testid="stage-runner">
      <header className="flex h-16 flex-none items-center gap-5">
        <div className="flex flex-none items-center gap-3">
          <span className="flex size-11 items-center justify-center rounded-xl border-2 border-hairline bg-sage text-[22px] font-semibold">
            T
          </span>
          <span className="text-2xl font-semibold tracking-[-0.02em]">tetra</span>
        </div>
        <span className="flex-none whitespace-nowrap rounded-full border-2 border-hairline bg-sage-2 px-4 py-1.5 text-lg font-bold">
          Photo Stage
        </span>
        <div className="ml-2 flex min-w-0 flex-col gap-0.5">
          <span className="truncate text-xl font-semibold tracking-[-0.01em]">{event.name}</span>
          <span className="font-mono text-sm text-graphite-2">
            {event.date}
            {!!list.length && ` · ${list.length - next.length}/${list.length} grup`}
            {status?.lanUrls?.[0] && ` · ${t.lan(status.lanUrls[0])}`}
          </span>
        </div>
        <div className="flex-1" />
        <div className="flex h-[52px] flex-none items-center overflow-hidden rounded-full border-2 border-hairline bg-surface">
          {segments.map((x, i) => (
            <div
              key={x.label}
              data-testid={x.id}
              className={`flex h-full items-center gap-2.5 whitespace-nowrap px-[18px] text-[17px] font-bold ${x.bg} ${i ? "border-l-[1.5px] border-hairline" : ""}`}
            >
              <span
                className={`size-3 flex-none rounded-full border-[1.5px] border-hairline ${x.dot}`}
              />
              {x.label}
              {x.sub && (
                <span className="font-mono text-[15px] font-medium text-graphite-2">{x.sub}</span>
              )}
            </div>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setColorOpen(true)}
          className="pressable h-[52px] flex-none rounded-full border-2 border-hairline bg-surface px-[22px] text-lg font-bold"
        >
          {t.color}
        </button>
        <button
          type="button"
          onClick={() => setHelperOpen(true)}
          className="pressable h-[52px] flex-none rounded-full border-2 border-hairline bg-surface px-[22px] text-lg font-bold"
        >
          {t.helper.button}
        </button>
        <button
          type="button"
          onClick={() => {
            setReopened(true);
            setSetupOpen(true);
          }}
          className="pressable h-[52px] flex-none rounded-full border-2 border-hairline bg-surface px-[22px] text-lg font-bold"
        >
          {t.setupOpen}
        </button>
        <button
          type="button"
          onClick={() => onCrew()}
          className="pressable h-[52px] flex-none rounded-full border-2 border-hairline bg-surface px-[22px] text-lg font-bold"
        >
          {t.crew}
        </button>
      </header>

      {banner && (
        <div
          role="status"
          className={`-mt-1.5 flex min-h-[60px] flex-none items-center gap-3.5 rounded-[18px] border-2 border-hairline px-6 py-2.5 text-[19px] font-bold ${banner[0]}`}
        >
          <span>{banner[1]}</span>
          <span className="font-medium text-graphite-2">{banner[2]}</span>
          <span className="flex-1" />
          {s.paused && cameraOk && (
            <span className="flex items-center gap-2.5 whitespace-nowrap font-medium text-graphite-2">
              {t.press}
              <Key>Spasi</Key>
              {t.toResume}
            </span>
          )}
        </div>
      )}

      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_452px] gap-8">
        <section className="flex min-h-0 flex-col gap-6 rounded-[36px] border-2 border-hairline bg-surface px-10 pt-8 pb-7">
          <div className="flex flex-none items-end gap-7">
            <div className="flex flex-none flex-col gap-1">
              <span className="font-mono text-base tracking-[0.06em] text-graphite-2">
                {t.groupCaps}
              </span>
              <span className="text-[84px] leading-[0.85] font-semibold tracking-[-0.05em]">
                #{cur?.no ?? s.nextNo}
              </span>
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-3 text-base font-bold text-graphite-2">
                  {t.nameLabel}
                  <span className="flex items-center gap-2 text-[15px] font-normal text-muted">
                    <Key>N</Key>
                    {t.nameKeyHint}
                  </span>
                </span>
                {!!next.length && (
                  <span className="flex items-center gap-2 text-[15px] text-muted">
                    <span className="rounded-md border-[1.5px] border-muted px-[7px] font-mono text-[13px]">
                      Tab
                    </span>
                    {t.fillHint}
                  </span>
                )}
              </div>
              <input
                ref={nameRef}
                aria-label={t.namePlaceholder}
                placeholder={`Tamu · ${hm(cur?.startedAt ?? now)}`}
                value={nameDraft.trim() === (cur?.name ?? "") ? nameDraft : (cur?.name ?? "")}
                disabled={!cur}
                onChange={(e) => {
                  setNameDraft(e.target.value);
                  if (cur) dispatch({ type: "RENAME", id: cur.id, name: e.target.value });
                }}
                onBlur={(e) => cur && rename(cur, e.target.value)}
                onKeyDown={(e) =>
                  (e.key === "Enter" || e.key === "Escape") && e.currentTarget.blur()
                }
                className="h-[76px] w-full rounded-[20px] border-2 border-hairline bg-surface px-6 text-[34px] font-semibold tracking-[-0.02em] outline-none placeholder:text-muted focus:shadow-[0_0_0_4px_var(--mint)]"
              />
            </div>
          </div>

          {hero ? (
            <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] gap-6">
              {photo(hero, true)}
              <div className="grid min-h-0 grid-cols-2 grid-rows-2 gap-6">
                {rest.map((sh) => photo(sh, false))}
                {rest.length < 4 && (
                  <div
                    className={`flex flex-col items-center justify-center gap-1.5 rounded-[18px] border-2 p-4 text-center ${!cameraOk ? "border-hairline bg-blush" : s.paused ? "border-hairline bg-blush-soft" : "border-muted bg-surface"}`}
                  >
                    <span className="text-base font-bold">
                      {!cameraOk ? t.cameraLost : s.paused ? t.slotPaused : t.slotTitle}
                    </span>
                    <span className="text-sm leading-[1.4] text-graphite-2">
                      {!cameraOk ? t.slotCameraSub : s.paused ? t.slotPausedSub : t.slotSub}
                    </span>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div
              className={`flex min-h-0 flex-1 flex-col items-center justify-center gap-3 rounded-3xl border-2 border-hairline text-center ${!cameraOk ? "bg-blush" : s.paused ? "bg-blush-soft" : "bg-surface"}`}
            >
              <span className="text-[34px] font-semibold tracking-[-0.02em]">
                {!cameraOk ? t.cameraLost : s.paused ? t.slotPaused : t.emptyTitle}
              </span>
              <span className="text-[19px] text-graphite-2">
                {!cameraOk ? t.emptyCameraSub : s.paused ? t.emptyPausedSub : t.emptySub}
              </span>
            </div>
          )}

          {s.loose.length ? (
            <div
              data-testid="stage-loose"
              className="flex flex-none items-center gap-4 rounded-[20px] border-2 border-hairline bg-blush-soft py-3 pr-3.5 pl-5"
            >
              <div className="flex flex-none flex-col gap-0.5">
                <span className="text-lg font-semibold">{t.looseTitle}</span>
                <span className="text-sm text-graphite-2">{t.looseSub(s.loose.length)}</span>
              </div>
              <div className="flex min-w-0 flex-1 gap-2 overflow-hidden">
                {s.loose.map((sh) => (
                  <div
                    key={sh.path}
                    className="h-14 w-[84px] flex-none overflow-hidden rounded-lg border-[1.5px] border-hairline bg-press"
                  >
                    {thumbs[sh.path] && (
                      <img
                        src={thumbs[sh.path]}
                        alt=""
                        style={{ filter: css }}
                        className="size-full object-cover"
                      />
                    )}
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={() =>
                  dispatch({ type: "ASSIGN_LOOSE", id: newSessionId(), now: Date.now() })
                }
                className="pressable h-12 whitespace-nowrap rounded-full border-2 border-hairline bg-surface px-4 text-base font-bold"
              >
                {t.looseToActive(cur?.no ?? s.nextNo)}
              </button>
              <button
                type="button"
                onClick={() =>
                  dispatch({ type: "LOOSE_TO_NEW", id: newSessionId(), now: Date.now() })
                }
                className="pressable h-12 whitespace-nowrap rounded-full border-2 border-hairline bg-surface px-4 text-base font-bold"
              >
                {t.looseToNew}
              </button>
              <button
                type="button"
                onClick={() => {
                  dispatch({ type: "DROP_LOOSE" });
                  say(t.looseHidden);
                }}
                className="h-12 whitespace-nowrap rounded-[13px] border-[1.5px] border-hairline px-3.5 text-base font-bold"
              >
                {t.looseHide}
              </button>
            </div>
          ) : (
            <div className="flex flex-none items-center gap-[18px] whitespace-nowrap border-t-2 border-hairline pt-[18px]">
              <span className="text-[17px] font-bold">{t.photos(n)}</span>
              <span className="text-muted">·</span>
              <span className="text-[17px] text-graphite-2">
                {n ? t.lastShot(elapsed) : t.noShot}
              </span>
              <div className="mx-1.5 h-2.5 flex-1 overflow-hidden rounded-full border-[1.5px] border-hairline bg-surface">
                <div className="h-full bg-sage" style={{ width: `${autoPct}%` }} />
              </div>
              <span className="text-base text-graphite-2">{autoText}</span>
            </div>
          )}
        </section>

        <aside className="flex min-h-0 flex-col gap-5">
          {qrGroup && (
            <div className="flex flex-none items-center gap-4 rounded-[28px] border-2 border-hairline bg-surface p-3.5">
              <div className="flex-none rounded-[14px] border-2 border-hairline bg-surface p-1.5">
                <QrCode url={`${guestBaseUrl}/s/${qrGroup.id}`} size={110} />
              </div>
              <div className="flex min-w-0 flex-col gap-1">
                <span className="text-[15px] font-bold text-graphite-2">
                  {t.qrTitle(qrGroup.no)}
                </span>
                <span className="line-clamp-2 text-[19px] leading-[1.2] font-semibold tracking-[-0.02em]">
                  {groupLabel(qrGroup)}
                </span>
                <span className="text-sm leading-[1.35] text-graphite-2">
                  {tvOn ? t.qrNote : t.qrNoteNoTv}
                </span>
              </div>
            </div>
          )}

          {!!list.length && (
            <div
              data-testid="stage-next"
              className="flex flex-none flex-col gap-2.5 rounded-[28px] border-2 border-hairline bg-surface px-[22px] py-[18px]"
            >
              <div className="flex items-baseline justify-between">
                <span className="text-xl font-semibold tracking-[-0.02em]">{t.nextTitle}</span>
                <span className="font-mono text-[15px] text-graphite-2">
                  {list.length - next.length}/{list.length}
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full border-[1.5px] border-hairline bg-surface">
                <div
                  className="h-full bg-sage"
                  style={{ width: `${((list.length - next.length) / list.length) * 100}%` }}
                />
              </div>
              <div className="flex flex-col">
                {next.slice(0, 5).map((g, i) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => pickName(g)}
                    className="flex h-9 items-center gap-3 rounded-lg border-b-[1.5px] border-hairline px-1.5 text-left text-[17px] font-semibold hover:bg-canvas"
                  >
                    <span className="w-[18px] font-mono text-[13px] text-muted">{i + 1}</span>
                    <span className="flex-1 truncate">{g}</span>
                    {i === 0 && <span className="font-mono text-xs text-graphite-2">Tab</span>}
                  </button>
                ))}
              </div>
              <span className="whitespace-nowrap text-[13px] text-muted">
                {t.nextHint(cur?.no ?? s.nextNo)}
              </span>
            </div>
          )}

          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto rounded-[28px] border-2 border-hairline bg-surface px-[22px] py-4">
            <div className="mb-1 flex flex-none items-center justify-between gap-3">
              <span className="text-xl font-semibold tracking-[-0.02em]">{t.history}</span>
              {/* Desain cetak = pilihan wizard langkah Cetak (per event); dipakai semua tombol Cetak di layar ini. */}
              <button
                type="button"
                data-testid="stage-print-design"
                title={t.printDesign}
                aria-expanded={designOpen}
                onClick={() => setDesignOpen((x) => !x)}
                className="pressable flex h-9 min-w-0 items-center gap-1.5 rounded-full border-2 border-hairline bg-butter px-3.5 text-sm font-bold"
              >
                <Printer className="size-4 flex-none" strokeWidth={2.5} aria-hidden />
                <span className="truncate">
                  {t.printDesign}:{" "}
                  {designs.find((d) => d[0] === printChoice)?.[1] ?? designs[0]?.[1]}
                </span>
                <ChevronDown
                  className={`size-4 flex-none transition-transform motion-reduce:transition-none ${designOpen ? "rotate-180" : ""}`}
                  strokeWidth={2.5}
                  aria-hidden
                />
              </button>
            </div>
            {designOpen && (
              <fieldset
                aria-label={t.printDesign}
                className="mb-2 flex flex-none flex-wrap gap-1.5 rounded-2xl border-[1.5px] border-hairline bg-canvas p-2"
              >
                <span className="w-full px-1 text-[13px] font-bold text-graphite-2">
                  {t.printDesign}
                </span>
                {designs.map(([id, name, info]) => (
                  <button
                    key={id}
                    type="button"
                    title={info}
                    aria-pressed={id === printChoice}
                    onClick={() => {
                      setPrintChoice(id);
                      setDesignOpen(false);
                    }}
                    className={`pressable h-8 rounded-full border-[1.5px] border-hairline px-3 text-[13px] font-bold ${id === printChoice ? "bg-cream" : "bg-surface"}`}
                  >
                    {name}
                  </button>
                ))}
              </fieldset>
            )}
            {!!closed.length && (
              <div className="relative mb-1 flex-none">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-graphite-2"
                  strokeWidth={2.5}
                  aria-hidden
                />
                <input
                  ref={searchRef}
                  type="search"
                  aria-label={t.histSearch}
                  placeholder={t.histSearch}
                  value={histQ}
                  onChange={(e) => {
                    setHistQ(e.target.value);
                    setOpenHist(null);
                    setSel([]);
                  }}
                  onKeyDown={(e) => {
                    if (e.key !== "Escape") return;
                    setHistQ("");
                    e.currentTarget.blur();
                  }}
                  className="h-10 w-full rounded-xl border-2 border-hairline bg-surface pr-10 pl-9 text-base font-bold outline-none placeholder:font-medium placeholder:text-muted focus:shadow-[0_0_0_3px_var(--mint-soft)] [&::-webkit-search-cancel-button]:hidden"
                />
                <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md border-[1.5px] border-muted px-1.5 font-mono text-xs text-muted">
                  /
                </span>
              </div>
            )}
            {q && !histRows.length && (
              <span data-testid="stage-history-none" className="py-2 text-sm text-graphite-2">
                {t.histNone(histQ.trim())}
              </span>
            )}
            {histRows.map((g) => {
              const [label, bg] = histStatus(g);
              const last = [...g.shots]
                .reverse()
                .find((_, i) => !g.hidden?.includes(g.shots.length - i));
              const open = openHist === g.id;
              const hiddenN = g.hidden?.length ?? 0;
              const into = closed[closed.indexOf(g) + 1];
              const selHidden = sel.length > 0 && sel.every((i) => g.hidden?.includes(i));
              const act = `h-8 flex-1 whitespace-nowrap rounded-full bg-surface text-[13px] font-semibold shadow-[inset_0_0_0_1.5px_var(--hairline)] ${sel.length ? "" : "opacity-45"}`;
              return (
                <div
                  key={g.id}
                  data-testid="stage-history-row"
                  className="flex flex-none flex-col border-b-[1.5px] border-hairline"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setOpenHist(open ? null : g.id);
                      setSel([]);
                    }}
                    className="flex h-[52px] items-center gap-3.5 text-left"
                  >
                    <span className="h-[38px] w-[57px] flex-none overflow-hidden rounded-[7px] border-[1.5px] border-hairline bg-press">
                      {last && thumbs[last.path] && (
                        <img
                          src={thumbs[last.path]}
                          alt=""
                          style={{ filter: css }}
                          className="size-full object-cover"
                        />
                      )}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-base font-bold">{groupLabel(g)}</span>
                      <span className="truncate font-mono text-[13px] text-graphite-2">
                        #{groupNo(g)} · {t.histCount(g.shots.length - hiddenN, hiddenN)} ·{" "}
                        {hm(g.startedAt)}
                      </span>
                    </span>
                    <span
                      className={`flex-none whitespace-nowrap rounded-full border-[1.5px] border-hairline px-2.5 py-[3px] text-[13px] font-bold ${bg}`}
                    >
                      {label}
                    </span>
                  </button>
                  {open && (
                    <div className="flex flex-col gap-1.5 pt-0.5 pb-2.5">
                      <input
                        key={`${g.id}:${g.name ?? ""}`}
                        aria-label={`${t.namePlaceholder} #${groupNo(g)}`}
                        defaultValue={g.name ?? ""}
                        placeholder={groupLabel(g)}
                        onBlur={(e) =>
                          e.target.value !== (g.name ?? "") && rename(g, e.target.value)
                        }
                        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                        className="h-9 rounded-xl border-2 border-hairline bg-surface px-3 text-base font-bold shadow-[0_0_0_3px_var(--mint-soft)] outline-none"
                      />
                      <div className="grid grid-cols-3 gap-2">
                        {g.shots.map((sh, i) => {
                          const idx = i + 1;
                          const on = sel.includes(idx);
                          const hid = g.hidden?.includes(idx);
                          return (
                            <div key={sh.path} className="flex min-w-0 flex-col gap-1">
                              <button
                                type="button"
                                aria-pressed={on}
                                aria-label={`Foto ${idx}${hid ? ` (${t.histHidden})` : ""}`}
                                onClick={() =>
                                  setSel((x) => (on ? x.filter((k) => k !== idx) : [...x, idx]))
                                }
                                className={`relative aspect-[3/2] w-full overflow-hidden rounded-lg bg-press ${on ? "border-2 border-hairline shadow-[0_0_0_3px_var(--mint)]" : "border-[1.5px] border-hairline"}`}
                              >
                                {thumbs[sh.path] && (
                                  <img
                                    src={thumbs[sh.path]}
                                    alt=""
                                    style={{ filter: css, opacity: hid ? 0.35 : 1 }}
                                    className="size-full object-cover"
                                  />
                                )}
                                {hid && (
                                  <span className="absolute inset-0 flex items-center justify-center">
                                    <EyeOff className="size-4" strokeWidth={2.5} aria-hidden />
                                  </span>
                                )}
                              </button>
                              {printBtn(g, sh, "h-8 px-1.5 text-[13px]")}
                            </div>
                          );
                        })}
                      </div>
                      <span className="text-xs leading-[1.3] text-graphite-2">
                        {sel.length ? t.histPicked(sel.length) : t.histPick}
                      </span>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          disabled={!into}
                          onClick={() => into && mergePhotos(g, into)}
                          className="h-8 flex-1 whitespace-nowrap rounded-[10px] border-[1.5px] border-hairline bg-surface text-[13px] font-bold disabled:opacity-45"
                        >
                          {into ? t.mergeInto(groupNo(into)) : t.merge}
                        </button>
                        <button type="button" onClick={() => splitPhotos(g)} className={act}>
                          {sel.length ? t.splitN(sel.length) : t.split}
                        </button>
                        <button
                          type="button"
                          onClick={() => hidePhotos(g)}
                          className={`${act} flex-[1.3]`}
                        >
                          {selHidden ? t.showPhotos : t.hidePhotos}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
            {!openHist && !!closed.length && (
              <span className="pt-2 text-[13px] text-muted">{t.histHint}</span>
            )}
          </div>
        </aside>
      </div>

      <footer className="flex h-[100px] flex-none items-center gap-5">
        <button
          type="button"
          onClick={newGroup}
          className={`${big} bg-graphite text-[#f6f7f3] shadow-none`}
        >
          {t.newGroup}
          <Key big>⏎ Enter</Key>
        </button>
        <button
          type="button"
          onClick={togglePause}
          className={`${big} px-[30px] text-[28px] ${s.paused ? "bg-sage" : "bg-surface"}`}
        >
          {s.paused ? t.resume : t.pause}
          <Key>Spasi</Key>
        </button>
        {canShoot && (
          <>
            <button
              type="button"
              disabled={shooting || count !== null}
              onClick={shootCounted}
              className={`${big} px-[30px] text-[28px] bg-surface disabled:opacity-60`}
            >
              <Camera className="size-8" strokeWidth={2.5} aria-hidden />
              {shooting ? t.shooting : t.shoot}
              <Key>J</Key>
            </button>
            <button
              type="button"
              data-testid="stage-countdown"
              onClick={nextCountdown}
              title={t.countdownHint}
              className={`pressable h-16 whitespace-nowrap rounded-full border-2 border-hairline px-5 text-xl font-bold ${countdown ? "bg-sage-2" : "bg-surface"}`}
            >
              {countdown ? t.countdownSec(countdown) : t.countdownOff}
            </button>
          </>
        )}
        <div className="flex-1" />
        <span className="whitespace-nowrap text-lg font-bold text-graphite-2">{t.auto}</span>
        <div
          className={`flex h-16 items-center overflow-hidden rounded-[18px] border-2 border-hairline ${autoOn ? "bg-surface" : "bg-press"}`}
        >
          <button
            type="button"
            aria-label="Kurangi"
            disabled={!autoOn || (s.gapSec ?? 0) <= STAGE_GAP.min}
            onClick={() => setGap(Math.max(STAGE_GAP.min, (s.gapSec ?? STAGE_GAP.default) - 15))}
            className="h-full w-16 border-r-2 border-hairline text-[26px] font-bold disabled:opacity-40"
          >
            −
          </button>
          <span
            className={`w-[120px] text-center font-mono text-[22px] font-medium ${autoOn ? "" : "text-muted"}`}
          >
            {t.sec(s.gapSec ?? STAGE_GAP.default)}
          </span>
          <button
            type="button"
            aria-label="Tambah"
            disabled={!autoOn || (s.gapSec ?? 0) >= STAGE_GAP.max}
            onClick={() => setGap(Math.min(STAGE_GAP.max, (s.gapSec ?? STAGE_GAP.default) + 15))}
            className="h-full w-16 border-l-2 border-hairline text-[26px] font-bold disabled:opacity-40"
          >
            +
          </button>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={autoOn}
          onClick={() => setGap(autoOn ? null : STAGE_GAP.default)}
          className={`flex h-16 items-center gap-3 whitespace-nowrap rounded-[18px] border-2 border-hairline px-[18px] text-lg font-bold ${autoOn ? "bg-sage" : "bg-surface"}`}
        >
          <span
            className={`relative h-[30px] w-[52px] flex-none rounded-full border-2 border-hairline ${autoOn ? "bg-sage" : "bg-press"}`}
          >
            <span
              className={`absolute top-0.5 size-[22px] rounded-full border-2 border-hairline bg-surface transition-[left] duration-150 motion-reduce:transition-none ${autoOn ? "left-6" : "left-0.5"}`}
            />
          </span>
          {autoOn ? t.autoOn : t.autoOff}
        </button>
      </footer>

      {toast && (
        <div
          role="status"
          className="absolute top-[110px] left-1/2 z-30 -translate-x-1/2 whitespace-nowrap rounded-full bg-graphite px-7 py-3.5 text-[19px] font-bold text-paper"
        >
          {toast}
        </div>
      )}

      {count !== null && (
        <button
          type="button"
          data-testid="stage-count"
          aria-label={t.countdownCancel}
          onClick={cancelCount}
          className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-4 bg-graphite/40"
        >
          <span className="flex size-[320px] items-center justify-center rounded-full border-[4px] border-hairline bg-cream font-mono text-[200px] leading-none font-semibold">
            {count}
          </span>
          <span className="rounded-full border-2 border-hairline bg-surface px-6 py-2 text-2xl font-bold">
            {t.countdownCancel}
          </span>
        </button>
      )}

      {setupOpen && (
        <StageSetup
          event={event}
          startStep={reopened ? 5 : 1}
          onRefresh={onRefresh}
          testShot={testShot}
          testThumb={testShot && thumbs[testShot.path]}
          cameraOk={cameraOk}
          model={status?.camera?.model}
          tvOn={tvOn}
          tvTest={tvTest}
          setTvTest={setTvTest}
          gapSec={s.gapSec}
          setGap={setGap}
          onShoot={canShoot ? () => void shoot() : undefined}
          shooting={shooting}
          lanUrls={status?.lanUrls ?? []}
          lanKey={status?.helperKey}
          displayMode={stage?.tv.displayMode}
          print={{
            choice: printChoice,
            setChoice: setPrintChoice,
            designs: stageDesigns(event),
            printer,
            testState: testShot && prints[testShot.path]?.st,
            onTest: testShot ? () => void printShot(null, testShot) : undefined,
          }}
          colorSummary={[PHOTO_FILTERS.find((f) => f.id === preset.filter)?.label, lut?.name]
            .filter(Boolean)
            .join(" · ")}
          renderColor={(done) => (
            <StageColor
              inline
              doneLabel={copy.stage.setup.useForAll}
              preset={preset}
              savePreset={savePreset}
              lut={lut}
              lutError={lutError}
              pickLut={(f) => void pickLut(f)}
              removeLut={removeLut}
              shot={testShot}
              model={model}
              onClose={done}
            />
          )}
          onDone={() => {
            try {
              localStorage.setItem(readyKey, "1");
            } catch {}
            setTvTest(false);
            setSetupOpen(false);
            setReopened(false);
          }}
        />
      )}

      {helperOpen && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-[rgba(29,29,27,.42)]">
          <div
            role="dialog"
            aria-label={t.helper.title}
            className="flex w-[900px] flex-col items-center gap-6 rounded-[36px] border-2 border-hairline bg-surface p-10 text-center"
          >
            <h2 className="text-[40px] font-semibold tracking-[-0.03em]">{t.helper.title}</h2>
            {status?.lanUrls?.[0] && status.helperKey ? (
              <>
                <p className="max-w-[680px] text-xl leading-[1.45] text-graphite-2">
                  {t.helper.body}
                </p>
                <div className="rounded-3xl border-2 border-hairline bg-surface p-5">
                  <QrCode url={`${status.lanUrls[0]}/#helper=${status.helperKey}`} size={320} />
                </div>
                <p className="font-mono text-xl" data-testid="stage-helper-url">
                  {`${status.lanUrls[0]}/#helper=${status.helperKey}`}
                </p>
                <p className="text-lg font-bold">{t.helper.code(status.helperKey)}</p>
                <p className="max-w-[760px] text-lg leading-[1.45] text-graphite-2">
                  {t.helper.display}{" "}
                  <span className="font-mono text-graphite" data-testid="stage-display-url">
                    {`${status.lanUrls[0]}/#display=${status.helperKey}`}
                  </span>
                </p>
              </>
            ) : (
              <p className="text-xl text-graphite-2">{t.helper.none}</p>
            )}
            <button
              type="button"
              onClick={() => setHelperOpen(false)}
              className="pressable h-16 rounded-full border-2 border-hairline bg-butter px-10 text-2xl font-semibold"
            >
              {t.helper.close}
            </button>
          </div>
        </div>
      )}

      {colorOpen && (
        <StageColor
          preset={preset}
          savePreset={savePreset}
          lut={lut}
          lutError={lutError}
          pickLut={(f) => void pickLut(f)}
          removeLut={removeLut}
          shot={[...s.groups.flatMap((g) => g.shots), ...s.loose]
            .sort((a, b) => a.at - b.at)
            .at(-1)}
          model={model}
          onClose={() => setColorOpen(false)}
        />
      )}
    </div>
  );
}
