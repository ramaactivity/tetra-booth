// Akses perangkat tablet (Tetra Mingle) lewat plugin Capacitor. Di browser (dev), plugin yang sama memakai
// localStorage / IndexedDB, jadi alur bisa diuji tanpa tablet. Kode Capacitor hanya di sini dan apps/mingle
// (aturan #9: booth-core tidak mengimpor Capacitor).
import { Capacitor } from "@capacitor/core";
import { Directory, Filesystem } from "@capacitor/filesystem";
import { Preferences } from "@capacitor/preferences";

/** Penyimpanan kecil kunci → teks (token perangkat, daftar acara terakhir, acara aktif). */
export const kv = {
  get: async (key: string): Promise<string | null> => (await Preferences.get({ key })).value,
  set: (key: string, value: string) => Preferences.set({ key, value }),
  remove: (key: string) => Preferences.remove({ key }),
};

const toBase64 = (bytes: Uint8Array) => {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000)
    s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};

/** File di folder data aplikasi (tidak terlihat galeri, ikut terhapus saat aplikasi dihapus). */
export const files = {
  write: (path: string, bytes: Uint8Array) =>
    Filesystem.writeFile({
      path,
      data: toBase64(bytes),
      directory: Directory.Data,
      recursive: true,
    }),
  read: async (path: string): Promise<Uint8Array<ArrayBuffer>> => {
    const { data } = await Filesystem.readFile({ path, directory: Directory.Data });
    // Native mengembalikan base64; web bisa mengembalikan Blob.
    if (typeof data !== "string") return new Uint8Array(await data.arrayBuffer());
    const bin = atob(data);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  },
  /** Nama isi folder; folder belum ada = kosong. */
  list: async (path: string): Promise<string[]> =>
    Filesystem.readdir({ path, directory: Directory.Data }).then(
      (r) => r.files.map((f) => f.name),
      // Hanya "folder belum ada" yang berarti kosong; error lain diteruskan, bukan ditelan.
      (e: unknown) =>
        /not exist|does not exist|no such/i.test(String((e as Error)?.message))
          ? []
          : Promise.reject(e),
    ),
  remove: (path: string) => Filesystem.rmdir({ path, directory: Directory.Data, recursive: true }),
  /** URL `<img>` untuk file data aplikasi lewat server lokal Capacitor: tanpa base64, tanpa object URL. */
  src: async (path: string) =>
    Capacitor.convertFileSrc((await Filesystem.getUri({ path, directory: Directory.Data })).uri),
};
