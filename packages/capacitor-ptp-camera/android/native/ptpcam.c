// JNI tipis di atas libgphoto2 untuk com.tetraphoto.ptp.PtpNative.
// Semua fungsi WAJIB dipanggil dari satu thread yang sama (libgphoto2 tidak thread-safe).
// Error dikembalikan sebagai pesan (String) atau null, tidak pernah ditelan jadi data kosong.
#include <android/log.h>
#include <gphoto2/gphoto2.h>
#include <gphoto2/gphoto2-port.h>
#include <jni.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <strings.h>
#include <time.h>

#define TAG "TetraPtp"
#define LOGI(...) __android_log_print(ANDROID_LOG_INFO, TAG, __VA_ARGS__)

static GPContext *ctx;
static Camera *cam;
static char last_err[256];
static char out_dir[512];
static CameraAbilities abil;
// File terakhir yang sudah diserahkan ke app. Lumix GH5 mengulang ObjectAdded untuk file yang sama (uji 16 Des:
// PANA0033.JPG dilaporkan 15× dalam 7 dtk sesudah jepret dari layar) → tiap ulangan dulu diunduh lagi dan dianggap
// foto baru dari rana kamera: live view berkedip, slot berikutnya terisi foto yang sama.
static char last_file[256];

static void gp_to_logcat(GPLogLevel level, const char *domain, const char *str, void *data) {
  (void)data;
  __android_log_print(level == GP_LOG_ERROR ? ANDROID_LOG_ERROR : ANDROID_LOG_DEBUG, TAG, "%s: %s", domain, str);
}

static int fail(const char *what, int r) {
  snprintf(last_err, sizeof last_err, "%s: %s (%d)", what, gp_result_as_string(r), r);
  __android_log_print(ANDROID_LOG_ERROR, TAG, "%s", last_err);
  return r;
}

// Unduh satu file dari kamera ke out_dir; kembalikan path penuh (heap) atau NULL.
// Nama diberi awalan waktu (ms): libgphoto2 menamai capt0000.jpg dan nomornya mulai dari 0
// lagi setiap kamera disambung ulang, jadi tanpa awalan foto lama tertimpa.
static char *download(const char *folder, const char *name) {
  CameraFile *f;
  char path[1024];
  struct timespec ts;
  int r;
  clock_gettime(CLOCK_REALTIME, &ts);
  snprintf(path, sizeof path, "%s/%lld_%s", out_dir, (long long)ts.tv_sec * 1000 + ts.tv_nsec / 1000000, name);
  if ((r = gp_file_new(&f)) < GP_OK) { fail("gp_file_new", r); return NULL; }
  r = gp_camera_file_get(cam, folder, name, GP_FILE_TYPE_NORMAL, f, ctx);
  if (r >= GP_OK) r = gp_file_save(f, path);
  gp_file_unref(f);
  if (r < GP_OK) { fail("download", r); return NULL; }
  return strdup(path);
}

static jstring take_path(JNIEnv *env, char *p) {
  jstring s = p ? (*env)->NewStringUTF(env, p) : NULL;
  free(p);
  return s;
}

// libDir = nativeLibraryDir (camlib/iolib), outDir = folder foto.
// Kembalikan jumlah model kamera yang dikenal camlib (bukti camlib termuat), atau kode error < 0.
JNIEXPORT jint JNICALL Java_com_tetraphoto_ptp_PtpNative_init(JNIEnv *env, jclass cls, jstring libDir, jstring outDir, jboolean debug) {
  (void)cls;
  const char *lib = (*env)->GetStringUTFChars(env, libDir, NULL);
  const char *out = (*env)->GetStringUTFChars(env, outDir, NULL);
  setenv("CAMLIBS", lib, 1);
  setenv("IOLIBS", lib, 1);
  setenv("CAMLIBS_PREFIX", "libgp_camlib_", 1);
  setenv("IOLIBS_PREFIX", "libgp_iolib_", 1);
  snprintf(out_dir, sizeof out_dir, "%s", out);
  (*env)->ReleaseStringUTFChars(env, libDir, lib);
  (*env)->ReleaseStringUTFChars(env, outDir, out);
  static int logging;
  if (debug && !logging) logging = gp_log_add_func(GP_LOG_DEBUG, gp_to_logcat, NULL) >= 0;
  if (!ctx) ctx = gp_context_new();
  CameraAbilitiesList *al;
  int r = gp_abilities_list_new(&al);
  if (r < GP_OK) return fail("abilities_new", r);
  r = gp_abilities_list_load(al, ctx);
  if (r >= GP_OK) r = gp_abilities_list_count(al);
  gp_abilities_list_free(al);
  if (r < GP_OK) return fail("abilities_load", r);
  LOGI("camlib termuat: %d model", r);
  return r;
}

