import type { IconName, NavItem, NavSection, TabBarItem } from "../ds";

// El menú validado en el canvas (Fase 3): secciones, ítems, íconos y orden. Configuración no va acá:
// se entra desde el menú de tu cuenta, abajo.
export const SECTIONS: NavSection[] = [
  {
    id: "general",
    label: null,
    items: [
      { id: "dashboard", label: "Dashboard", icon: "widget-5", to: "/" },
      { id: "movimientos", label: "Movimientos", icon: "bill-list", to: "/movimientos" },
      { id: "confirmar", label: "Confirmaciones", icon: "check-circle", to: "/confirmaciones" },
    ],
  },
  {
    id: "gastos",
    label: "Gastos",
    items: [
      { id: "mes", label: "Gasto del mes", icon: "pie-chart-2", to: "/gasto-del-mes" },
      { id: "daily", label: "Daily", icon: "cart-large-minimalistic", to: "/daily" },
      { id: "fijos", label: "Recurrentes y fijos", icon: "refresh", to: "/fijos" },
      { id: "cuotas", label: "Cuotas", icon: "calendar", to: "/cuotas" },
    ],
  },
  {
    id: "compartido",
    label: "Compartido",
    // una pestaña por persona: las pone el Shell con `itemsDeCompartido`
    items: [],
  },
  {
    id: "patrimonio",
    label: "Patrimonio",
    items: [
      { id: "inversiones", label: "Inversiones", icon: "graph-up", to: "/inversiones" },
      { id: "cuentas", label: "Cuentas", icon: "wallet-2", to: "/cuentas" },
      { id: "freelance", label: "Freelance", icon: "document-text", to: "/freelance" },
    ],
  },
];

export interface Pantalla {
  id: string;
  label: string;
  icon?: IconName;
  to: string;
}

/** Todas las pantallas con ruta: las del menú, Configuración y Más (la del teléfono con el resto del menú). */
export const PANTALLAS: Pantalla[] = [
  ...SECTIONS.flatMap((s) => s.items),
  { id: "configuracion", label: "Configuración", icon: "settings", to: "/configuracion" },
  { id: "mas", label: "Más", icon: "hamburger-menu", to: "/mas" },
];

/** En la barra los nombres van cortos: con los del menú queda todo pegado (pedido de Facu, 24/12/2026). */
const CORTOS: Record<string, string> = {
  dashboard: "Inicio",
  confirmar: "Confirmar",
  mes: "Gastos",
  inversiones: "Cartera",
  mas: "Más",
};

/** La barra de abajo del teléfono, en orden. Lo que no está acá aparece en Más. */
export const BARRA: TabBarItem[] = Object.entries(CORTOS).flatMap(([id, label]) => {
  const p = PANTALLAS.find((x) => x.id === id);
  return p?.icon ? [{ ...p, icon: p.icon, label }] : [];
});

// El orden del menú se puede cambiar arrastrando; se guarda por sección.
const KEY = "fa-menu";

export function ordenGuardado(secciones: NavSection[]): NavSection[] {
  let saved: Record<string, string[]> = {};
  try {
    saved = JSON.parse(localStorage.getItem(KEY) || "{}");
  } catch {
    /* sin orden guardado */
  }
  return secciones.map((s) => {
    const ids = saved[s.id];
    if (!Array.isArray(ids)) return s;
    const pos = (it: NavItem) => {
      const i = ids.indexOf(it.id);
      return i < 0 ? ids.length : i;
    };
    return { ...s, items: s.items.slice().sort((a, b) => pos(a) - pos(b)) };
  });
}

export function guardarOrden(sectionId: string, items: NavItem[]) {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || "{}");
    saved[sectionId] = items.map((i) => i.id);
    localStorage.setItem(KEY, JSON.stringify(saved));
  } catch {
    /* sin almacenamiento */
  }
}
