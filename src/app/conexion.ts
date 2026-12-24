/**
 * Conectar un banco por sus mails: en qué paso está cada uno. La verdad es la fila de `buzones`, que escribe el Worker
 * cuando llega el pedido de Gmail o el primer aviso; el navegador solo recuerda lo que la base no sabe (que ya
 * confirmaste el reenvío). Puro, con tests. El modal: `panel/ConexionBanco.tsx`.
 */
import type { Fila } from "../data/tablas";
import { cuandoLlego } from "./formato";

export type Buzon = Fila<"buzones">;
export type Aviso = Fila<"avisos_del_banco">;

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
 * banco → conectar → pedido (esperando a Gmail) → confirmar → filtro → filtrado (con Gmail abierto) → probar → probando
 * (esperando el mail que reenviás) → recien. `noes`: ese mail no era de un pago.
 */
export const PASOS = [
  "banco",
  "conectar",
  "pedido",
  "confirmar",
  "filtro",
  "filtrado",
  "probar",
  "noes",
  "probando",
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
  filtrado: "confirmar",
  probar: "filtro",
  noes: "filtro",
  probando: "filtro",
};

/** Cuál de los tres pasos de la lista está abierto; 3 = todos hechos. Elegir el banco va antes, sin la lista. */
export const NUMERO: Readonly<Record<Paso, number>> = {
  banco: 0,
  conectar: 0,
  pedido: 0,
  confirmar: 0,
  filtro: 1,
  filtrado: 1,
  probar: 2,
  noes: 2,
  probando: 2,
  recien: 3,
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
  if (guardado && NUMERO[guardado] > 0) return guardado === "recien" ? "probar" : guardado;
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

/** Lo que ya se mostró: volver atrás no lo trae de nuevo, uno más nuevo sí. */
export interface Visto {
  /** Cuándo llegó el pedido de Gmail. */
  readonly pedido: string | null;
  /** El último aviso que había cuando te pusiste a probar. */
  readonly aviso: string | null;
}

/** Lo que llegó mientras el modal está abierto. `avisos` va del más nuevo al más viejo. */
export function loQueLlego(
  b: Buzon | null,
  avisos: readonly Aviso[],
  paso: Paso,
  visto: Visto,
): Movida | "noes" | null {
  if (!b || paso === "recien") return null;
  if (b.ultimo_at) return "aviso";
  if (NUMERO[paso] === 0 && paso !== "banco" && paso !== "confirmar")
    return b.verificacion_at && b.verificacion_at !== visto.pedido ? "pedido" : null;
  const [ultimo] = avisos;
  return NUMERO[paso] === 2 && ultimo?.resultado === "otro" && ultimo.id !== visto.aviso
    ? "noes"
    : null;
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
        : NUMERO[paso] === 2
          ? { state: "near", active: true, waiting: paso === "probando" }
          : { state: "far", active: NUMERO[paso] === 1 };
  const app: Cable =
    NUMERO[paso] >= 1
      ? { state: "joined" }
      : mov === "union"
        ? { state: "joined", clicks: true }
        : paso === "confirmar"
          ? { state: "near", active: true }
          : { state: "far", active: paso !== "banco", waiting: paso === "pedido" && !mov };
  return [banco, app];
}

/** La etiqueta de un aviso en la lista. Sin etiqueta, lo esperable: quedó en Confirmaciones. */
export function etiquetaDe(a: Pick<Aviso, "resultado">): string | null {
  const textos: Record<string, string> = {
    fijo: "Es un fijo",
    repetido: "Ya estaba",
    ignorado: "No se suma",
    otro: "No es un pago",
    sin_leer: "Sin leer",
  };
  return textos[a.resultado] ?? null;
}

/** Los avisos con un pago leído: lo que se lista al terminar de conectar. */
export const conPago = (avisos: readonly Aviso[]) => avisos.filter((a) => a.monto !== null);

/** Qué pasó con lo que se leyó: «Quedó en Confirmaciones», o cuántos quedaron y cuántos ya tenías. */
export function quePaso(avisos: readonly Aviso[]): string {
  const nuevos = avisos.filter((a) => a.resultado === "a_confirmar").length;
  const repetidos = avisos.filter((a) => a.resultado === "repetido").length;
  const frases = [
    nuevos === 1
      ? "Quedó uno en Confirmaciones."
      : nuevos
        ? `Quedaron ${nuevos} en Confirmaciones.`
        : "",
    repetidos === 1
      ? "Uno ya lo tenías cargado: no se suma de nuevo."
      : repetidos
        ? `${repetidos} ya los tenías cargados: no se suman de nuevo.`
        : "",
  ];
  if (avisos.length === 1)
    return nuevos
      ? "Quedó en Confirmaciones."
      : repetidos
        ? "Ya lo tenías cargado: no se suma de nuevo."
        : "";
  return frases.filter(Boolean).join(" ");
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