// fd dari UsbDeviceConnection.getFileDescriptor(). Kembalikan "Merek:Model" atau null (lihat lastError).
JNIEXPORT jstring JNICALL Java_com_tetraphoto_ptp_PtpNative_open(JNIEnv *env, jclass cls, jint fd) {
  (void)cls;
  CameraAbilities a;
  int r;
  if (cam) { gp_camera_exit(cam, ctx); gp_camera_unref(cam); cam = NULL; }
  if ((r = gp_port_usb_set_sys_device(fd)) < GP_OK) { fail("set_sys_device", r); return NULL; }
  if ((r = gp_camera_new(&cam)) < GP_OK) { fail("gp_camera_new", r); return NULL; }
  if ((r = gp_camera_init(cam, ctx)) < GP_OK) {
    fail("gp_camera_init", r);
    gp_camera_unref(cam);
    cam = NULL;
    return NULL;
  }
  if ((r = gp_camera_get_abilities(cam, &a)) < GP_OK) { fail("get_abilities", r); return NULL; }
  abil = a;
  LOGI("terbuka: %s", a.model);
  return (*env)->NewStringUTF(env, a.model);
}

// Satu frame live view (JPEG) atau null.
JNIEXPORT jbyteArray JNICALL Java_com_tetraphoto_ptp_PtpNative_preview(JNIEnv *env, jclass cls) {
  (void)cls;
  CameraFile *f;
  const char *data;
  unsigned long size;
  jbyteArray arr = NULL;
  int r;
  if (!cam) return NULL;
  if ((r = gp_file_new(&f)) < GP_OK) { fail("gp_file_new", r); return NULL; }
  r = gp_camera_capture_preview(cam, f, ctx);
  if (r >= GP_OK) r = gp_file_get_data_and_size(f, &data, &size);
  if (r >= GP_OK) {
    arr = (*env)->NewByteArray(env, (jsize)size);
    (*env)->SetByteArrayRegion(env, arr, 0, (jsize)size, (const jbyte *)data);
  } else {
    fail("preview", r);
  }
  gp_file_unref(f);
  return arr;
}

// Tunggu event kamera sampai timeoutMs. Foto dari tombol kamera → diunduh, kembalikan path; selain itu null.
JNIEXPORT jstring JNICALL Java_com_tetraphoto_ptp_PtpNative_pollFile(JNIEnv *env, jclass cls, jint timeoutMs) {
  (void)cls;
  CameraEventType type;
  void *data = NULL;
  char *path = NULL;
  int r;
  if (!cam) return NULL;
  last_err[0] = 0; // lastError() setelah pollFile = error panggilan ini saja (Java memeriksa -52)
  if ((r = gp_camera_wait_for_event(cam, timeoutMs, &type, &data, ctx)) < GP_OK) { fail("wait_for_event", r); return NULL; }
  if (type == GP_EVENT_FILE_ADDED) {
    CameraFilePath *p = data;
    const char *dot = strrchr(p->name, '.');
    char full[sizeof last_file];
    snprintf(full, sizeof full, "%s/%s", p->folder, p->name);
    if (!strcmp(full, last_file)) {
      LOGI("file sama dilewati: %s", full);
    } else if (dot && (!strcasecmp(dot, ".jpg") || !strcasecmp(dot, ".jpeg"))) {
      LOGI("file baru: %s", full);
      path = download(p->folder, p->name);
      if (path) snprintf(last_file, sizeof last_file, "%s", full);
    } else {
      LOGI("file baru: %s", full);
      if (asprintf(&path, "?%s", p->name) < 0) path = NULL; // RAW dari RAW+JPEG dilewati; "?" = bukan JPEG
    }
  }
  free(data);
  return take_path(env, path);
}

// Jepret dari layar; kembalikan path file atau null.
JNIEXPORT jstring JNICALL Java_com_tetraphoto_ptp_PtpNative_capture(JNIEnv *env, jclass cls) {
  (void)cls;
  CameraFilePath p;
  int r;
  if (!cam) return NULL;
  if ((r = gp_camera_capture(cam, GP_CAPTURE_IMAGE, &p, ctx)) < GP_OK) { fail("capture", r); return NULL; }
  snprintf(last_file, sizeof last_file, "%s/%s", p.folder, p.name);
  return take_path(env, download(p.folder, p.name));
}

JNIEXPORT jstring JNICALL Java_com_tetraphoto_ptp_PtpNative_lastError(JNIEnv *env, jclass cls) {
  (void)cls;
  return (*env)->NewStringUTF(env, last_err);
}

JNIEXPORT void JNICALL Java_com_tetraphoto_ptp_PtpNative_close(JNIEnv *env, jclass cls) {
  (void)env; (void)cls;
  if (cam) { gp_camera_exit(cam, ctx); gp_camera_unref(cam); cam = NULL; }
}

// Kemampuan kamera dari daftar libgphoto2: bit 1 = jepret, 2 = live view, 4 = picu tanpa tunggu file.
JNIEXPORT jint JNICALL Java_com_tetraphoto_ptp_PtpNative_caps(JNIEnv *env, jclass cls) {
  (void)env; (void)cls;
  if (!cam) return 0;
  return ((abil.operations & GP_OPERATION_CAPTURE_IMAGE) ? 1 : 0) |
         ((abil.operations & GP_OPERATION_CAPTURE_PREVIEW) ? 2 : 0) |
         ((abil.operations & GP_OPERATION_TRIGGER_CAPTURE) ? 4 : 0);
}

