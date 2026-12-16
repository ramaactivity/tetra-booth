package id.tetraphoto.mingle;

import android.content.Intent;
import android.hardware.usb.UsbManager;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;
import java.io.ByteArrayInputStream;
import java.util.Map;

public class MainActivity extends BridgeActivity {
    /**
     * Kamera dicolok: Huawei (SystemUI) membuka Galeri ±2 dtk sesudah Mingle menerima USB_DEVICE_ATTACHED, menutupi
     * Mingle dan ikut meminta USB (log Tablet Acuy 17 Des). Mingle tertutup dalam jendela ini = kembali ke depan, sekali
     * per colokan, supaya crew tidak perlu membuka app lagi.
     */
    private static final long USB_RETURN_MS = 10_000;
    private long usbAttachAt = -USB_RETURN_MS;
    private boolean usbReturned;

    private void noteUsb(Intent i) {
        if (i == null || !UsbManager.ACTION_USB_DEVICE_ATTACHED.equals(i.getAction())) return;
        usbAttachAt = SystemClock.elapsedRealtime();
        usbReturned = false;
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        noteUsb(intent);
    }

    @Override
    public void onStop() {
        super.onStop();
        if (usbReturned || SystemClock.elapsedRealtime() - usbAttachAt > USB_RETURN_MS) return;
        usbReturned = true;
        new Handler(Looper.getMainLooper()).postDelayed(() -> {
            try {
                startActivity(new Intent(this, MainActivity.class)
                        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT));
                android.util.Log.i("Mingle", "kembali ke depan sesudah kamera dicolok");
            } catch (RuntimeException e) {
                android.util.Log.w("Mingle", "gagal kembali ke depan", e);
            }
        }, 800);
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Plugin lokal app wajib didaftarkan sebelum bridge dibuat.
        registerPlugin(PrintFinderPlugin.class);
        registerPlugin(PtpCameraPlugin.class);
        registerPlugin(AppUpdatePlugin.class);
        registerPlugin(KioskPlugin.class);
        registerPlugin(TabletFilesPlugin.class);
        super.onCreate(savedInstanceState);
        noteUsb(getIntent());
        // Live view kamera di /_ptp/live?after=<seq>: same-origin (tanpa CORS/mixed content, tidak lewat CapacitorHttp),
        // JPEG mentah tanpa base64. Menunggu frame baru maks 1 s; 204 kalau belum ada.
        bridge.setWebViewClient(new BridgeWebViewClient(bridge) {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                if (!"/_ptp/live".equals(req.getUrl().getPath())) return super.shouldInterceptRequest(view, req);
                Object[] f = null;
                try {
                    String after = req.getUrl().getQueryParameter("after");
                    f = PtpCameraPlugin.waitFrame(after == null ? 0 : Long.parseLong(after), 1000);
                } catch (InterruptedException | NumberFormatException ignored) {
                    // Diperlakukan sebagai "belum ada frame"; JS meminta lagi.
                }
                if (f == null) return new WebResourceResponse("image/jpeg", null, 204, "No Content", Map.of("Cache-Control", "no-store"), null);
                return new WebResourceResponse("image/jpeg", null, 200, "OK",
                        Map.of("Cache-Control", "no-store", "X-Seq", String.valueOf(f[0])), new ByteArrayInputStream((byte[]) f[1]));
            }
        });
    }

    /** Penuh layar (tablet menghadap tamu): bar sistem disembunyikan, muncul sebentar kalau di-swipe dari tepi. */
    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (!hasFocus) return;
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        WindowInsetsControllerCompat c = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        c.hide(WindowInsetsCompat.Type.systemBars());
        c.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
    }
}
