import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  applyTheme,
  darkQuery,
  guardarPref,
  isPref,
  KEY,
  readPref,
  type Theme,
  type ThemePref,
} from "./tema";

export type { Theme, ThemePref };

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
    guardarPref(next);
  }, []);

  const value = useMemo(() => ({ pref, theme, setPref }), [pref, theme, setPref]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useTheme() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useTheme va dentro de <ThemeProvider>");
  return c;
}
