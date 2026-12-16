package com.tetraphoto.ptp;

/** Jembatan ke android/native/ptpcam.c. Semua panggilan dari SATU thread. */
public final class PtpNative {
    static { System.loadLibrary("tetraptp"); }
    private PtpNative() {}
    /** @return jumlah model kamera yang dikenal (bukti camlib termuat), atau kode error < 0. */
    public static native int init(String nativeLibDir, String outDir, boolean debugLog);
    /** @return "Merek:Model" atau null (lihat lastError). */
    public static native String open(int fd);
    public static native byte[] preview();
    /** Foto dari tombol kamera → path file di tablet; "?nama" = file bukan JPEG (RAW) dilewati; null jika tidak ada. */
    public static native String pollFile(int timeoutMs);
    public static native String capture();
    /** Bit 1 = jepret, 2 = live view, 4 = picu tanpa tunggu file (daftar kemampuan libgphoto2). */
    public static native int caps();
    /** Setelan kamera (nama widget gphoto2, mis. "batterylevel") sebagai teks; null kalau gagal. */
    public static native String getConfig(String name);
    /** Setelan pilihan: "nilai\u001fpilihan1\u001fpilihan2…"; null kalau kamera tidak punya setelan itu. */
    public static native String describe(String name);
    /** Ubah setelan kamera (mis. "output" = "TFT + PC"); kode gphoto2, >= 0 berhasil. */
    public static native int setConfig(String name, String value);
    public static native String lastError();
    public static native void close();
}
