/**
 * Lo que muestra el panel de administración (`/admin`, pantalla `pages/Admin.tsx`) a partir de lo que dan las funciones
 * de la base (`src/data/admin.ts`). Puro, con tests. Acá no hay plata: solo personas, veces y horas.
 */
import type {
  ActivosDelDia,
  CargasAdmin,
  PantallaAdmin,
  ResumenAdmin,
  TablaAdmin,
  TareaAdmin,
  UsuarioAdmin,
} from "../data/admin";
import { type Mes, mesDe, partesDeFecha, sumarMeses } from "../domain";
import type { IconName } from "./ds/Icon";
import { cuandoLlego, fechaCorta, hoy, MESES, nombreMes } from "./formato";
import { PANTALLAS } from "./shell/nav";

const DIA = 864e5;
const MINUTO = 60_000;

/** «Sofía», «Sofía e Ignacio», «Sofía, Bruno y Ana». */
export function enLista(xs: readonly string[]): string {
  const ultimo = xs.at(-1) ?? "";
  if (xs.length < 2) return ultimo;
  return `${xs.slice(0, -1).join(", ")} ${/^h?i(?![aeou])/i.test(ultimo) ? "e" : "y"} ${ultimo}`;
}

/** «21 de noviembre», con el año si es otro. */
export function diaLargo(iso: string, ahora = new Date()): string {
  const { anio, mes, dia } = partesDeFecha(iso.length > 10 ? hoy(new Date(iso)) : iso);
  return `${dia} de ${MESES[mes - 1]}${anio === ahora.getFullYear() ? "" : ` de ${anio}`}`;
}

/** El nombre o, si todavía no lo puso, su mail. */
export const nombreDe = (u: UsuarioAdmin, yo?: string | null) =>
  `${u.nombre?.trim() || u.mail}${u.id === yo ? " (vos)" : ""}`;
const corto = (u: UsuarioAdmin) => u.nombre?.trim().split(" ")[0] || u.mail;

const CONEXIONES: Record<string, string> = {
  mercado_pago: "Mercado Pago",
  santander: "Santander",
  binance: "Binance",
};
export const conexionesDe = (u: UsuarioAdmin) =>
  u.conexiones.map((c) => CONEXIONES[c] ?? c).join(", ") || "Ninguna";

// ---- Resumen ----

export interface FilaResumen {
  titulo: string;
  dato: string;
  n: number;
}

/** Lo que va al lado del número grande. */
export function filasDelResumen(
  r: ResumenAdmin,
  usuarios: readonly UsuarioAdmin[],
  ahora = new Date(),
): FilaResumen[] {
  const mes = mesDe(hoy(ahora));
  const altas = usuarios.filter((u) => mesDe(hoy(new Date(u.alta))) === mes);
  return [
    { titulo: "Activos hoy", dato: "", n: r.activos_hoy },
    { titulo: "Activos en los últimos 7 días", dato: "", n: r.activos_7_dias },
    {
      titulo: `Altas en ${nombreMes(mes)}`,
      dato: altas.length > 3 ? "" : enLista(altas.map(corto)),
      n: altas.length,
    },
    { titulo: "Movimientos cargados en 30 días", dato: "", n: r.movimientos_30_dias },
  ];
}

/** «De 12 usuarios. En todo noviembre, 10.» El mes anterior va solo si había registro, y desde qué día si no fue entero. */
export function notaDeActivos(r: ResumenAdmin, ahora = new Date()): string {
  if (r.usuarios <= 1) return "Por ahora sos el único usuario.";
  const de = `De ${r.usuarios} usuarios.`;
  const mes = mesDe(hoy(ahora));
  const antes = sumarMeses(mes, -1);
  if (!r.uso_desde || r.uso_desde >= `${mes}-01`) return de;
  const cuando =
    r.uso_desde <= `${antes}-01`
      ? `En todo ${nombreMes(antes)}`
      : `En ${nombreMes(antes)}, desde el ${partesDeFecha(r.uso_desde).dia}`;
  return `${de} ${cuando}, ${r.activos_mes_anterior}.`;
}

