import { reducedMotion } from "./ds/util";

// Tema: claro, oscuro o el del sistema, sin React: lo usan la app (`theme.tsx`) y la landing. La preferencia se guarda
// en localStorage (`fa-theme`), como en el canvas; index.html y landing.html la aplican antes de pintar para que no
// haya un destello del otro tema.
export type ThemePref = "light" | "dark" | "system";
export type Theme = "light" | "dark";

export const KEY = "fa-theme";
export const isPref = (t: unknown): t is ThemePref =>
  t === "light" || t === "dark" || t === "system";

export function readPref(): ThemePref {
  try {
    const t = localStorage.getItem(KEY);
    return isPref(t) ? t : "system";
  } catch {
    return "system";
  }
}

export function guardarPref(t: ThemePref) {
  try {
    localStorage.setItem(KEY, t);
  } catch {
    /* sin almacenamiento: vale para esta sesión */
  }
}

export const darkQuery = () => window.matchMedia("(prefers-color-scheme: dark)");

// Color de la barra del sistema (PWA instalada, Safari, Chrome en Android): el fondo de la app en cada tema. En el
// teléfono la hoja ocupa toda la pantalla, así que es el de la hoja. Los mismos valores van en index.html.
const BARRA: Record<Theme, string> = { light: "#F6F5F2", dark: "#121110" };
const BARRA_TELEFONO: Record<Theme, string> = { light: "#FFFFFF", dark: "#1A1917" };
const telefono = () =>
  window.matchMedia("(max-width: 767px), (max-width: 1023px) and (pointer: coarse)").matches;

/** Aplica el tema en <html>. Con `from`, el nuevo se abre en círculo desde ese elemento (View Transitions). */
export function applyTheme(next: Theme, from?: HTMLElement | null) {
  const root = document.documentElement;
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", (telefono() ? BARRA_TELEFONO : BARRA)[next]);
  if (root.getAttribute("data-theme") === next) return;
  if (!from || !document.startViewTransition || reducedMotion()) {
    root.setAttribute("data-theme", next);
    return;
  }
  const r = from.getBoundingClientRect();
  const x = r.left + r.width / 2;
  const y = r.top + r.height / 2;
  const rad = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  root.classList.add("fa-vt");
  const vt = document.startViewTransition(() => root.setAttribute("data-theme", next));
  vt.ready
    .then(() => {
      root.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${rad}px at ${x}px ${y}px)`] },
        {
          duration: 560,
          easing: "cubic-bezier(0.2, 0, 0, 1)",
          pseudoElement: "::view-transition-new(root)",
        },
      );
    })
    .catch(() => {});
  vt.finished.finally(() => root.classList.remove("fa-vt"));
}
