import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "id.tetraphoto.mingle",
  appName: "Tetra Mingle",
  webDir: "dist",
  // fetch() lewat HTTP native: API booth tidak memasang CORS untuk origin WebView.
  plugins: { CapacitorHttp: { enabled: true } },
};

export default config;
