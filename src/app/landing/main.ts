import "../ds/tokens.css";
import "../ds/components.css";
import "./landing.css";
import "./privacidad.css";
import { installKeyboardModality } from "../ds/kbd";
import { applyTheme, darkQuery, guardarPref, KEY, readPref } from "../tema";
import { activarLanding } from "./activar";

// La landing suelta (landing.html), la que da el Worker en `/` sin sesión, y `/privacidad` (privacidad.html): sin React, sin
// router y sin service worker.
installKeyboardModality();

const aplicar = () => {
  const p = readPref();
  applyTheme(p === "system" ? (darkQuery().matches ? "dark" : "light") : p);
};
darkQuery().addEventListener("change", aplicar);
window.addEventListener("storage", (e) => e.key === KEY && aplicar());

const raiz = document.getElementById("landing");
if (raiz)
  activarLanding(raiz, {
    tema: (t, desde) => {
      applyTheme(t, desde);
      guardarPref(t);
    },
  });
