/**
 * Las reglas de los pagos que llegan solos, en lo que comparten el Worker (que decide cada pago al llegar) y la
 * pantalla (que resuelve el pago con que se arma una regla): qué mes cubre, a qué fijo va y qué importe le deja.
 */
import { type Fecha, type Mes, mesDe, partesDeFecha, sumarMeses } from "../domain";
import { dinero, fijoVigente, montoVigenteDe } from "./motor";
import type { Fila } from "./tablas";

/** Un texto sin mayúsculas, acentos ni signos, para comparar nombres. */
export const normalizar = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** La clave de un comercio: la misma si llega por Mercado Pago o por el mail del banco. */
export const claveDeNombre = (nombre: string) => `nombre:${normalizar(nombre)}`;

/** Desde este día, lo que pagás es del mes que viene: la luz del 30/11 es la de diciembre. */
export const DIA_DEL_MES_QUE_VIENE = 25;

/** El mes de un fijo que cubre un pago hecho en `fecha`. */
export function mesDelPago(fecha: Fecha): Mes {
  const mes = mesDe(fecha);
  return partesDeFecha(fecha).dia >= DIA_DEL_MES_QUE_VIENE ? sumarMeses(mes, 1) : mes;
}

export interface PagoDeFijo {
  readonly fecha: Fecha;
  /** "12345.67" */
  readonly monto: string;
  readonly moneda: string;
}

/** Adónde va un pago entre los fijos de su destinatario. */
export interface Destino {
  readonly fijo: Fila<"fijos">;
  readonly mes: Mes;
  /** El importe que ya tenía el fijo ese mes (0 si no tenía) y el que se pagó, en la unidad mínima. */
  readonly antes: bigint;
  readonly pago: bigint;
  /** Lo que hay que guardar en `fijo_montos` para que quede el pagado; null si ya es ese. */
  readonly importe: { readonly monto: string; readonly solo_ese_mes: boolean } | null;
}

/** Qué tan lejos queda un importe de otro, en milésimos: 0 es igual. Sin importe anterior, lo más lejos. */
function distancia(pago: bigint, antes: bigint): bigint {
  if (antes <= 0n) return 1_000_000_000n;
  return ((pago > antes ? pago - antes : antes - pago) * 1000n) / antes;
}

/**
 * El fijo que cubre un pago: una cuenta puede cobrar más de uno (los dos seguros), y es el del importe más parecido.
 * Null si ninguno es de esa moneda o suma en el mes que cubre.
 */
export function destinoDelPago(
  p: PagoDeFijo,
  fijos: readonly Fila<"fijos">[],
  montos: readonly Fila<"fijo_montos">[],
): Destino | null {
  const mes = mesDelPago(p.fecha);
  const pago = dinero(p.monto, p.moneda).amount;
  let mejor: { destino: Destino; lejos: bigint } | null = null;
  for (const fijo of fijos) {
    if (fijo.moneda !== p.moneda || !fijoVigente(fijo, mes)) continue;
    const rige = montoVigenteDe(fijo.id, montos, mes);
    const antes = rige ? dinero(rige.monto, fijo.moneda).amount : 0n;
    const lejos = distancia(pago, antes);
    if (mejor && mejor.lejos <= lejos) continue;
    const importe =
      pago === antes
        ? null
        : { monto: p.monto, solo_ese_mes: rige?.solo_ese_mes === true && rige.mes === mes };
    mejor = { lejos, destino: { fijo, mes, antes, pago, importe } };
  }
  return mejor?.destino ?? null;
}

const EN_CUOTAS = / \(\d+ cuotas\)$/;

/** El nombre que le pusiste a un destinatario, sin las cuotas de aquella compra. */
export const nombreAprendido = (descripcion: string) => descripcion.replace(EN_CUOTAS, "").trim();

/** Una descripción con otro nombre: si decía las cuotas, las sigue diciendo. */
export const conOtroNombre = (descripcion: string, nombre: string) =>
  `${nombre}${descripcion.match(EN_CUOTAS)?.[0] ?? ""}`;
