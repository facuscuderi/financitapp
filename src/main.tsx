import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./app/App";
import { restaurarCache } from "./data";

const root = document.getElementById("root");
if (!root) throw new Error("No se encontró #root");

// Con la cache guardada ya cargada, la primera pantalla abre con lo último que se vio.
restaurarCache().then(() =>
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  ),
);
