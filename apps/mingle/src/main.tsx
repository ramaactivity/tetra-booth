import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./index.css";
import { registerStickerFonts } from "./sticker";

registerStickerFonts();

const root = document.getElementById("root");
if (!root) throw new Error("#root tidak ada");
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
