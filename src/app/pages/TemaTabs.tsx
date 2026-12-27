import { type TabItem, Tabs } from "../ds";
import { type ThemePref, useTheme } from "../theme";

const TEMAS: TabItem[] = [
  { value: "light", label: "Claro", icon: "sun-2" },
  { value: "dark", label: "Oscuro", icon: "moon" },
  { value: "system", label: "Sistema", icon: "monitor" },
];

/** El tema: en Configuración y, en el teléfono, en Más. */
export function TemaTabs() {
  const { pref, setPref } = useTheme();
  return (
    <Tabs
      items={TEMAS}
      value={pref}
      onChange={(v) => setPref(v as ThemePref)}
      variant="segmented"
      aria-label="Tema"
    />
  );
}
