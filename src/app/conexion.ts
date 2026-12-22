/**
 * Conectar un banco por sus mails: en qué paso está cada uno. La verdad es la fila de `buzones`, que escribe el Worker
 * cuando llega el pedido de Gmail o el primer aviso; el navegador solo recuerda lo que la base no sabe (que ya
 * confirmaste el reenvío). Puro, con tests. El modal: `panel/ConexionBanco.tsx`.
 */
import type { Fila } from "../data/tablas";
import { cuandoLlego } from "./formato";

export type Buzon = Fila<"buzones">;

/** Un banco que se puede elegir. Sin `remitente` se ve apagado: todavía no hay lector de sus mails (`worker/mails/`). */
export interface Banco {
  readonly id: string;
  readonly nombre: string;
  readonly remitente?: string;
}

export const SANTANDER = {
  id: "santander",
  nombre: "Santander",
  remitente: "mensajesyavisos@mails.santander.com.ar",
} as const satisfies Banco;

export const BANCOS: readonly Banco[] = [
  SANTANDER,
  { id: "galicia", nombre: "Galicia" },
  { id: "bbva", nombre: "BBVA" },
  { id: "macro", nombre: "Macro" },
  { id: "nacion", nombre: "Banco Nación" },
  { id: "icbc", nombre: "ICBC" },
];

/**
 * banco → conectar → pedido (esperando a Gmail) → confirmar → filtro → aviso (esperando el primero) → recien.
 */
export const PASOS = [
  "banco",
  "conectar",
  "pedido",
  "confirmar",
  "filtro",
  "aviso",
  "recien",
] as const;
export type Paso = (typeof PASOS)[number];

/** Lo que se ve moverse entre un paso y otro, y a dónde lleva. */
export type Movida = "pedido" | "union" | "aviso";
export const DESPUES: Readonly<Record<Movida, Paso>> = {
  pedido: "confirmar",
  union: "filtro",
  aviso: "recien",
};

/** Volver retrocede un paso que se hace, nunca a una espera. */
export const ANTERIOR: Readonly<Partial<Record<Paso, Paso>>> = {
  conectar: "banco",
  pedido: "conectar",
  confirmar: "conectar",
  filtro: "confirmar",
  aviso: "filtro",
};

/** Cuál de los cuatro pasos de la lista está abierto; 4 = todos hechos. */
export const NUMERO: Readonly<Record<Paso, number>> = {
  banco: 0,
  conectar: 1,
  pedido: 1,
  confirmar: 2,
  filtro: 3,
  aviso: 3,
  recien: 4,
};

const DOS_DIAS = 48 * 60 * 60 * 1000;

/**
 * - `sin`: nunca llegó un aviso (falta empezar o terminar).
 * - `sin_leer`: conectado, con un aviso que no se entendió: el último que llegó o uno de hace menos de dos días. Un
 *   pago que sí se leyó no lo tapa enseguida, porque el otro sigue sin cargarse.
 */
export function estadoDe(b: Buzon | null, ahora = new Date()): "sin" | "conectado" | "sin_leer" {
  if (!b || (!b.ultimo_at && !b.sin_leer_at)) return "sin";
  if (!b.sin_leer_at) return "conectado";
  const sinLeer = Date.parse(b.sin_leer_at);
  const ultimo = b.ultimo_at ? Date.parse(b.ultimo_at) : 0;
  return sinLeer > ultimo || ahora.getTime() - sinLeer < DOS_DIAS ? "sin_leer" : "conectado";
}

/** En qué paso abre el modal, con el paso en que lo dejó este navegador (de esa misma dirección). */
export function pasoInicial(b: Buzon | null, guardado: Paso | null): Paso {
  if (!b) return "banco";
  if (guardado === "filtro" || guardado === "aviso") return guardado;
  if (b.verificacion_at) return "confirmar";
  return guardado === "pedido" ? "pedido" : "conectar";
}

/** Lo que se guarda en el navegador: la dirección y el paso. De otra dirección (se desconectó) no vale. */
export const recordar = (clave: string, paso: Paso) => `${clave}:${paso}`;
export function recordado(b: Buzon | null, texto: string | null): Paso | null {
  const [clave, paso] = (texto ?? "").split(":");
  if (!b || clave !== b.clave) return null;
  return PASOS.find((p) => p === paso) ?? null;
}

/**
 * Lo que llegó mientras el modal está abierto. `visto` es el pedido de Gmail que ya se mostró: si volviste atrás, ese
 * no te empuja de nuevo; uno más nuevo sí.
 */
export function loQueLlego(b: Buzon | null, paso: Paso, visto: string | null): Movida | null {
  if (!b || paso === "recien") return null;
  if (b.ultimo_at) return "aviso";
  if (
    (paso === "conectar" || paso === "pedido") &&
    b.verificacion_at &&
    b.verificacion_at !== visto
  )
    return "pedido";
  return null;
}

export interface Cable {
  readonly state: "far" | "near" | "joined";
  readonly active?: boolean;
  readonly waiting?: boolean;
  /** Se enchufa ahora: destella una vez. */
  readonly clicks?: boolean;
}

/** Los dos cables de la escena (banco con tu email, tu email con Financitapp): el del paso en curso va en cobalto. */
export function cablesDe(paso: Paso, mov: Movida | null): readonly [Cable, Cable] {
  const banco: Cable =
    paso === "recien"
      ? { state: "joined" }
      : mov === "aviso"
        ? { state: "joined", clicks: true }
        : paso === "aviso"
          ? { state: "near", active: true, waiting: true }
          : { state: "far", active: paso === "filtro" };
  const app: Cable =
    NUMERO[paso] >= 3
      ? { state: "joined" }
      : mov === "union"
        ? { state: "joined", clicks: true }
        : paso === "confirmar"
          ? { state: "near", active: true }
          : { state: "far", active: paso !== "banco", waiting: paso === "pedido" && !mov };
  return [banco, app];
}

/** El movimiento que dejó el aviso de esa hora. Null si no dejó ninguno (era de un fijo, o ya estaba cargado). */
export function movimientoDelAviso(
  movs: readonly Fila<"movimientos">[],
  ultimoAt: string,
): Fila<"movimientos"> | null {
  const cuando = Date.parse(ultimoAt);
  return (
    movs.find(
      (m) =>
        m.origen === "mail_santander" && Math.abs(Date.parse(m.created_at) - cuando) < 5 * 60_000,
    ) ?? null
  );
}

/** «El aviso de hoy a las 19:10», «de ayer a las 9:05», «del domingo 13», «del 3 dic». */
export function delAviso(iso: string, ahora = new Date()): string {
  const [dia = "", hora = ""] = cuandoLlego(iso, ahora).split(" ");
  const cuando = `${dia.toLowerCase()} ${hora}`;
  return hora.includes(":") ? `de ${dia.toLowerCase()} a las ${hora}` : `del ${cuando}`;
}

/** La columna «Último» de Integraciones. */
export function ultimoDe(b: Buzon | null, ahora = new Date()): string {
  const e = estadoDe(b, ahora);
  if (e === "sin_leer") return "Un aviso sin leer";
  if (e === "conectado" && b?.ultimo_at) return cuandoLlego(b.ultimo_at, ahora);
  return b ? "Falta terminar" : "Sin conectar";
}
