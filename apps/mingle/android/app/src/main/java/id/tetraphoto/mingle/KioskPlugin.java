package id.tetraphoto.mingle;

import android.app.ActivityManager;
import android.content.pm.ActivityInfo;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Kunci layar acara (Backstage, DECISIONS #357): sematan layar Android (startLockTask). Tamu tidak bisa keluar ke
 * aplikasi lain; crew membuka kunci dari Backstage yang dijaga PIN. Tanpa device owner, Android meminta konfirmasi
 * "Sematkan aplikasi?" sekali, dan pelepasan lewat tombol sistem hanya aman bila "Minta PIN sebelum melepas sematan"
 * dinyalakan di Setelan Android.
 */
@CapacitorPlugin(name = "Kiosk")
public class KioskPlugin extends Plugin {
    @PluginMethod
    public void state(PluginCall call) {
        ActivityManager am = getContext().getSystemService(ActivityManager.class);
        JSObject o = new JSObject();
        o.put("locked", am != null && am.getLockTaskModeState() != ActivityManager.LOCK_TASK_MODE_NONE);
        call.resolve(o);
    }

    @PluginMethod
    public void lock(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            try {
                getActivity().startLockTask();
                call.resolve();
            } catch (Exception e) {
                call.reject("Kunci layar gagal", e);
            }
        });
    }

    @PluginMethod
    public void unlock(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            try {
                getActivity().stopLockTask();
                call.resolve();
            } catch (Exception e) {
                call.reject("Buka kunci gagal", e);
            }
        });
    }

    /** Mode portrait (#353): layar tegak untuk acara yang tablet & kameranya dipasang berdiri, selain itu mendatar. */
    @PluginMethod
    public void orient(PluginCall call) {
        boolean portrait = Boolean.TRUE.equals(call.getBoolean("portrait", false));
        getActivity().runOnUiThread(() -> {
            getActivity().setRequestedOrientation(portrait
                ? ActivityInfo.SCREEN_ORIENTATION_SENSOR_PORTRAIT
                : ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE);
            call.resolve();
        });
    }
}
