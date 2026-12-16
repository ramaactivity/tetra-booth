package id.tetraphoto.mingle;

import android.content.ActivityNotFoundException;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.StatFs;
import android.provider.DocumentsContract;
import android.provider.MediaStore;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Memori & folder foto tablet (audit 16 Des, Rama: "di backstage harus ada stats remaining storage + tombol buka
 * folder di file manager"). Foto sesi disimpan di folder pribadi aplikasi (tidak terlihat file manager), jadi salinannya
 * ditulis ke Documents/Tetra Mingle/{acara}/{nomor ambil}/ lewat MediaStore (Android 10+, tanpa izin penyimpanan).
 * Salinan disalin langsung dari file aplikasi di sisi native, tidak lewat jembatan JavaScript.
 */
@CapacitorPlugin(name = "TabletFiles")
public class TabletFilesPlugin extends Plugin {
    static final String ROOT = "Documents/Tetra Mingle/";
    /** Salin di thread sendiri: thread plugin Capacitor dipakai bersama kamera, jangan tertahan menyalin foto 7 MB. */
    private final ExecutorService io = Executors.newSingleThreadExecutor();

    @PluginMethod
    public void space(PluginCall call) {
        StatFs s = new StatFs(getContext().getFilesDir().getAbsolutePath());
        JSObject o = new JSObject();
        o.put("free", s.getAvailableBytes());
        o.put("total", s.getTotalBytes());
        call.resolve(o);
    }

    /** Salin `src` (relatif ke folder data aplikasi) ke ROOT + `dir` + `name`; file yang sama ditimpa, bukan diduplikasi. */
    @PluginMethod
    public void publish(PluginCall call) {
        io.execute(() -> copy(call));
    }

    private void copy(PluginCall call) {
        String src = call.getString("src");
        String dir = call.getString("dir");
        String name = call.getString("name");
        if (src == null || dir == null || name == null || src.contains("..")) {
            call.reject("bad args");
            return;
        }
        File in = new File(getContext().getFilesDir(), src);
        if (!in.isFile()) {
            call.reject("missing");
            return;
        }
        String rel = ROOT + dir + "/";
        ContentResolver cr = getContext().getContentResolver();
        Uri coll = MediaStore.Files.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
        Uri uri = null;
        try (Cursor c = cr.query(
            coll,
            new String[] { MediaStore.MediaColumns._ID },
            MediaStore.MediaColumns.RELATIVE_PATH + "=? AND " + MediaStore.MediaColumns.DISPLAY_NAME + "=?",
            new String[] { rel, name },
            null
        )) {
            if (c != null && c.moveToFirst()) uri = Uri.withAppendedPath(coll, String.valueOf(c.getLong(0)));
        }
        try {
            if (uri == null) {
                ContentValues v = new ContentValues();
                v.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
                v.put(MediaStore.MediaColumns.MIME_TYPE, "image/jpeg");
                v.put(MediaStore.MediaColumns.RELATIVE_PATH, rel);
                v.put(MediaStore.MediaColumns.IS_PENDING, 1);
                uri = cr.insert(coll, v);
                if (uri == null) throw new IllegalStateException("insert gagal");
            }
            try (InputStream is = new FileInputStream(in); OutputStream os = cr.openOutputStream(uri, "wt")) {
                if (os == null) throw new IllegalStateException("tidak bisa menulis");
                byte[] buf = new byte[256 * 1024];
                int n;
                while ((n = is.read(buf)) > 0) os.write(buf, 0, n);
            }
            ContentValues done = new ContentValues();
            done.put(MediaStore.MediaColumns.IS_PENDING, 0);
            cr.update(uri, done, null, null);
            call.resolve();
        } catch (Exception e) {
            call.reject("salin gagal: " + e.getMessage(), e);
        }
    }

    /** Buka ROOT + `dir` di file manager bawaan (DocumentsUI); gagal = reject, JS menampilkan jalur foldernya. */
    @PluginMethod
    public void open(PluginCall call) {
        String dir = call.getString("dir", "");
        String doc = "primary:" + ROOT + (dir == null ? "" : dir);
        if (doc.endsWith("/")) doc = doc.substring(0, doc.length() - 1);
        Uri uri = DocumentsContract.buildDocumentUri("com.android.externalstorage.documents", doc);
        Intent i = new Intent(Intent.ACTION_VIEW);
        i.setDataAndType(uri, DocumentsContract.Document.MIME_TYPE_DIR);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_GRANT_READ_URI_PERMISSION);
        try {
            getActivity().startActivity(i);
            call.resolve();
        } catch (ActivityNotFoundException e) {
            call.reject("no file manager");
        } catch (Exception e) {
            call.reject(e.getMessage());
        }
    }
}
