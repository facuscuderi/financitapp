import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { reducedMotion } from "./ds/util";

// Tema: claro, oscuro o el del sistema. La preferencia se guarda en localStorage (`fa-theme`), como en el canvas;
// index.html la aplica antes de pintar para que no haya un destello del otro tema.
export type ThemePref = "light" | "dark" | "system";
export type Theme = "light" | "dark";

const KEY = "fa-theme";
const isPref = (t: unknown): t is ThemePref => t === "light" || t === "dark" || t === "system";

function readPref(): ThemePref {
  try {
    const t = localStorage.getItem(KEY);
    return isPref(t) ? t : "system";
  } catch {
    return "system";
  }
}

const darkQuery = () => window.matchMedia("(prefers-color-scheme: dark)");

// Color de la barra del sistema (PWA instalada, Safari, Chrome en Android): el fondo de la app en cada tema. En el
// teléfono la hoja ocupa toda la pantalla, así que es el de la hoja. Los mismos valores van en index.html.
const BARRA: Record<Theme, string> = { light: "#F6F5F2", dark: "#121110" };
const BARRA_TELEFONO: Record<Theme, string> = { light: "#FFFFFF", dark: "#1A1917" };
const telefono = () =>
  window.matchMedia("(max-width: 767px), (max-width: 1023px) and (pointer: coarse)").matches;

/** Aplica el tema en <html>. Con `from`, el nuevo se abre en círculo desde ese elemento (View Transitions). */
function applyTheme(next: Theme, from?: HTMLElement | null) {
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

interface ThemeCtx {
  pref: ThemePref;
  theme: Theme;
  setPref: (pref: ThemePref, from?: HTMLElement | null) => void;
}

const Ctx = createContext<ThemeCtx | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [pref, setPrefState] = useState<ThemePref>(readPref);
  const [sysDark, setSysDark] = useState(() => darkQuery().matches);
  const theme: Theme = pref === "system" ? (sysDark ? "dark" : "light") : pref;

  useEffect(() => {
    const mq = darkQuery();
    const onMq = () => setSysDark(mq.matches);
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY && isPref(e.newValue)) setPrefState(e.newValue);
    };
    mq.addEventListener("change", onMq);
    window.addEventListener("storage", onStorage);
    return () => {
      mq.removeEventListener("change", onMq);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  useEffect(() => applyTheme(theme), [theme]);

  const setPref = useCallback((next: ThemePref, from?: HTMLElement | null) => {
    const resolved: Theme = next === "system" ? (darkQuery().matches ? "dark" : "light") : next;
    applyTheme(resolved, from);
    setPrefState(next);
    try {
      localStorage.setItem(KEY, next);
    } catch {
      /* sin almacenamiento: vale para esta sesión */
    }
  }, []);

  const value = useMemo(() => ({ pref, theme, setPref }), [pref, theme, setPref]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useTheme() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useTheme va dentro de <ThemeProvider>");
  return c;
}
