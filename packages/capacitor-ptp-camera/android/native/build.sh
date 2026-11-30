#!/usr/bin/env bash
# Rakit libusb + libltdl + libgphoto2 (camlib ptp2 saja) untuk Android arm64.
# Hasil: ../src/main/jniLibs/arm64-v8a/*.so (tidak di-commit, LGPL: dikirim sebagai .so terpisah).
#
# Android tanpa root: app membuka kamera lewat UsbManager, lalu memberi fd ke
# gp_port_usb_set_sys_device(fd) sebelum gp_camera_init. libgphoto2 >= 2.5.33 sudah
# membungkusnya dengan libusb_wrap_sys_device + LIBUSB_OPTION_NO_DEVICE_DISCOVERY,
# jadi tidak perlu tambalan sendiri.
#
# Pakai: ANDROID_HOME=~/Library/Android/sdk ./build.sh
set -euo pipefail

LIBUSB_VER=1.0.30
LIBUSB_SHA=fea36f34f9156400209595e300840767ab1a385ede1dc7ee893015aea9c6dbaf
LIBTOOL_VER=2.5.4
LIBTOOL_SHA=f81f5860666b0bc7d84baddefa60d1cb9fa6fceb2398cc3baca6afaa60266675
GPHOTO_VER=2.5.34
GPHOTO_SHA=51993f5d9bfb6b4e5925cbbe5883085791bff6f81bcacb8ffe1b783ce76d586a

API=31 # Android 12: versi minimal Mingle sejak tablet Huawei HarmonyOS 4.3 (DECISIONS #347)
HERE="$(cd "$(dirname "$0")" && pwd)"
# autotools tidak tahan spasi di path (folder repo "TETRA BOOTH APP"), jadi build di luar repo.
WORK="${WORK:-${TMPDIR:-/tmp}/tetra-ptp-android}"
case "$WORK" in *" "*) echo "WORK tidak boleh mengandung spasi: $WORK" >&2; exit 1;; esac
OUT="$HERE/../src/main/jniLibs/arm64-v8a"
NDK="${ANDROID_NDK_HOME:-$(ls -d "${ANDROID_HOME:?set ANDROID_HOME}"/ndk/* | sort -V | tail -1)}"
TC="$NDK/toolchains/llvm/prebuilt/$(uname -s | tr A-Z a-z)-x86_64"
HOST=aarch64-linux-android
PREFIX="$WORK/prefix"

export CC="$TC/bin/$HOST$API-clang" CXX="$TC/bin/$HOST$API-clang++"
export AR="$TC/bin/llvm-ar" RANLIB="$TC/bin/llvm-ranlib" STRIP="$TC/bin/llvm-strip"
export PKG_CONFIG_LIBDIR="$PREFIX/lib/pkgconfig" PKG_CONFIG_PATH=""
export CPPFLAGS="-I$PREFIX/include" LDFLAGS="-L$PREFIX/lib -Wl,-z,max-page-size=16384"
JOBS=$(sysctl -n hw.ncpu 2>/dev/null || nproc)

fetch() { # url sha file
  [ -f "$WORK/$3" ] || curl -sSLf -o "$WORK/$3" "$1"
  echo "$2  $WORK/$3" | shasum -a 256 -c - >/dev/null || { echo "checksum salah: $3" >&2; rm -f "$WORK/$3"; exit 1; }
  tar -xf "$WORK/$3" -C "$WORK"
}

mkdir -p "$WORK" "$OUT"
fetch "https://github.com/libusb/libusb/releases/download/v$LIBUSB_VER/libusb-$LIBUSB_VER.tar.bz2" $LIBUSB_SHA libusb.tar.bz2
fetch "https://ftp.gnu.org/gnu/libtool/libtool-$LIBTOOL_VER.tar.xz" $LIBTOOL_SHA libtool.tar.xz
fetch "https://sourceforge.net/projects/gphoto/files/libgphoto/$GPHOTO_VER/libgphoto2-$GPHOTO_VER.tar.xz/download" $GPHOTO_SHA libgphoto2.tar.xz

cd "$WORK/libusb-$LIBUSB_VER"
./configure --host=$HOST --prefix="$PREFIX" --disable-udev --disable-static --enable-shared
make -j"$JOBS" install

cd "$WORK/libtool-$LIBTOOL_VER/libltdl"
./configure --host=$HOST --prefix="$PREFIX" --enable-ltdl-install --disable-static --enable-shared
make -j"$JOBS" install

cd "$WORK/libgphoto2-$GPHOTO_VER"
./configure --host=$HOST --prefix="$PREFIX" --disable-static --enable-shared \
  --with-camlibs=ptp2 --disable-nls --disable-rpath \
  --without-libxml-2.0 --without-libexif --without-libcurl --without-jpeg --without-gdlib \
  --with-ltdl-include="$PREFIX/include" --with-ltdl-lib="$PREFIX/lib"
make -j"$JOBS" install

# Android hanya mengemas file lib*.so tanpa nomor versi. Camlib & iolib diberi nama lib*
# dan dimuat dari nativeLibraryDir. Saat runtime (sebelum gp_* pertama, butuh
# extractNativeLibs/useLegacyPackaging supaya filenya ada di disk):
#   CAMLIBS=IOLIBS=<nativeLibraryDir>  CAMLIBS_PREFIX=libgp_camlib_  IOLIBS_PREFIX=libgp_iolib_
cp -L "$PREFIX/lib/libusb-1.0.so" "$PREFIX/lib/libltdl.so" "$PREFIX/lib/libgphoto2_port.so" "$PREFIX/lib/libgphoto2.so" "$OUT/"
cp -L "$PREFIX"/lib/libgphoto2/*/ptp2.so "$OUT/libgp_camlib_ptp2.so"
cp -L "$PREFIX"/lib/libgphoto2_port/*/usb1.so "$OUT/libgp_iolib_usb1.so"
# Jembatan JNI (com.tetraphoto.ptp.PtpNative) — kode Tetra sendiri, link dinamis ke LGPL.
"$CC" -shared -fPIC -O2 -Wall -Werror -I"$PREFIX/include" "$HERE/ptpcam.c" \
  -L"$OUT" -lgphoto2 -lgphoto2_port -llog -Wl,-z,max-page-size=16384 -o "$OUT/libtetraptp.so"
"$STRIP" --strip-unneeded "$OUT"/*.so
ls -la "$OUT"
