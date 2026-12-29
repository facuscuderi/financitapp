/** Qué se muestra en Configuración, Avisos, según dónde está abierta la app. La parte del navegador, en `src/data/avisos.ts`. */

/** Lo que hace falta del navegador para saber dónde estamos. */
export interface Navegador {
  userAgent: string;
  maxTouchPoints: number;
}

/** «iPhone» o «iPad»; null en cualquier otro. Un iPad se presenta como una Mac: lo delata que se toca. */
export function deApple({ userAgent, maxTouchPoints }: Navegador): "iPhone" | "iPad" | null {
  if (/iPhone|iPod/.test(userAgent)) return "iPhone";
  if (/iPad/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1)) return "iPad";
  return null;
}

/** Los avisos llegaron en iOS 16.4. Un iPad que se presenta como Mac no dice su versión: se supone que alcanza. */
function iosAlcanza({ userAgent }: Navegador): boolean {
  const [, mayor, menor] = /OS (\d+)_(\d+)/.exec(userAgent) ?? [];
  if (!mayor) return true;
  return Number(mayor) > 16 || (Number(mayor) === 16 && Number(menor) >= 4);
}

const NAVEGADORES: [RegExp, string][] = [
  [/Edg(A|iOS)?\//, "Edge"],
  [/OPR\//, "Opera"],
  [/SamsungBrowser\//, "Samsung Internet"],
  [/Firefox\//, "Firefox"],
  [/Chrome\//, "Chrome"],
  [/Safari\//, "Safari"],
];
const SISTEMAS: [RegExp, string][] = [
  [/Android/, "Android"],
  [/Windows/, "Windows"],
  [/Macintosh/, "Mac"],
  [/CrOS/, "Chromebook"],
  [/Linux/, "Linux"],
];

/** Con qué nombre se guarda este dispositivo: «iPhone», «Chrome en Mac». */
export function nombreDelDispositivo(n: Navegador): string {
  const apple = deApple(n);
  if (apple) return apple;
  const cual = (lista: [RegExp, string][]) => lista.find(([re]) => re.test(n.userAgent))?.[1];
  const sistema = cual(SISTEMAS);
  return `${cual(NAVEGADORES) ?? "Navegador"}${sistema ? ` en ${sistema}` : ""}`;
}

/** Para una oración: «Sacaste el iPhone», «Sacaste Chrome en Mac». */
export const conArticulo = (nombre: string) =>
  /^iP(hone|ad)$/.test(nombre) ? `el ${nombre}` : nombre;

/** Si este navegador trae lo que hace falta. En una pestaña de Safari del iPhone, no. */
export const puedeRecibir = () =>
  "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

/** Abierta desde el inicio del teléfono, no en una pestaña. */
export const instalada = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  (navigator as { standalone?: boolean }).standalone === true;

export type EstadoDeAvisos =
  | "activos"
  | "apagados"
  /** Se rechazó el permiso: solo se cambia afuera de la app. */
  | "bloqueados"
  /** iPhone o iPad en una pestaña: primero hay que poner la app en el inicio. */
  | "sin-instalar"
  /** Este navegador no puede. */
  | "no-disponible"
  /** Los apagamos nosotros: el Worker no tiene la clave. */
  | "caidos";

export interface Situacion {
  navegador: Navegador;
  /** Si el navegador trae lo que hace falta (service worker, push y permiso). */
  puede: boolean;
  /** Abierta desde el inicio del teléfono, no en una pestaña. */
  instalada: boolean;
  permiso: NotificationPermission;
  /** Si este dispositivo está dado de alta en tu cuenta. */
  activo: boolean;
  /** Si el Worker contestó que no están disponibles. */
  caidos: boolean;
}

export function estadoDeAvisos(s: Situacion): EstadoDeAvisos {
  if (!s.puede)
    return deApple(s.navegador) && !s.instalada && iosAlcanza(s.navegador)
      ? "sin-instalar"
      : "no-disponible";
  if (s.permiso === "denied") return "bloqueados";
  if (s.activo) return "activos";
  return s.caidos ? "caidos" : "apagados";
}

/** iPhone o iPad en una pestaña: para que le lleguen, primero hay que poner Financitapp en el inicio. */
export const faltaInstalar = () =>
  estadoDeAvisos({
    navegador: navigator,
    puede: puedeRecibir(),
    instalada: instalada(),
    permiso: "default",
    activo: false,
    caidos: false,
  }) === "sin-instalar";

/** Lo que se dice al terminar de activarlas desde una oferta; null si no hay nada para decir. */
export function comoQuedaron(estado: EstadoDeAvisos, navegador: Navegador) {
  if (estado === "activos")
    return {
      icon: "check-circle" as const,
      message: `Listo, te llegan a este ${deApple(navegador) ?? "dispositivo"}`,
    };
  if (estado === "bloqueados")
    return {
      icon: "close-circle" as const,
      message: "Quedaron bloqueadas. En Configuración está cómo permitirlas.",
    };
  return null;
}