// Baca satu setelan kamera (nama widget gphoto2, mis. "batterylevel") sebagai teks; null kalau gagal.
JNIEXPORT jstring JNICALL Java_com_tetraphoto_ptp_PtpNative_getConfig(JNIEnv *env, jclass cls, jstring jname) {
  (void)cls;
  CameraWidget *w = NULL;
  CameraWidgetType t;
  char buf[256] = "";
  int r;
  if (!cam) return NULL;
  const char *name = (*env)->GetStringUTFChars(env, jname, NULL);
  r = gp_camera_get_single_config(cam, name, &w, ctx);
  if (r < GP_OK) fail(name, r);
  (*env)->ReleaseStringUTFChars(env, jname, name);
  if (r < GP_OK) return NULL;
  gp_widget_get_type(w, &t);
  if (t == GP_WIDGET_TEXT || t == GP_WIDGET_RADIO || t == GP_WIDGET_MENU) {
    const char *v = NULL;
    gp_widget_get_value(w, &v);
    snprintf(buf, sizeof buf, "%s", v ? v : "");
  } else if (t == GP_WIDGET_TOGGLE || t == GP_WIDGET_DATE) {
    int v = 0;
    gp_widget_get_value(w, &v);
    snprintf(buf, sizeof buf, "%d", v);
  } else if (t == GP_WIDGET_RANGE) {
    float v = 0;
    gp_widget_get_value(w, &v);
    snprintf(buf, sizeof buf, "%g", v);
  }
  gp_widget_free(w);
  return (*env)->NewStringUTF(env, buf);
}

// Setelan pilihan (ISO, shutter, …) untuk Backstage: "nilai\x1fpilihan1\x1fpilihan2…"; null kalau kamera tidak
// punya setelan itu atau bukan pilihan (radio/menu).
JNIEXPORT jstring JNICALL Java_com_tetraphoto_ptp_PtpNative_describe(JNIEnv *env, jclass cls, jstring jname) {
  (void)cls;
  CameraWidget *w = NULL;
  CameraWidgetType t;
  char buf[4096];
  const char *v = NULL;
  size_t n;
  int r, i, count;
  if (!cam) return NULL;
  const char *name = (*env)->GetStringUTFChars(env, jname, NULL);
  r = gp_camera_get_single_config(cam, name, &w, ctx);
  (*env)->ReleaseStringUTFChars(env, jname, name);
  if (r < GP_OK) return NULL; // setelan tidak ada di kamera ini: wajar, bukan error
  gp_widget_get_type(w, &t);
  if (t != GP_WIDGET_RADIO && t != GP_WIDGET_MENU) { gp_widget_free(w); return NULL; }
  gp_widget_get_value(w, &v);
  n = (size_t)snprintf(buf, sizeof buf, "%s", v ? v : "");
  count = gp_widget_count_choices(w);
  for (i = 0; i < count && n < sizeof buf; i++) {
    const char *c = NULL;
    if (gp_widget_get_choice(w, i, &c) >= GP_OK && c) n += (size_t)snprintf(buf + n, sizeof buf - n, "\x1f%s", c);
  }
  gp_widget_free(w);
  return (*env)->NewStringUTF(env, buf);
}

// Ubah satu setelan kamera (mis. "output" = "TFT + PC"). Kembalikan kode gphoto2 (>= 0 berhasil).
JNIEXPORT jint JNICALL Java_com_tetraphoto_ptp_PtpNative_setConfig(JNIEnv *env, jclass cls, jstring jname, jstring jvalue) {
  (void)cls;
  CameraWidget *w = NULL;
  CameraWidgetType t;
  int r;
  if (!cam) return GP_ERROR_CAMERA_ERROR;
  const char *name = (*env)->GetStringUTFChars(env, jname, NULL);
  const char *value = (*env)->GetStringUTFChars(env, jvalue, NULL);
  r = gp_camera_get_single_config(cam, name, &w, ctx);
  if (r >= GP_OK) {
    gp_widget_get_type(w, &t);
    if (t == GP_WIDGET_TOGGLE || t == GP_WIDGET_DATE) {
      int v = atoi(value);
      r = gp_widget_set_value(w, &v);
    } else if (t == GP_WIDGET_RANGE) {
      float v = (float)atof(value);
      r = gp_widget_set_value(w, &v);
    } else {
      r = gp_widget_set_value(w, value);
    }
    if (r >= GP_OK) r = gp_camera_set_single_config(cam, name, w, ctx);
    gp_widget_free(w);
  }
  if (r < GP_OK) fail(name, r);
  else LOGI("setelan %s = %s", name, value);
  (*env)->ReleaseStringUTFChars(env, jname, name);
  (*env)->ReleaseStringUTFChars(env, jvalue, value);
  return r;
}
