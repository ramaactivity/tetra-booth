import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./index.css";
import { setupLog } from "./log";
import { registerStickerFonts } from "./sticker";

// Log dulu, supaya error saat app mulai pun tercatat (#410).
setupLog();
registerStickerFonts();

const root = document.getElementById("root");
if (!root) throw new Error("#root tidak ada");
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
