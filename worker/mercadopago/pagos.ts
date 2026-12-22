/**
 * Pagos de Mercado Pago, sin red: pasa lo que devuelve la API a una `Salida` (plata que salió de tu cuenta o de
 * tus tarjetas) y decide qué hacer con cada una. Puro: lo testea `pagos.test.ts`.
 *
 * - Un pago de un fijo (Edenor es Luz) no es un gasto nuevo: pone su importe en el mes del fijo.
 * - Lo que ya cargaste a mano, o llegó de Apple Pay, no entra dos veces.
 * - El resto va a «A confirmar».
 */
import { dinero, fijoVigente, mesDeImpactoDe, montoVigenteDe } from "../../src/data/motor";
import type { Fila } from "../../src/data/tablas";
import {
  type Fecha,
  type Mes,
  mesDe,
  partesDeFecha,
  sumarDias,
  sumarMeses,
} from "../../src/domain";
import { leerFecha, reconocerMedio } from "../atajo";

/** Lo que se usa de un pago de `GET /v1/payments/search`. */
export interface PagoApi {
  readonly id: number;
  readonly date_created: string;
  readonly status: string;
  readonly operation_type: string;
  readonly payment_type_id: string;
  readonly payment_method_id?: string | null;
  readonly description?: string | null;
  readonly statement_descriptor?: string | null;
  readonly installments?: number | null;
  readonly transaction_amount: number;
  readonly currency_id: string;
  readonly payer_id?: number | string | null;
  readonly collector?: { readonly id?: number | string | null } | null;
  readonly transaction_details?: { readonly total_paid_amount?: number | null } | null;
  readonly additional_info?: {
    readonly items?:
      | readonly { readonly title?: string | null; readonly description?: string | null }[]
      | null;
  } | null;
  readonly point_of_interaction?: {
    readonly business_info?: {
      readonly unit?: string | null;
      readonly sub_unit?: string | null;
    } | null;
  } | null;
}

export interface Salida {
  /** 'pago:<id>' o 'salida:<id>': la clave para procesarlo una sola vez. */
  readonly id: string;
  readonly fecha: Fecha;
  /** "HH:MM" en Argentina. */
  readonly hora: string;
  /** "12345.67" */
  readonly monto: string;
  readonly moneda: "ARS" | "USD";
  /** A quién: la primera es la que se guarda y con la que se aprende el nombre. */
  readonly claves: readonly [string, ...string[]];
  /** Nombre del comercio, si vino. Sin nombre es una transferencia. */
  readonly nombre: string | null;
  /** Como lo entiende `reconocerMedio`. */
  readonly medio: string;
  readonly cuotas: number;
  readonly canal?: "modo";
  /** Algo para mirar al confirmar, si la decisión no trae su propia nota. */
  readonly nota?: string;
}

/** De dónde llegó: el `origen` del movimiento que queda a confirmar. */
export type OrigenDeSalida = "mercado_pago" | "mail_santander";

/** La clave de un comercio: la misma si llega por Mercado Pago o por el mail del banco. */
export const claveDeNombre = (nombre: string) => `nombre:${normalizar(nombre)}`;

const normalizar = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const mayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Nombres que pone Mercado Pago cuando no hay uno. */
const SIN_NOMBRE = /^(varios|producto|default item|producto sin descripci[oó]n|order_\d+)$/i;

/** «Producto de Heladeria Smo» → «Heladeria Smo»; «MERPAGO*CAFEOYAMBRE» → «Cafeoyambre». */
export function limpiarNombre(texto: string | null | undefined): string | null {
  let s = (texto ?? "").replace(/\s+/g, " ").trim();
  if (!s || SIN_NOMBRE.test(s)) return null;
  s = s
    .replace(/^(merpago|dlo|mercadopago)\s*\*\s*/i, "")
    .replace(/^producto de /i, "")
    .trim();
  if (!s) return null;
  if (s === s.toUpperCase() && !s.includes(" ")) s = s.toLowerCase();
  return mayuscula(s).slice(0, 120);
}

/** El apodo de una cuenta de Mercado Pago como nombre: «ESTEBAN.LUPE» → «Esteban Lupe». */
export function limpiarApodo(apodo: string | null | undefined): string | null {
  const s = (apodo ?? "").trim();
  if (!s) return null;
  const sinFecha = s.replace(/\d{8,}$/, "");
  return (sinFecha.length > 2 ? sinFecha : s)
    .split(/[._\s]+/)
    .filter(Boolean)
    .map((p) => (/\d/.test(p) ? p : mayuscula(p.toLowerCase())))
    .join(" ");
}

const MEDIOS: Readonly<Record<string, string>> = {
  account_money: "Mercado Pago",
  debit_card: "débito",
};

/** El resumen de la tarjeta de Mercado Pago: sus compras ya entraron una por una. */
const esResumen = (p: PagoApi) =>
  p.point_of_interaction?.business_info?.unit === "credits" &&
  p.point_of_interaction.business_info.sub_unit === "collections";

/**
 * Un pago de la API como salida de plata, o null si no lo es: no está aprobado, es plata que entra, un ingreso a
 * la cuenta, o el resumen de la tarjeta.
 */
