package id.tetraphoto.mingle;

import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.hardware.usb.UsbDevice;
import android.hardware.usb.UsbDeviceConnection;
import android.hardware.usb.UsbManager;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.Log;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.tetraphoto.ptp.PtpNative;
import java.io.File;
import java.util.Set;
import java.util.concurrent.ConcurrentLinkedQueue;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Kamera USB lewat libgphoto2 (03-ARSITEKTUR §3.2, MG3 bagian 2). Semua panggilan PtpNative di SATU thread `cam`.
 *
 * Event ke JS: "state" {state: cable|permission|mode|ready|lost, model?, caps?, error?}, "shutter" {path},
 * "warn" {code: raw|live}. Frame live view tidak lewat jembatan JS: MainActivity menyajikannya di
 * /_ptp/live (same-origin, lihat {@link #waitFrame}).
 *
 * Pelajaran uji Pad 6 + Canon 60D (docs/reports/mingle/2026-11-30-canon-60d.md):
 * - Canon: output live view "TFT + PC" → tombol rana kamera bisa dipakai tanpa menyalakan live view di kamera.
 * - Live view boleh macet lama (menu kamera dibuka 74 s) lalu pulih sendiri → jangan menyerah selama kabel tersambung.
 */
@CapacitorPlugin(name = "PtpCamera")
public class PtpCameraPlugin extends Plugin {
    private static final String TAG = "TetraPtp";
    private static final String ACTION_PERM = "id.tetraphoto.mingle.USB_PERMISSION";
    private static final Set<Integer> VENDORS = Set.of(0x054c, 0x04a9, 0x04da, 0x04b0, 0x04cb); // Sony Canon Panasonic Nikon Fuji

    private static final Object frameLock = new Object();
    private static byte[] frame;
    private static long frameSeq;

    private final ExecutorService cam = Executors.newSingleThreadExecutor();
    private final Handler main = new Handler(Looper.getMainLooper());
    private UsbManager usb;
    private UsbDeviceConnection conn;
    private File photoDir;
    private volatile boolean wanted, running, live, permPending;
    private volatile long permRetryAt, permAskedAt;
    private volatile PluginCall captureCall;
    /** Perintah setelan dari JS, dijalankan di thread kamera di sela live view (libgphoto2 tidak thread-safe). */
    private final ConcurrentLinkedQueue<Runnable> jobs = new ConcurrentLinkedQueue<>();
    private String lastState = "";
    /** Model kamera yang sedang terbuka (null = belum/tidak tersambung). */
    private volatile String model;
    /** Pesan error state terakhir (mis. "Could not claim the USB device (-53)": kamera dipegang app lain). */
    private volatile String lastError;

    private final BroadcastReceiver receiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context c, Intent i) {
            if (ACTION_PERM.equals(i.getAction())) {
                permPending = false;
                if (!i.getBooleanExtra(UsbManager.EXTRA_PERMISSION_GRANTED, false)) permRetryAt = SystemClock.elapsedRealtime() + 5000;
                tick();
            } else if (UsbManager.ACTION_USB_DEVICE_DETACHED.equals(i.getAction()) && running) {
                running = false; // loop keluar, lalu tick() menunggu kabel lagi
                state("lost", null, 0);
            }
        }
    };

    private final Runnable watch = new Runnable() {
        @Override
        public void run() {
            if (!wanted) return;
            tick();
            main.postDelayed(this, 1000);
        }
    };

    @Override
    public void load() {
        usb = getContext().getSystemService(UsbManager.class);
        photoDir = new File(getContext().getFilesDir(), "ptp");
        photoDir.mkdirs();
        // Salinan foto mentah dari kamera; sesi sudah menyimpan JPEG-nya sendiri. Sisa > 1 hari dibuang.
        File[] old = photoDir.listFiles();
        if (old != null) for (File f : old) if (f.lastModified() < System.currentTimeMillis() - 86_400_000L) f.delete();
        IntentFilter f = new IntentFilter(ACTION_PERM);
        f.addAction(UsbManager.ACTION_USB_DEVICE_DETACHED);
        // ContextCompat: flag NOT_EXPORTED baru ada di Android 13; tablet Huawei HarmonyOS 4.3 = Android 12.
        ContextCompat.registerReceiver(getContext(), receiver, f, ContextCompat.RECEIVER_NOT_EXPORTED);
        cam.execute(() -> {
            int n = PtpNative.init(getContext().getApplicationInfo().nativeLibraryDir, photoDir.getAbsolutePath(), false);
            Log.i(TAG, n > 0 ? "libgphoto2 siap, kenal " + n + " model" : "libgphoto2 gagal: " + PtpNative.lastError());
        });
    }

    /** Mulai mencari kamera; state dikirim lewat event "state" (juga state terakhir saat ini). */
    @PluginMethod
    public void start(PluginCall call) {
        wanted = true;
        lastState = "";
        // Dipanggil juga oleh tombol Sambungkan ulang: dialog izin yang hilang (kamera putus) langsung ditanya lagi,
        // tidak menunggu jeda 5–10 dtk (Rama 17 Des: diklik tapi tidak terjadi apa-apa).
        permPending = false;
        permRetryAt = 0;
        main.removeCallbacks(watch);
        main.post(watch);
        // Sudah tersambung (mis. dibuka dulu dari Backstage): tick() tidak mengirim apa-apa, jadi "ready" dikirim
        // ulang supaya connect() di layar sambung kamera tidak menunggu selamanya.
        if (running && model != null) ready(model, lastCaps);
        call.resolve();
    }

    /** Status kamera saat ini untuk layar yang baru dibuka: {state, model?} (event "state" hanya mengirim perubahan). */
    @PluginMethod
    public void status(PluginCall call) {
        JSObject o = new JSObject();
        String m = model;
        o.put("state", running && m != null ? "ready" : lastState.isEmpty() ? "cable" : lastState);
        if (running && m != null) o.put("model", m);
        else if (lastError != null) o.put("error", lastError);
        call.resolve(o);
    }

    private volatile int lastCaps;

    private void ready(String m, int caps) {
        JSObject o = new JSObject();
        o.put("state", "ready");
        o.put("model", m);
        o.put("caps", caps);
        lastState = "ready";
        notifyListeners("state", o, true);
    }

    @PluginMethod
    public void live(PluginCall call) {
        live = Boolean.TRUE.equals(call.getBoolean("on", false));
        call.resolve();
    }

    /** Jepret dari layar. Pagar jepret ganda (P1 #1): selama jepretan sebelumnya belum selesai, tolak. */
    @PluginMethod
    public void capture(PluginCall call) {
        if (!running) {
            call.reject("Kamera belum tersambung", "offline");
            return;
        }
        if (captureCall != null) {
            call.reject("Jepretan sebelumnya belum selesai", "busy");
            return;
        }
        captureCall = call; // dijawab dari thread kamera
    }

    /** Setelan eksposur yang ditampilkan di Backstage (nama widget gphoto2; Lumix/Nikon memakai "f-number"). */
    private static final String[] PROPS = {"iso", "shutterspeed", "aperture", "f-number", "whitebalance", "exposurecompensation"};

    /** Setelan kamera saat ini + pilihannya: {props: [{name, value, options}]}; yang tidak ada di kamera dilewati. */
    @PluginMethod
    public void props(PluginCall call) {
        if (!running) {
            call.reject("Kamera belum tersambung", "offline");
            return;
        }
        jobs.add(() -> {
            JSArray a = new JSArray();
            for (String n : PROPS) {
                String d = PtpNative.describe(n);
                if (d == null) continue;
                String[] p = d.split("\u001f", -1);
                JSArray opts = new JSArray();
                for (int i = 1; i < p.length; i++) opts.put(p[i]);
                JSObject o = new JSObject();
                o.put("name", n);
                o.put("value", p[0]);
                o.put("options", opts);
                a.put(o);
            }
            JSObject r = new JSObject();
            r.put("props", a);
            call.resolve(r);
        });
    }

    @PluginMethod
    public void setProp(PluginCall call) {
        String name = call.getString("name"), value = call.getString("value");
        if (!running || name == null || value == null) {
            call.reject("Kamera belum tersambung", "offline");
            return;
        }
        jobs.add(() -> {
            if (PtpNative.setConfig(name, value) >= 0) call.resolve();
            else call.reject(PtpNative.lastError(), "prop");
        });
    }

    private void tick() {
        if (!wanted || running) return;
        UsbDevice d = usb.getDeviceList().values().stream().filter(x -> VENDORS.contains(x.getVendorId())).findFirst().orElse(null);
        if (d == null) {
            state("cable", null, 0);
            return;
        }
        if (!usb.hasPermission(d)) {
            state("permission", null, d.getVendorId());
            long now = SystemClock.elapsedRealtime();
            // Dialog izin bisa "tertelan" app lain (Galeri Huawei membuka diri saat kamera dicolok, uji 30 Nov):
            // tanpa jawaban 10 s = tanya lagi.
            if (permPending && now - permAskedAt < 10_000) return;
            if (now < permRetryAt) return;
            permPending = true;
            permAskedAt = now;
            PendingIntent pi = PendingIntent.getBroadcast(getContext(), 0,
                    new Intent(ACTION_PERM).setPackage(getContext().getPackageName()), PendingIntent.FLAG_MUTABLE);
            usb.requestPermission(d, pi);
            return;
        }
        running = true;
        cam.execute(() -> open(d));
    }

    private void open(UsbDevice d) {
        if (conn != null) {
            PtpNative.close();
            conn.close();
            conn = null;
        }
        conn = usb.openDevice(d);
        if (conn != null && d.getInterfaceCount() > 0) {
            // File Manager Huawei ikut membuka kamera PTP saat kamera dinyalakan ulang, lalu libgphoto2 ditolak terus
            // "Could not claim the USB device (-53)" (uji GH5 16 Des). force=true melepas pemegang lain; libgphoto2 lalu
            // memakai antarmuka yang sudah dipegang fd ini.
            Log.i(TAG, "pegang USB paksa: " + conn.claimInterface(d.getInterface(0), true));
        }
        String model = conn == null ? null : PtpNative.open(conn.getFileDescriptor());
        if (model == null) {
            // Biasanya mode USB kamera salah (Sony bukan "PC Remote", Lumix bukan "PC (Tether)"), atau kamera masih
            // memegang sesi lama karena app ditutup paksa: Canon 60D baru pulih setelah dimatikan-nyalakan (reset USB
            // dari app sudah dicoba 30 Nov dan tidak menolong). tick() mencoba lagi.
            String err = conn == null ? "openDevice gagal" : PtpNative.lastError();
            if (conn != null) conn.close();
            conn = null;
            running = false;
            state("mode", err, d.getVendorId());
            return;
        }
        int caps = PtpNative.caps();
        Log.i(TAG, "kamera " + model + " caps=" + caps);
        lastCaps = caps;
        this.model = model;
        ready(model, caps);
        loop(model.startsWith("Canon"), (caps & 2) != 0);
        this.model = null;
    }

    private void loop(boolean canon, boolean canPreview) {
        int fails = 0;
        long pauseUntil = 0;
        boolean evfSet = false, warned = false;
        while (running) {
            long now = SystemClock.elapsedRealtime();
            if (live && canPreview && now >= pauseUntil) {
                byte[] jpg = PtpNative.preview();
                if (jpg != null) {
                    if (canon && !evfSet) {
                        // Live view juga di layar kamera: tanpa ini tombol rana 60D menjawab "busy" (uji 30 Nov).
                        // Harus SETELAH frame pertama: disetel sebelum live view menyala, kamera mengabaikannya.
                        evfSet = PtpNative.setConfig("output", "TFT + PC") >= 0;
                    }
                    fails = 0;
                    warned = false;
                    synchronized (frameLock) {
                        frame = jpg;
                        frameSeq++;
                        frameLock.notifyAll();
                    }
                } else if (++fails >= 3) {
                    evfSet = false; // menu kamera dibuka dsb. mematikan live view kamera; setel ulang saat pulih
                    // Tangga pemulihan (P1 #2): istirahat makin lama (maks 5 s), jepret dari tombol kamera tetap jalan.
                    pauseUntil = now + Math.min(5000, 500L * fails);
                    if (!warned) warn("live", PtpNative.lastError());
                    warned = true;
                }
            }
            String path = PtpNative.pollFile(live && now >= pauseUntil ? 1 : 100);
            String err = path == null ? PtpNative.lastError() : "";
            if (err.endsWith("(-52)")) {
                // Kamera hilang dari USB (dimatikan/dicabut) sebelum siaran DETACHED tiba: berhenti, jangan berputar.
                running = false;
                state("lost", null, 0);
                break;
            }
            if (!err.isEmpty()) SystemClock.sleep(50); // kamera sedang mati: ±370 error/detik tanpa jeda (uji 30 Nov)
            if (path != null && path.startsWith("?")) warn("raw", path.substring(1));
            else if (path != null) shutter(path);
            for (Runnable j; (j = jobs.poll()) != null; ) j.run();
            PluginCall c = captureCall;
            if (c != null) {
                // Dicatat supaya jepretan yang macet kelihatan di log (layar "Cekrek!" tertahan, uji Huawei + GH5 16 Des).
                Log.i(TAG, "jepret dari layar mulai");
                long t0 = SystemClock.elapsedRealtime();
                // ISO/shutter "saat jepret" (seperti desktop, W-034): dipasang tepat sebelum rana lalu dikembalikan ke
                // nilai live view. Hanya untuk jepret dari layar; rana fisik kamera memakai setelan yang terpasang.
                String[][] over = {{"iso", c.getString("iso")}, {"shutterspeed", c.getString("shutterspeed")}};
                String[] back = new String[over.length];
                for (int i = 0; i < over.length; i++) {
                    if (over[i][1] == null) continue;
                    back[i] = PtpNative.getConfig(over[i][0]);
                    if (back[i] != null && !back[i].equals(over[i][1])) PtpNative.setConfig(over[i][0], over[i][1]);
                    else back[i] = null;
                }
                String p = PtpNative.capture();
                String capErr = p == null ? PtpNative.lastError() : null;
                for (int i = 0; i < over.length; i++) if (back[i] != null) PtpNative.setConfig(over[i][0], back[i]);
                Log.i(TAG, "jepret dari layar " + (p == null ? "gagal: " + capErr : "selesai")
                        + " (" + (SystemClock.elapsedRealtime() - t0) + " ms)");
                captureCall = null;
                if (p == null) c.reject(capErr, "capture");
                else {
                    JSObject o = new JSObject();
                    o.put("path", p);
                    c.resolve(o);
                }
            }
        }
        PluginCall c = captureCall;
        captureCall = null;
        if (c != null) c.reject("Kamera terlepas", "offline");
        PtpNative.close();
        for (Runnable j; (j = jobs.poll()) != null; ) j.run(); // kamera sudah tertutup: perintah sisa dijawab gagal/kosong
        if (conn != null) conn.close();
        conn = null;
    }

    private void shutter(String path) {
        JSObject o = new JSObject();
        o.put("path", path);
        notifyListeners("shutter", o, true);
    }

    private void warn(String code, String detail) {
        Log.w(TAG, "warn " + code + ": " + detail);
        JSObject o = new JSObject();
        o.put("code", code);
        o.put("detail", detail);
        notifyListeners("warn", o);
    }

    /** `vendor` = USB vendor id kamera yang tercolok (0 = tidak ada): layar M03 memilih merek otomatis. */
    private void state(String s, String error, int vendor) {
        if (s.equals(lastState)) return;
        lastState = s;
        lastError = error;
        JSObject o = new JSObject();
        o.put("state", s);
        if (error != null) o.put("error", error);
        if (vendor != 0) o.put("vendor", vendor);
        notifyListeners("state", o, true);
    }

    /**
     * Frame live view berikutnya setelah `after` (tunggu maks `ms`). Dipanggil dari thread IO WebView.
     * @return {seq, jpeg} atau null kalau belum ada frame baru.
     */
    static Object[] waitFrame(long after, long ms) throws InterruptedException {
        long until = SystemClock.elapsedRealtime() + ms;
        synchronized (frameLock) {
            while (frameSeq <= after || frame == null) {
                long left = until - SystemClock.elapsedRealtime();
                if (left <= 0) return null;
                frameLock.wait(left);
            }
            return new Object[] {frameSeq, frame};
        }
    }

    @Override
    protected void handleOnDestroy() {
        wanted = false;
        running = false;
        main.removeCallbacks(watch);
        getContext().unregisterReceiver(receiver);
        cam.shutdown();
    }
}
