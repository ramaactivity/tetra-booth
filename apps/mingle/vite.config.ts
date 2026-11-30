import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Dev di browser: /api diteruskan ke web lokal (pnpm dev --filter web) supaya tidak kena CORS.
// Di tablet, CapacitorHttp memakai HTTP native, jadi alamat penuh dipakai langsung (src/api.ts).
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { port: 5180, proxy: { "/api": "http://localhost:3000" } },
});
