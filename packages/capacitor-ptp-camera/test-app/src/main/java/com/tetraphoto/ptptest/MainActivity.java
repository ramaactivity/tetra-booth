package com.tetraphoto.ptptest;

import android.app.Activity;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.hardware.usb.UsbDevice;
import android.hardware.usb.UsbDeviceConnection;
import android.hardware.usb.UsbManager;
import android.os.Bundle;
import android.os.SystemClock;
import android.util.Log;
import android.view.Gravity;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import com.tetraphoto.ptp.PtpNative;
import java.io.File;
import java.io.FileWriter;
import java.io.IOException;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * App uji MG1 (jelek disengaja, tidak dirilis). Mengukur K1 deteksi, K2 fps live view,
 * K3/K4 waktu foto masuk. Semua angka juga ditulis ke files/uji.log (adb pull).
 */
public class MainActivity extends Activity {
    private static final String TAG = "TetraPtp";
    private static final String ACTION_PERM = "com.tetraphoto.ptptest.USB_PERMISSION";

    private final ExecutorService cam = Executors.newSingleThreadExecutor(); // satu thread untuk libgphoto2
    private volatile boolean running;
    private volatile boolean captureRequested;
    private boolean both; // tombol output (thread UI)
    private volatile String outputRequested; // uji Canon: "TFT + PC" = live view juga di layar kamera
    private UsbManager usb;
    private UsbDeviceConnection conn;
    private ImageView view;
    private TextView status;
    private File photoDir;
    private File logFile;
    private long showPhotoUntil;
    private long detachedAt; // K6: kapan kabel dicabut
    private int photoCount;   // K5: jumlah foto masuk sejak app dibuka
    private static final java.util.Set<Integer> CAMERA_VENDORS = java.util.Set.of(0x054c, 0x04a9, 0x04da, 0x04b0, 0x04cb);

