// App uji MG1 (tidak dirilis): live view + foto dari tombol kamera lewat libgphoto2.
// .so dirakit dulu: ../android/native/build.sh
plugins { id("com.android.application") version "9.5.3" }

android {
    namespace = "com.tetraphoto.ptptest"
    compileSdk = 36
    defaultConfig {
        applicationId = "com.tetraphoto.ptptest"
        minSdk = 33
        targetSdk = 36
        versionCode = 1
        versionName = "0.1"
        ndk { abiFilters += "arm64-v8a" }
    }
    sourceSets["main"].jniLibs.directories += "../android/src/main/jniLibs"
    sourceSets["main"].java.directories += "../android/src/main/java" // PtpNative dipakai bersama app Mingle
    // libgphoto2 memuat camlib dari nativeLibraryDir lewat dlopen per file → harus diekstrak ke disk.
    packaging { jniLibs { useLegacyPackaging = true } }
}
