import type { IconName, NavItem, NavSection } from "../ds";

// El menú validado en el canvas (Fase 3): secciones, ítems, íconos y orden. Configuración no va acá:
// se entra desde el menú de tu cuenta, abajo.
export const SECTIONS: NavSection[] = [
  {
    id: "general",
    label: null,
    items: [
      { id: "dashboard", label: "Dashboard", icon: "widget-5", to: "/" },
      { id: "movimientos", label: "Movimientos", icon: "bill-list", to: "/movimientos" },
      { id: "confirmar", label: "A confirmar", icon: "check-circle", to: "/a-confirmar" },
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
    items: [
      { id: "familia", label: "Familia", icon: "users-group-rounded", to: "/familia" },
      { id: "agos", label: "Agos", icon: "user-circle", to: "/agos" },
    ],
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

/** Todas las pantallas con ruta: las del menú y Configuración. */
export const PANTALLAS: Pantalla[] = [
  ...SECTIONS.flatMap((s) => s.items),
  { id: "configuracion", label: "Configuración", icon: "settings", to: "/configuracion" },
];

// El orden del menú se puede cambiar arrastrando; se guarda por sección.
const KEY = "fa-menu";

export function ordenGuardado(): NavSection[] {
  let saved: Record<string, string[]> = {};
  try {
    saved = JSON.parse(localStorage.getItem(KEY) || "{}");
  } catch {
    /* sin orden guardado */
  }
  return SECTIONS.map((s) => {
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