export function puntosDeActivos(dias: readonly ActivosDelDia[]) {
  return dias.map((d) => ({
    label: fechaCorta(d.dia),
    title: fechaCorta(d.dia),
    value: d.activos,
  }));
}

/** «Últimos 30 días», o desde cuándo si el registro es más nuevo. */
export const periodoDeActivos = (dias: readonly ActivosDelDia[], ahora = new Date()) =>
  dias.length >= 30 || !dias[0] ? "Últimos 30 días" : `Desde el ${diaLargo(dias[0].dia, ahora)}`;

// ---- Tareas ----

interface Tarea {
  nombre: string;
  icono: IconName;
  cada: string;
  /** Pasado este rato sin una pasada, algo la frenó: una tarea que no corre no llega a anotar que falló. */
  tope: number;
  para: "Todos" | "Tu cuenta";
}
const TAREAS: Record<string, Tarea> = {
  precios: {
    nombre: "Precios del mercado",
    icono: "graph-up",
    cada: "Cada 15 minutos",
    tope: 60 * MINUTO,
    para: "Todos",
  },
  cierre: {
    nombre: "Cierre del día",
    icono: "history",
    cada: "Una vez por día",
    tope: DIA + 60 * MINUTO,
    para: "Todos",
  },
  mercado_pago: {
    nombre: "Mercado Pago",
    icono: "refresh",
    cada: "Cada 10 minutos",
    tope: 60 * MINUTO,
    para: "Tu cuenta",
  },
  binance: {
    nombre: "Binance",
    icono: "refresh",
    cada: "Cada 5 minutos",
    tope: 60 * MINUTO,
    para: "Tu cuenta",
  },
  nexo: {
    nombre: "Intereses de Nexo",
    icono: "sale",
    cada: "Una vez por día",
    tope: DIA + 60 * MINUTO,
    para: "Tu cuenta",
  },
};

export type EstadoDeTarea = "Al día" | "Con fallas" | "Atrasada" | "Sin datos";

export interface FilaTarea {
  id: string;
  tarea: string;
  icono: IconName;
  para: string;
  cada: string;
  ultima: string;
  estado: EstadoDeTarea;
  fallas: string[];
  [k: string]: unknown;
}

/** Todas las tareas, también una que nunca dejó nada anotado. */
export function filasDeTareas(datos: readonly TareaAdmin[], ahora = new Date()): FilaTarea[] {
  return Object.entries(TAREAS).map(([id, t]) => {
    const d = datos.find((x) => x.nombre === id);
    // Binance solo anota cuándo quedó al día: si falla, esa hora se queda atrás
    const pasada = d?.ultima_at ?? d?.ultima_ok_at;
    const estado: EstadoDeTarea = !pasada
      ? "Sin datos"
      : ahora.getTime() - Date.parse(pasada) > t.tope
        ? "Atrasada"
        : d?.fallas.length
          ? "Con fallas"
          : "Al día";
    return {
      id,
      tarea: t.nombre,
      icono: t.icono,
      para: t.para,
      cada: t.cada,
      ultima: d?.ultima_ok_at ? cuandoLlego(d.ultima_ok_at, ahora) : "Todavía ninguna",
      estado,
      fallas: d?.fallas ?? [],
    };
  });
}

const enProblemas = (t: FilaTarea) => t.estado === "Con fallas" || t.estado === "Atrasada";

export function notaDeTareas(filas: readonly FilaTarea[]): string {
  const n = filas.filter(enProblemas).length;
  if (n) return n === 1 ? "Una para revisar" : `${n} para revisar`;
  return filas.some((t) => t.estado === "Sin datos") ? "" : "Todas al día";
}

// ---- Para atender ----

export type Seccion = "resumen" | "usuarios" | "uso" | "sistema";

export interface Pendiente {
  id: string;
  icono: IconName;
  texto: string;
  dato: string;
  ver: string;
  seccion: Seccion;
}

/** Un mail sin leer se avisa una semana: no hay forma de marcarlo como visto. */
const DIAS_DE_MAIL = 7;
/** Desde cuántos días sin entrar se avisa. */
const DIAS_SIN_ENTRAR = 14;