export function leerPago(p: PagoApi, yo: string): Salida | null {
  if (p.status !== "approved" || p.operation_type === "account_fund") return null;
  const cobra = p.collector?.id == null ? "" : String(p.collector.id);
  if (String(p.payer_id ?? "") !== yo || cobra === yo || esResumen(p)) return null;
  if (p.currency_id !== "ARS" && p.currency_id !== "USD") return null;
  const cuando = leerFecha(p.date_created, new Date(p.date_created));
  // con cuotas con interés, lo que pagás es más que el precio
  const total = p.transaction_details?.total_paid_amount || p.transaction_amount;
  if (!cuando || !(total > 0)) return null;

  const item = p.additional_info?.items?.[0];
  const nombre =
    limpiarNombre(p.description) ??
    limpiarNombre(item?.title) ??
    limpiarNombre(p.statement_descriptor);
  const claves = [
    ...(nombre ? [claveDeNombre(nombre)] : []),
    ...(cobra ? [`usuario:${cobra}`] : []),
  ];
  const [primera, ...resto] = claves;
  if (!primera) return null;
  return {
    id: `pago:${p.id}`,
    fecha: cuando.fecha,
    hora: cuando.hora,
    monto: total.toFixed(2),
    moneda: p.currency_id,
    claves: [primera, ...resto],
    nombre,
    medio: MEDIOS[p.payment_type_id] ?? p.payment_method_id ?? "",
    cuotas: p.installments ?? 1,
  };
}

/** Parte una línea de CSV respetando las comillas. */
function celdas(linea: string, sep: string): string[] {
  const out: string[] = [];
  let actual = "";
  let entre = false;
  for (const c of linea) {
    if (c === '"') entre = !entre;
    else if (c === sep && !entre) {
      out.push(actual);
      actual = "";
    } else actual += c;
  }
  out.push(actual);
  return out;
}

/** Las filas del Reporte de Liquidaciones: cada una lee una columna por su nombre. */
function filasDelReporte(csv: string): ((columna: string) => string)[] {
  const [cabeza, ...lineas] = csv
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .filter((l) => l.trim());
  if (!cabeza) return [];
  const sep = cabeza.includes(";") ? ";" : ",";
  const columnas = celdas(cabeza, sep);
  return lineas.map((linea) => {
    const valores = celdas(linea, sep);
    return (c) => valores[columnas.indexOf(c)]?.trim() ?? "";
  });
}

/**
 * Las transferencias a otros bancos o billeteras del Reporte de Liquidaciones (`payout`): la API de pagos no las
 * trae. Vienen con la cuenta de destino, sin nombre.
 */
export function leerReporte(csv: string): Salida[] {
  const out: Salida[] = [];
  for (const de of filasDelReporte(csv)) {
    const monto = Math.abs(Number(de("NET_DEBIT_AMOUNT")));
    if (de("DESCRIPTION") !== "payout" || !(monto > 0) || !de("SOURCE_ID")) continue;
    const cuando = leerFecha(de("DATE"), new Date());
    if (!cuando) continue;
    const cuenta = de("PAYOUT_BANK_ACCOUNT_NUMBER");
    out.push({
      id: `salida:${de("SOURCE_ID")}`,
      fecha: cuando.fecha,
      hora: cuando.hora,
      monto: monto.toFixed(2),
      moneda: "ARS",
      claves: [`cuenta:${cuenta || "desconocida"}`],
      nombre: null,
      medio: "Mercado Pago",
      cuotas: 1,
    });
  }
  return out;
}

/**
 * El saldo con que cierra el reporte ("102316.24"), con los rendimientos y la plata que entró: el de su último
 * movimiento. La fila del total (sin fecha) no lo trae. Null si el reporte no tiene la columna.
 */
export function leerSaldo(csv: string): string | null {
  const ultima = filasDelReporte(csv).findLast((de) => de("DATE") && de("BALANCE_AMOUNT"));
  const saldo = ultima?.("BALANCE_AMOUNT") ?? "";
  return /^-?\d+(\.\d+)?$/.test(saldo) ? saldo : null;
}

export interface Regla {
  readonly clave: string;
  readonly nombre: string | null;
  readonly fijo_id: string | null;
  readonly actualiza_monto: boolean;
  readonly ignorar: boolean;
}

/** Algo que ya está cargado y puede ser el mismo pago. */
export interface Cargado {
  readonly id: string;
  readonly fecha: Fecha;
  readonly monto: string;
  readonly moneda: string;
}

export interface Contexto {
  readonly reglas: readonly Regla[];
  readonly fijos: readonly Fila<"fijos">[];
  readonly montos: readonly Fila<"fijo_montos">[];
  /** Lo que cargaste vos o llegó por otro lado, sin lo que ya se reconoció como repetido. */
  readonly cargados: readonly Cargado[];
  /** `fijo|mes` que ya puso su importe con otro pago. */
  readonly fijosPagos: ReadonlySet<string>;
}

