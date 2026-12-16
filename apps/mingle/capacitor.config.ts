import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "id.tetraphoto.mingle",
  appName: "Tetra Mingle",
  webDir: "dist",
  // fetch() lewat HTTP native: API booth tidak memasang CORS untuk origin WebView.
  plugins: { CapacitorHttp: { enabled: true } },
  // console.* juga ke logcat di APK rilis: tanpa ini jepretan gagal di tablet crew tidak terbaca (16 Des).
  loggingBehavior: "production",
};

export default config;