const minuscula = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** Lo que pide que hagas algo, primero lo que está roto. */
export function paraAtender(
  usuarios: readonly UsuarioAdmin[],
  tareas: readonly FilaTarea[],
  yo: string | null,
  ahora = new Date(),
): Pendiente[] {
  const hace = (iso: string) => (ahora.getTime() - Date.parse(iso)) / DIA;
  const mails = usuarios.flatMap((u): Pendiente[] =>
    u.mail_sin_leer_at && hace(u.mail_sin_leer_at) < DIAS_DE_MAIL
      ? [
          {
            id: `mail:${u.id}`,
            icono: "letter",
            texto:
              u.mails_sin_leer > 1
                ? `No se pudieron leer ${u.mails_sin_leer} mails de Santander`
                : "No se pudo leer un mail de Santander",
            dato: `${nombreDe(u, yo)}, ${minuscula(cuandoLlego(u.mail_sin_leer_at, ahora))}`,
            ver: "Ver sistema",
            seccion: "sistema",
          },
        ]
      : [],
  );
  const conFallas = tareas.filter(enProblemas).map(
    (t): Pendiente => ({
      id: `tarea:${t.id}`,
      icono: t.icono,
      texto: `La tarea «${t.tarea}» ${t.estado === "Atrasada" ? "no corre cuando debería" : "tuvo fallas"}`,
      dato:
        t.ultima === "Todavía ninguna"
          ? "Todavía no anduvo ninguna vez"
          : `La última que anduvo, ${minuscula(t.ultima)}`,
      ver: "Ver sistema",
      seccion: "sistema",
    }),
  );
  const otros = usuarios.filter((u) => u.id !== yo);
  const sin = otros.filter((u) => !u.aceptada_at);
  const sinAceptar: Pendiente[] = sin.length
    ? [
        {
          id: "aceptar",
          icono: "lock-keyhole-minimalistic",
          texto:
            sin.length === 1
              ? "Un usuario sin aceptar que veas sus datos"
              : `${sin.length} usuarios sin aceptar que veas sus datos`,
          dato: sin.length > 2 ? "" : enLista(sin.map((u) => nombreDe(u))),
          ver: "Ver usuarios",
          seccion: "usuarios",
        },
      ]
    : [];
  const lejos = otros.filter((u) => hace(u.ultima_at ?? u.alta) >= DIAS_SIN_ENTRAR);
  const sinEntrar: Pendiente[] =
    lejos.length > 3
      ? [
          {
            id: "lejos",
            icono: "clock-circle",
            texto: `${lejos.length} usuarios no entran hace más de ${DIAS_SIN_ENTRAR} días`,
            dato: "",
            ver: "Ver usuarios",
            seccion: "usuarios",
          },
        ]
      : lejos.map((u) => ({
          id: `lejos:${u.id}`,
          icono: "clock-circle",
          texto: u.ultima_at
            ? `${nombreDe(u)} no entra hace ${Math.floor(hace(u.ultima_at))} días`
            : `${nombreDe(u)} todavía no entró`,
          dato: u.ultima_at
            ? `Desde el ${diaLargo(u.ultima_at, ahora)}`
            : `Se dio de alta el ${diaLargo(u.alta, ahora)}`,
          ver: "Ver usuarios",
          seccion: "usuarios",
        }));
  return [...mails, ...conFallas, ...sinAceptar, ...sinEntrar];
}

// ---- Uso ----

export const porciento = (parte: number, total: number) =>
  `${total ? Math.round((parte / total) * 100) : 0} %`;

export interface FilaPantalla {
  id: string;
  pantalla: string;
  icono: IconName;
  personas: number;
  telefono: string;
  veces: number;
  [k: string]: unknown;
}

export function filasDePantallas(datos: readonly PantallaAdmin[]) {
  const filas = datos.map((d): FilaPantalla => {
    // la cuenta con cada persona no está en el menú con nombre propio
    const p = PANTALLAS.find((x) => x.id === d.pantalla) ?? {
      label: d.pantalla === "persona" ? "Compartido" : d.pantalla,
      icon: "user-circle" as const,
    };
    return {
      id: d.pantalla,
      pantalla: p.label,
      icono: p.icon ?? "widget-5",
      personas: d.personas,
      telefono: porciento(d.telefono, d.veces),
      veces: d.veces,
    };
  });
  const total = datos.reduce((s, d) => s + d.veces, 0);
  const telefono = datos.reduce((s, d) => s + d.telefono, 0);
  return { filas, total, telefono };
}