export type Decision =
  | { readonly que: "ignorado" }
  | { readonly que: "repetido"; readonly de: string }
  | {
      readonly que: "fijo";
      readonly fijo: Fila<"fijos">;
      readonly mes: Mes;
      /** El importe a guardar en `fijo_montos`; null si ya está bien o si la regla no lo toca. */
      readonly monto: { readonly monto: string; readonly solo_ese_mes: boolean } | null;
    }
  | { readonly que: "a_confirmar"; readonly nota: string | null; readonly nombre: string | null };

/** Desde este día, lo que pagás es del mes que viene: la luz del 30/11 es la de diciembre. */
export const DIA_DEL_MES_QUE_VIENE = 25;

/** El mes de un fijo que cubre un pago hecho en `fecha`. */
export function mesDelPago(fecha: Fecha): Mes {
  const mes = mesDe(fecha);
  return partesDeFecha(fecha).dia >= DIA_DEL_MES_QUE_VIENE ? sumarMeses(mes, 1) : mes;
}

/** Qué tan lejos queda un importe de otro, en milésimos: 0 es igual. Sin importe anterior, lo más lejos. */
function distancia(pago: bigint, antes: bigint): bigint {
  if (antes <= 0n) return 1_000_000_000n;
  return ((pago > antes ? pago - antes : antes - pago) * 1000n) / antes;
}

export function decidir(s: Salida, ctx: Contexto): Decision {
  const clave = s.claves.find((c) => ctx.reglas.some((r) => r.clave === c));
  const reglas = ctx.reglas.filter((r) => r.clave === clave);
  if (reglas.some((r) => r.ignorar)) return { que: "ignorado" };

  let nota: string | null = null;
  const mes = mesDelPago(s.fecha);
  const pago = dinero(s.monto, s.moneda).amount;
  // una cuenta puede cobrar más de un fijo (los dos seguros): el del importe más parecido
  const [elegido] = reglas
    .flatMap((regla) => {
      const fijo = ctx.fijos.find((f) => f.id === regla.fijo_id);
      if (!fijo || fijo.moneda !== s.moneda || !fijoVigente(fijo, mes)) return [];
      const rige = montoVigenteDe(fijo.id, ctx.montos, mes);
      const antes = rige ? dinero(rige.monto, fijo.moneda).amount : 0n;
      return [{ regla, fijo, rige, antes, lejos: distancia(pago, antes) }];
    })
    .sort((a, b) => (a.lejos < b.lejos ? -1 : a.lejos > b.lejos ? 1 : 0));
  if (elegido) {
    const { regla, fijo, rige, antes } = elegido;
    if (!regla.actualiza_monto) return { que: "fijo", fijo, mes, monto: null };
    if (ctx.fijosPagos.has(`${fijo.id}|${mes}`)) nota = `Otro pago de ${fijo.descripcion} este mes`;
    // más del doble o menos de la mitad no es una factura más: que lo mires vos
    else if (antes > 0n && (pago > antes * 2n || pago * 2n < antes))
      nota = `Parece ${fijo.descripcion}, con un importe muy distinto`;
    else
      return {
        que: "fijo",
        fijo,
        mes,
        monto:
          pago === antes
            ? null
            : { monto: s.monto, solo_ese_mes: rige?.solo_ese_mes === true && rige.mes === mes },
      };
  }

  const desde = sumarDias(s.fecha, -1);
  const hasta = sumarDias(s.fecha, 1);
  const igual = ctx.cargados.find(
    (c) =>
      c.moneda === s.moneda &&
      c.fecha >= desde &&
      c.fecha <= hasta &&
      dinero(c.monto, s.moneda).amount === pago,
  );
  if (igual) return { que: "repetido", de: igual.id };
  return {
    que: "a_confirmar",
    nota,
    nombre: reglas.find((r) => r.nombre)?.nombre ?? elegido?.fijo.descripcion ?? null,
  };
}

const EN_CUOTAS = / \(\d+ cuotas\)$/;

/** El nombre que le pusiste antes a ese destinatario, sin las cuotas de aquella compra. */
export const nombreAprendido = (descripcion: string) => descripcion.replace(EN_CUOTAS, "").trim();

/** El movimiento sin confirmar de una salida, para insertar en `movimientos`. */
export function movimientoDe(
  s: Salida,
  nombre: string,
  nota: string | null,
  cat: {
    medios: readonly Fila<"medios_de_pago">[];
    cierres: readonly Fila<"cierres_de_tarjeta">[];
  },
  dueno: string,
  origen: OrigenDeSalida = "mercado_pago",
): Record<string, unknown> {
  const medio = reconocerMedio(s.medio, cat.medios);
  return {
    owner_id: dueno,
    tipo: "gasto",
    descripcion: s.cuotas > 1 ? `${nombre} (${s.cuotas} cuotas)` : nombre,
    fecha: s.fecha,
    hora: `${s.hora}:00`,
    monto: s.monto,
    moneda: s.moneda,
    medio_id: medio?.id ?? null,
    mes_impacto: mesDeImpactoDe(s.fecha, medio ?? undefined, cat.cierres),
    estado: "a_confirmar",
    origen,
    origen_ref: s.id,
    canal: s.canal ?? null,
    nota: nota ?? s.nota ?? null,
  };
}
