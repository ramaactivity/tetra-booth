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
    /** Foto dari tombol kamera → path file di tablet; null jika tidak ada. */
    public static native String pollFile(int timeoutMs);
    public static native String capture();
    public static native String lastError();
    public static native void close();
}
