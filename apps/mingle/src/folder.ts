import { Capacitor, registerPlugin } from "@capacitor/core";
import { kv } from "@tetra/platform-capacitor";
import { useEffect, useState } from "react";
import { backedUp, type DeskEvent, dueFirst, folderOf, knownEvents, sessionParts } from "./desk";
import { discardSession, listAllSessions, type SessionManifest } from "./sessions";

/**
 * Memori & folder foto tablet (TabletFilesPlugin, audit Mode Event 16 Des). Foto sesi tinggal di folder pribadi aplikasi
 * (tidak terlihat di Files dan ikut hilang kalau aplikasi dihapus), jadi tiap sesi selesai disalin ke
 * Documents › Tetra Mingle › {tanggal acara} › {nomor ambil}, sama dengan susunan salinan di laptop printer.
 */
const TabletFiles = registerPlugin<{
  space(): Promise<{ free: number; total: number }>;
  publish(o: { src: string; dir: string; name: string }): Promise<void>;
  open(o: { dir: string }): Promise<void>;
}>("TabletFiles");

const native = () => Capacitor.getPlatform() === "android";

/** Di bawah ini kamera bisa gagal menyimpan foto berikutnya: ±60 sesi lagi (foto asli 60D + salinannya ±50 MB/sesi). */
export const LOW_SPACE = 3e9;

/** Sisa memori tablet dalam byte; di browser (dev) dari kuota penyimpanan browser. */
export async function tabletSpace(): Promise<{ free: number; total: number } | null> {
  if (native()) return TabletFiles.space().catch(() => null);
  const e = await navigator.storage?.estimate?.().catch(() => null);
  return e?.quota ? { free: e.quota - (e.usage ?? 0), total: e.quota } : null;
}

/** Sisa memori, dibaca ulang tiap menit (foto 60D ±7 MB, jadi cukup jarang). */
export function useSpace() {
  const [space, setSpace] = useState<{ free: number; total: number } | null>(null);
  useEffect(() => {
    const read = () => void tabletSpace().then(setSpace);
    read();
    const id = setInterval(read, 60_000);
    return () => clearInterval(id);
  }, []);
  return space;
}

/** Byte → "23,4 GB" (satuan 1000 seperti Setelan Android). */
export const gb = (n: number) =>
  `${(n / 1e9).toLocaleString("id-ID", { maximumFractionDigits: n < 1e10 ? 1 : 0 })} GB`;

/** Buka folder foto di Files; false = tidak ada file manager yang mau membukanya (crew diberi tahu jalurnya). */
export const openFolder = () =>
  native()
    ? TabletFiles.open({ dir: "" }).then(
        () => true,
        () => false,
      )
    : Promise.resolve(false);

/** Nama folder aman untuk penyimpanan Android (nama acara bisa memuat "/" atau ":"). */
const clean = (s: string) => s.replace(/[\\/:*?"<>|]+/g, "-").trim();

const pubKey = (id: string) => `pub:${id}`;

/** Salin satu sesi ke Documents; file yang belum ada (sesi lama tanpa desain) dilewati, error lain = coba lagi nanti. */
async function publishOne(ev: DeskEvent, m: SessionManifest) {
  const dir = `${clean(folderOf(ev, m))}/${clean(m.pickupCode)}`;
  for (const [src, name] of await sessionParts(m))
    await TabletFiles.publish({ src, dir, name }).catch((e: unknown) => {
      if (!String(e).includes("missing")) throw e;
    });
}

/**
 * Antrean salinan ke Documents untuk sesi tamu yang selesai (bukan sesi tes), acara yang sedang dibuka lebih dulu. Jalan
 * sendiri, tidak menunggu laptop printer maupun internet.
 */
export function startPublish(current: () => DeskEvent | null) {
  if (!native()) return { stop() {} };
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const done = new Set<string>();
  const run = async () => {
    try {
      const ev = current();
      const events = await knownEvents(ev);
      for (const { m, ev: e } of dueFirst(await listAllSessions(), ev, events)) {
        if (stopped) break;
        if (done.has(m.id)) continue;
        if (await kv.get(pubKey(m.id))) {
          done.add(m.id);
          continue;
        }
        await publishOne(e, m);
        await kv.set(pubKey(m.id), "1");
        done.add(m.id);
      }
    } catch {
      // Memori penuh / izin ditolak: dicoba lagi putaran berikutnya; sisa memori terlihat di Backstage.
    }
    if (!stopped) timer = setTimeout(run, 10_000);
  };
  void run();
  return {
    stop() {
      stopped = true;
      clearTimeout(timer);
    },
  };
}

/** Sesi acara lain yang sudah aman di dua tempat (cloud + laptop printer): boleh dihapus dari folder aplikasi. */
export async function oldSafeSessions(eventId: string) {
  const out: SessionManifest[] = [];
  for (const m of await listAllSessions())
    if (m.eventId !== eventId && !m.open && m.uploaded && (await backedUp(m.id))) out.push(m);
  return out;
}

/** Hapus sesi lama dari folder aplikasi. Salinan di Documents tidak disentuh (dihapus crew sendiri lewat Files). */
export async function removeSessions(list: SessionManifest[]) {
  for (const m of list) {
    await discardSession(m.id);
    await kv.remove(pubKey(m.id));
  }
}