    private final BroadcastReceiver receiver = new BroadcastReceiver() {
        @Override public void onReceive(Context c, Intent i) {
            UsbDevice d = i.getParcelableExtra(UsbManager.EXTRA_DEVICE, UsbDevice.class);
            if (ACTION_PERM.equals(i.getAction())) {
                if (d != null && i.getBooleanExtra(UsbManager.EXTRA_PERMISSION_GRANTED, false)) start(d);
                else say("Izin USB ditolak. Tekan Sambungkan lagi.");
            } else if (UsbManager.ACTION_USB_DEVICE_DETACHED.equals(i.getAction())) {
                running = false;
                detachedAt = SystemClock.elapsedRealtime();
                log("K6 kabel dicabut");
                say("Kabel kamera dicabut. Colok lagi, kamera tersambung sendiri.");
            }
        }
    };

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        usb = getSystemService(UsbManager.class);
        photoDir = new File(getExternalFilesDir(null), "foto");
        photoDir.mkdirs();
        logFile = new File(getExternalFilesDir(null), "uji.log");

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.BLACK);
        view = new ImageView(this);
        view.setScaleType(ImageView.ScaleType.FIT_CENTER);
        root.addView(view, new FrameLayout.LayoutParams(-1, -1));
        status = new TextView(this);
        status.setTextColor(Color.WHITE);
        status.setBackgroundColor(0x99000000);
        status.setTextSize(18);
        status.setPadding(24, 16, 24, 16);
        root.addView(status, new FrameLayout.LayoutParams(-2, -2, Gravity.TOP | Gravity.START));
        LinearLayout bar = new LinearLayout(this);
        Button connect = new Button(this);
        connect.setText("Sambungkan");
        connect.setOnClickListener(v -> connect());
        Button shoot = new Button(this);
        shoot.setText("Jepret dari layar");
        shoot.setOnClickListener(v -> captureRequested = true);
        Button output = new Button(this);
        output.setText("Live view: kamera + tablet");
        output.setOnClickListener(v -> {
            both = !both;
            outputRequested = both ? "TFT + PC" : "PC";
            output.setText(both ? "Live view: tablet saja" : "Live view: kamera + tablet");
        });
        bar.addView(connect);
        bar.addView(output);
        bar.addView(shoot);
        root.addView(bar, new FrameLayout.LayoutParams(-2, -2, Gravity.BOTTOM | Gravity.END));
        setContentView(root);

        IntentFilter f = new IntentFilter(ACTION_PERM);
        f.addAction(UsbManager.ACTION_USB_DEVICE_DETACHED);
        registerReceiver(receiver, f, Context.RECEIVER_NOT_EXPORTED);
        cam.execute(() -> {
            int n = PtpNative.init(getApplicationInfo().nativeLibraryDir, photoDir.getAbsolutePath(), true);
            log(n > 0 ? "libgphoto2 siap, kenal " + n + " model" : "libgphoto2 gagal: " + PtpNative.lastError());
        });
        if (!fromAttach(getIntent())) connect();
    }

    @Override protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        fromAttach(i);
    }

    /** Kamera dicolok saat app terbuka/tertutup: Android sudah memberi izin lewat dialog "buka dengan". */
    private boolean fromAttach(Intent i) {
        if (!UsbManager.ACTION_USB_DEVICE_ATTACHED.equals(i.getAction())) return false;
        UsbDevice d = i.getParcelableExtra(UsbManager.EXTRA_DEVICE, UsbDevice.class);
        if (d == null) return false;
        if (usb.hasPermission(d)) start(d); else connect();
        return true;
    }

    private void connect() {
        if (running) { say("Sudah tersambung."); return; }
        UsbDevice d = usb.getDeviceList().values().stream()
                .filter(x -> CAMERA_VENDORS.contains(x.getVendorId())).findFirst()
                .orElse(usb.getDeviceList().values().stream().findFirst().orElse(null));
        if (d == null) { say("Belum ada kamera. Colok kabel, nyalakan kamera, tekan Sambungkan."); return; }
        if (usb.hasPermission(d)) { start(d); return; }
        say("Minta izin USB untuk " + d.getProductName() + "…");
        PendingIntent pi = PendingIntent.getBroadcast(this, 0,
                new Intent(ACTION_PERM).setPackage(getPackageName()), PendingIntent.FLAG_MUTABLE);
        usb.requestPermission(d, pi);
    }

    private void start(UsbDevice d) {
        if (running) return;
        running = true;
        final long t0 = SystemClock.elapsedRealtime();
        log(String.format(Locale.ROOT, "colok vid=%04x pid=%04x nama=%s", d.getVendorId(), d.getProductId(), d.getProductName()));
        cam.execute(() -> {
            if (conn != null) { PtpNative.close(); conn.close(); }
            conn = usb.openDevice(d);
            if (conn == null) { running = false; say("Gagal membuka USB (openDevice null)."); return; }
            String model = PtpNative.open(conn.getFileDescriptor());
            if (model == null) { running = false; say("Kamera tidak terbuka: " + PtpNative.lastError()); return; }
            log("K1 deteksi " + model + " " + (SystemClock.elapsedRealtime() - t0) + " ms caps=" + PtpNative.caps()
                    + " baterai=" + PtpNative.getConfig("batterylevel") + " output=" + PtpNative.getConfig("output"));
            if (detachedAt > 0) { log("K6 pulih " + (SystemClock.elapsedRealtime() - detachedAt) + " ms setelah dicabut"); detachedAt = 0; }
            loop(model);
        });
    }

    private void loop(String model) {
        int frames = 0, fails = 0;
        long bytes = 0, winStart = SystemClock.elapsedRealtime();
        String fps = "-";
        long nextBattery = 0;
        while (running) {
            byte[] jpg = PtpNative.preview();
            if (jpg == null) {
                if (++fails >= 30) { say("Live view berhenti: " + PtpNative.lastError()); break; }
            } else {
                fails = 0;
                frames++;
                bytes += jpg.length;
                if (SystemClock.elapsedRealtime() > showPhotoUntil) {
                    Bitmap bmp = BitmapFactory.decodeByteArray(jpg, 0, jpg.length);
                    if (bmp != null) runOnUiThread(() -> view.setImageBitmap(bmp));
                }
            }
            long now = SystemClock.elapsedRealtime();
            if (now - winStart >= 1000) {
                fps = String.format(Locale.ROOT, "%.1f", frames * 1000.0 / (now - winStart));
                log("K2 fps=" + fps + " rata2KB=" + (frames > 0 ? bytes / frames / 1024 : 0));
                frames = 0; bytes = 0; winStart = now;
                say(model + "\nLive view " + fps + " fps\nFoto: " + photoDir.getAbsolutePath());
            }
            if (now >= nextBattery) {
                nextBattery = now + 60_000;
                log("K7 baterai kamera=" + PtpNative.getConfig("batterylevel"));
            }
            String want = outputRequested;
            if (want != null) {
                outputRequested = null;
                int r = PtpNative.setConfig("output", want);
                log("output -> " + want + " r=" + r + " sekarang=" + PtpNative.getConfig("output") + (r < 0 ? " " + PtpNative.lastError() : ""));
            }
            long tEvent = SystemClock.elapsedRealtime();
            String path = PtpNative.pollFile(1);
            if (path != null && path.startsWith("?")) log("bukan JPEG, dilewati: " + path.substring(1));
            else if (path != null) photo("K3 tombol kamera", path, tEvent);
            if (captureRequested) {
                captureRequested = false;
                long tPress = SystemClock.elapsedRealtime();
                String p = PtpNative.capture();
                if (p != null) photo("K4 dari layar", p, tPress);
                else say("Jepret gagal: " + PtpNative.lastError());
            }
        }
        running = false;
        PtpNative.close();
    }

    private void photo(String kind, String path, long t0) {
        long ms = SystemClock.elapsedRealtime() - t0;
        File f = new File(path);
        photoCount++;
        log(kind + " #" + photoCount + " " + f.getName() + " " + f.length() / 1024 + " KB " + ms + " ms");
        BitmapFactory.Options o = new BitmapFactory.Options();
        o.inSampleSize = 4;
        Bitmap bmp = BitmapFactory.decodeFile(path, o);
        showPhotoUntil = SystemClock.elapsedRealtime() + 1500;
        runOnUiThread(() -> {
            if (bmp != null) view.setImageBitmap(bmp);
            status.setText("FOTO MASUK #" + photoCount + " " + f.getName() + "\n" + f.length() / 1024 + " KB, " + ms + " ms");
        });
    }

    private void say(String s) {
        Log.i(TAG, s);
        runOnUiThread(() -> status.setText(s));
    }

    private synchronized void log(String s) {
        String line = new SimpleDateFormat("HH:mm:ss.SSS", Locale.ROOT).format(new Date()) + " " + s;
        Log.i(TAG, line);
        try (FileWriter w = new FileWriter(logFile, true)) { w.write(line + "\n"); }
        catch (IOException e) { Log.e(TAG, "uji.log gagal ditulis", e); }
    }

    @Override protected void onDestroy() {
        running = false;
        unregisterReceiver(receiver);
        cam.execute(() -> { PtpNative.close(); if (conn != null) conn.close(); });
        cam.shutdown();
        super.onDestroy();
    }
}