const ORIGENES: { nombre: string; icono: IconName; es: (origen: string) => boolean }[] = [
  { nombre: "Por mail del banco", icono: "letter", es: (o) => o.startsWith("mail_") },
  { nombre: "Mercado Pago", icono: "refresh", es: (o) => o === "mercado_pago" },
  { nombre: "Apple Pay", icono: "card", es: (o) => o === "apple_pay" },
];

/** Cómo entraron los movimientos de los últimos 30 días. Lo que no llega solo es a mano. */
export function comoEntran(cargas: readonly CargasAdmin[]) {
  const suma = (es: (o: string) => boolean) =>
    cargas.reduce((s, c) => s + (es(c.origen) ? c.en_30_dias : 0), 0);
  const total = suma(() => true);
  return [
    {
      nombre: "A mano",
      icono: "pen" as IconName,
      n: suma((o) => !ORIGENES.some((x) => x.es(o))),
    },
    ...ORIGENES.map((o) => ({ nombre: o.nombre, icono: o.icono, n: suma(o.es) })),
  ].map((x) => ({ ...x, pct: porciento(x.n, total) }));
}

/** Las barras por mes: desde el primero con algo hasta este, con los vacíos en cero. */
export function cargasPorMes(cargas: readonly CargasAdmin[], ahora = new Date()) {
  const actual = mesDe(hoy(ahora));
  const primero = cargas.reduce((m, c) => (c.mes < m ? c.mes : m), actual as string);
  const meses: Mes[] = [];
  for (let m = primero as Mes; m <= actual; m = sumarMeses(m, 1)) meses.push(m);
  return meses.map((m) => {
    const label = nombreMes(m).slice(0, 3);
    return {
      label,
      title: `${label} ${m.slice(0, 4)}${m === actual ? ", hasta hoy" : ""}`,
      value: cargas.reduce((s, c) => s + (c.mes === m ? c.cargados : 0), 0),
    };
  });
}

// ---- Base de datos ----

const MB = 1024 * 1024;
/** Lo que da el plan gratis de Supabase. */
const TOPE = 500 * MB;
const mostrarMb = (b: number) =>
  `${(b / MB).toLocaleString("es-AR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} MB`;

const CUANTAS = 6;
const TABLAS: Record<string, string> = {
  fijo_montos: "Montos de los fijos",
  planes_de_cuotas: "Cuotas",
  pagos_mp: "Pagos leídos",
  uso: "Uso",
};
const nombreDeTabla = (t: string) =>
  TABLAS[t] ?? t.charAt(0).toUpperCase() + t.slice(1).replaceAll("_", " ");

export interface FilaTabla {
  id: string;
  tabla: string;
  filas: number;
  mb: number;
  [k: string]: unknown;
}

/** Las tablas que más ocupan y, en una fila, las demás. */
export function filasDeTablas(datos: readonly TablaAdmin[]) {
  const fila = (id: string, tabla: string, ts: readonly TablaAdmin[]): FilaTabla => ({
    id,
    tabla,
    filas: ts.reduce((s, t) => s + (t.filas ?? 0), 0),
    mb: ts.reduce((s, t) => s + t.bytes, 0) / MB,
  });
  const tablas = datos.filter((t) => t.tabla !== null).sort((a, b) => b.bytes - a.bytes);
  const resto = tablas.slice(CUANTAS);
  const filas = tablas
    .slice(0, CUANTAS)
    .map((t) => fila(t.tabla ?? "", nombreDeTabla(t.tabla ?? ""), [t]));
  if (resto.length) filas.push(fila("resto", "Las demás", resto));
  const total = datos.find((t) => t.tabla === null)?.bytes ?? 0;
  return {
    filas,
    texto: `${mostrarMb(total)} de 500 MB del plan gratis`,
    pct: Math.min(100, (total / TOPE) * 100),
  };
}
