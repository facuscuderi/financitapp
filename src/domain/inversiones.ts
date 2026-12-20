/**
 * Inversiones: lotes FIFO para costo y resultado realizado / no realizado, más dividendos e
 * intereses. Como Balanz: cada compra abre un lote; una venta consume los lotes más viejos primero
 * y su resultado realizado es lo cobrado (neto de comisión) menos el costo de lo que consumió.
 *
 * Se lleva todo en una moneda de libro (`moneda`). Una operación en otra moneda se convierte con
 * la cotización de su fecha (ej. una compra en pesos llevada a USD con el MEP de ese día), así el
 * mismo historial da el resultado en ARS o en USD.
 *
 * Solo entran operaciones que mueven el resultado de un activo. Depósitos, retiros y pases entre
 * plataformas no son P&L: no se pasan acá. Un exchange (USDT → BTC) son dos operaciones: venta de
 * uno y compra del otro.
 *
 * Un cambio de ratio de un CEDEAR (13 SPY pasan a ser 39) no es compra ni resultado: las unidades
 * nuevas se reparten entre los lotes que tenías, en proporción, y el costo de cada lote no cambia.
 */
import type { TablaDeCambio } from "./cambio";
import type { Fecha } from "./fechas";
import { partesDeFecha } from "./fechas";
import {
  type Currency,
  DECIMALS,
  divRound,
  formatScaled,
  type Money,
  parseRatio,
  parseScaled,
  pow10,
  zero,
} from "./money";

/** Decimales con que se guardan las cantidades (cuotapartes, CEDEARs, satoshis y más). */
export const DECIMALES_CANTIDAD = 12;
/** Cantidad de un activo, escalada a `DECIMALES_CANTIDAD`. */
export type Cantidad = bigint;

/** Lee una cantidad decimal ("0.00123456", "15"). */
export function cantidad(value: string | number): Cantidad {
  if (typeof value === "number") {
    if (!Number.isSafeInteger(value)) {
      throw new RangeError("Una cantidad como number tiene que ser entera; usá un string decimal");
    }
    return BigInt(value) * pow10(DECIMALES_CANTIDAD);
  }
  return parseScaled(value, DECIMALES_CANTIDAD);
}

/** La cantidad como decimal, sin ceros de más ("0.5", "15"). */
export function formatCantidad(c: Cantidad): string {
  const s = formatScaled(c, DECIMALES_CANTIDAD);
  return s.replace(/\.?0+$/, "");
}

export type Operacion =
  | {
      readonly tipo: "compra" | "venta";
      readonly fecha: Fecha;
      readonly activo: string;
      readonly cantidad: string;
      /** Bruto: precio × cantidad, sin la comisión. */
      readonly monto: Money;
      readonly comision?: Money;
    }
  | {
      /** Dividendo cobrado (neto de retenciones). */
      readonly tipo: "dividendo";
      readonly fecha: Fecha;
      readonly activo: string;
      readonly monto: Money;
    }
  | {
      /** Interés o cupón cobrado. Si se cobra en especie (Nexo), `cantidad` abre un lote con ese costo. */
      readonly tipo: "interes" | "cupon";
      readonly fecha: Fecha;
      readonly activo: string;
      readonly monto: Money;
      readonly cantidad?: string;
    }
  | {
      /** Comisión o gasto suelto (no ligado a una compra o venta). */
      readonly tipo: "comision";
      readonly fecha: Fecha;
      readonly activo: string;
      readonly monto: Money;
    }
  | {
      /** Cambio de ratio: `cantidad` son las unidades que llegan, sin costo. */
      readonly tipo: "cambio_ratio";
      readonly fecha: Fecha;
      readonly activo: string;
      readonly cantidad: string;
    };

export interface Lote {
  readonly fecha: Fecha;
  readonly origen: "compra" | "interes";
  readonly cantidadInicial: Cantidad;
  readonly costoInicial: Money;
  /** Lo que queda del lote. */
  readonly cantidad: Cantidad;
  readonly costo: Money;
}

export interface ConsumoDeLote {
  readonly fechaLote: Fecha;
  readonly cantidad: Cantidad;
  readonly costo: Money;
}

export interface VentaRealizada {
  readonly fecha: Fecha;
  readonly cantidad: Cantidad;
  /** Lo cobrado, neto de comisión. */
  readonly ingreso: Money;
  readonly costo: Money;
  readonly resultado: Money;
  readonly consumos: readonly ConsumoDeLote[];
}

export interface Cobro {
  readonly fecha: Fecha;
  readonly tipo: "dividendo" | "interes" | "cupon" | "comision";
  /** Positivo lo cobrado; una comisión suelta, negativo. */
  readonly monto: Money;
}

export interface LibroDeActivo {
  readonly activo: string;
  readonly moneda: Currency;
  /** Lotes con cantidad > 0, del más viejo al más nuevo. */
  readonly lotes: readonly Lote[];
  readonly ventas: readonly VentaRealizada[];
  readonly cobros: readonly Cobro[];
  readonly cantidad: Cantidad;
  /** Costo de lo que seguís teniendo. */
  readonly costo: Money;
}

interface Opciones {
  /** Moneda de libro. */
  readonly moneda: Currency;
  /** Para llevar a `moneda` lo que venga en otra, con la cotización de cada fecha. */
  readonly cambio?: TablaDeCambio;
}

function enMoneda(m: Money, fecha: Fecha, op: Opciones): Money {
  if (m.currency === op.moneda) return m;
  if (op.cambio === undefined) {
    throw new TypeError(
      `Hay un monto en ${m.currency} y el libro va en ${op.moneda}: falta la tabla de cambio`,
    );
  }
  return op.cambio.convertir(m, op.moneda, fecha);
}

interface LoteVivo {
  fecha: Fecha;
  origen: "compra" | "interes";
  cantidadInicial: Cantidad;
  costoInicial: bigint;
  cantidad: Cantidad;
  costo: bigint;
}

/**
 * Reparte `llegan` unidades entre los lotes en proporción a lo que queda de cada uno. El último lote
 * se lleva el resto del redondeo, así la suma da exacta. El costo no se toca.
 */
function cambiarRatio(
  lotes: LoteVivo[],
  llegan: Cantidad,
  op: { readonly fecha: Fecha; readonly activo: string },
): void {
  if (llegan <= 0n) throw new RangeError(`Cambio de ratio sin cantidad de ${op.activo}`);
  const antes = lotes.reduce((s, l) => s + l.cantidad, 0n);
  if (antes === 0n) {
    throw new RangeError(`Cambio de ratio de ${op.activo} el ${op.fecha}: no tenías nada`);
  }
  const despues = antes + llegan;
  let repartido = 0n;
  lotes.forEach((l, i) => {
    const nueva =
      i === lotes.length - 1 ? despues - repartido : divRound(l.cantidad * despues, antes);
    l.cantidadInicial = divRound(l.cantidadInicial * nueva, l.cantidad);
    l.cantidad = nueva;
    repartido += nueva;
  });
}

/**
 * Arma el libro de cada activo con FIFO. Las operaciones se ordenan por fecha; las del mismo
 * día quedan en el orden en que vienen (una compra y una venta del mismo día: primero la compra
 * si viene primero).
 */
export function libroDeInversiones(
  operaciones: readonly Operacion[],
  opciones: Opciones,
): Map<string, LibroDeActivo> {
  const { moneda } = opciones;
  const ordenadas = operaciones
    .map((op, i) => ({ op, i }))
    .sort((a, b) => (a.op.fecha === b.op.fecha ? a.i - b.i : a.op.fecha < b.op.fecha ? -1 : 1));

  const estados = new Map<
    string,
    { lotes: LoteVivo[]; ventas: VentaRealizada[]; cobros: Cobro[] }
  >();
  const estado = (activo: string) => {
    let e = estados.get(activo);
    if (e === undefined) {
      e = { lotes: [], ventas: [], cobros: [] };
      estados.set(activo, e);
    }
    return e;
  };
  const m = (amount: bigint): Money => ({ amount, currency: moneda });

  for (const { op } of ordenadas) {
    partesDeFecha(op.fecha);
    const e = estado(op.activo);
    if (op.tipo === "cambio_ratio") {
      cambiarRatio(e.lotes, cantidad(op.cantidad), op);
      continue;
    }
    const monto = enMoneda(op.monto, op.fecha, opciones).amount;
    if (monto < 0n) throw new RangeError(`Monto negativo en ${op.tipo} de ${op.activo}`);

    switch (op.tipo) {
      case "compra": {
        const q = cantidad(op.cantidad);
        if (q <= 0n) throw new RangeError(`Compra sin cantidad de ${op.activo}`);
        const comision = op.comision ? enMoneda(op.comision, op.fecha, opciones).amount : 0n;
        const costo = monto + comision;
        e.lotes.push({
          fecha: op.fecha,
          origen: "compra",
          cantidadInicial: q,
          costoInicial: costo,
          cantidad: q,
          costo,
        });
        break;
      }
      case "venta": {
        let falta = cantidad(op.cantidad);
        if (falta <= 0n) throw new RangeError(`Venta sin cantidad de ${op.activo}`);
        const vendida = falta;
        const comision = op.comision ? enMoneda(op.comision, op.fecha, opciones).amount : 0n;
        const consumos: ConsumoDeLote[] = [];
        let costo = 0n;
        for (const lote of e.lotes) {
          if (falta === 0n) break;
          if (lote.cantidad === 0n) continue;
          // bigint: Math.min no sirve
          let toma = lote.cantidad;
          if (falta < toma) toma = falta;
          // si se lleva el lote entero, todo su costo restante (así no quedan centavos colgados)
          const costoToma =
            toma === lote.cantidad ? lote.costo : divRound(lote.costo * toma, lote.cantidad);
          lote.cantidad -= toma;
          lote.costo -= costoToma;
          costo += costoToma;
          falta -= toma;
          consumos.push({ fechaLote: lote.fecha, cantidad: toma, costo: m(costoToma) });
        }
        if (falta > 0n) {
          throw new RangeError(
            `Venta de ${formatCantidad(vendida)} ${op.activo} el ${op.fecha}: solo había ${formatCantidad(vendida - falta)}`,
          );
        }
        const ingreso = monto - comision;
        e.ventas.push({
          fecha: op.fecha,
          cantidad: vendida,
          ingreso: m(ingreso),
          costo: m(costo),
          resultado: m(ingreso - costo),
          consumos,
        });
        e.lotes = e.lotes.filter((l) => l.cantidad > 0n);
        break;
      }
      case "dividendo":
        e.cobros.push({ fecha: op.fecha, tipo: "dividendo", monto: m(monto) });
        break;
      case "interes":
      case "cupon": {
        e.cobros.push({ fecha: op.fecha, tipo: op.tipo, monto: m(monto) });
        if (op.cantidad !== undefined) {
          const q = cantidad(op.cantidad);
          if (q > 0n) {
            e.lotes.push({
              fecha: op.fecha,
              origen: "interes",
              cantidadInicial: q,
              costoInicial: monto,
              cantidad: q,
              costo: monto,
            });
          }
        }
        break;
      }
      case "comision":
        e.cobros.push({ fecha: op.fecha, tipo: "comision", monto: m(-monto) });
        break;
    }
  }

  const libros = new Map<string, LibroDeActivo>();
  for (const [activo, e] of estados) {
    const lotes: Lote[] = e.lotes.map((l) => ({
      fecha: l.fecha,
      origen: l.origen,
      cantidadInicial: l.cantidadInicial,
      costoInicial: m(l.costoInicial),
      cantidad: l.cantidad,
      costo: m(l.costo),
    }));
    libros.set(activo, {
      activo,
      moneda,
      lotes,
      ventas: e.ventas,
      cobros: e.cobros,
      cantidad: e.lotes.reduce((s, l) => s + l.cantidad, 0n),
      costo: m(e.lotes.reduce((s, l) => s + l.costo, 0n)),
    });
  }
  return libros;
}

/** Precio de 1 unidad del activo. Decimal de máquina, con los decimales que haga falta. */
export interface Precio {
  readonly moneda: Currency;
  readonly porUnidad: string;
}

/** Cuánto vale una cantidad a un precio, en la moneda del precio. */
export function valorar(q: Cantidad, precio: Precio): Money {
  const r = parseRatio(precio.porUnidad);
  const amount = divRound(
    q * r.n * pow10(DECIMALS[precio.moneda]),
    r.d * pow10(DECIMALES_CANTIDAD),
  );
  return { amount, currency: precio.moneda };
}

/** Costo promedio de 1 unidad de lo que tenés (null si no tenés nada). */
export function costoPromedio(libro: LibroDeActivo): Money | null {
  if (libro.cantidad === 0n) return null;
  return {
    amount: divRound(libro.costo.amount * pow10(DECIMALES_CANTIDAD), libro.cantidad),
    currency: libro.moneda,
  };
}

export interface ResultadoDeActivo {
  readonly activo: string;
  readonly moneda: Currency;
  readonly cantidad: Cantidad;
  readonly costo: Money;
  readonly valor: Money;
  /** Valor de lo que tenés menos su costo. */
  readonly noRealizado: Money;
  /** De las ventas del período. */
  readonly realizado: Money;
  readonly dividendos: Money;
  /** Intereses y cupones. */
  readonly intereses: Money;
  /** Comisiones sueltas (negativo). Las de compra y venta ya están en costo e ingreso. */
  readonly comisiones: Money;
  readonly total: Money;
}

/**
 * P&L de un activo a la fecha `fecha`: no realizado con el precio de ese día, más lo realizado,
 * dividendos, intereses y comisiones sueltas. Con `desde`, lo realizado y lo cobrado cuentan solo
 * desde esa fecha inclusive (el no realizado es siempre el de hoy).
 */
export function resultadoDeActivo(
  libro: LibroDeActivo,
  precio: Precio | null,
  opciones: { fecha: Fecha; desde?: Fecha; cambio?: TablaDeCambio },
): ResultadoDeActivo {
  const { moneda } = libro;
  const { fecha, desde } = opciones;
  partesDeFecha(fecha);
  if (desde !== undefined) partesDeFecha(desde);
  const enPeriodo = (f: Fecha) => f <= fecha && (desde === undefined || f >= desde);

  let valor = zero(moneda);
  if (libro.cantidad > 0n) {
    if (precio === null) throw new RangeError(`Falta el precio de ${libro.activo} para valuarlo`);
    valor = enMoneda(valorar(libro.cantidad, precio), fecha, { moneda, cambio: opciones.cambio });
  }
  const m = (amount: bigint): Money => ({ amount, currency: moneda });
  const sumar = (xs: readonly { monto: Money }[]) => xs.reduce((s, x) => s + x.monto.amount, 0n);

  const realizado = libro.ventas
    .filter((v) => enPeriodo(v.fecha))
    .reduce((s, v) => s + v.resultado.amount, 0n);
  const cobros = libro.cobros.filter((c) => enPeriodo(c.fecha));
  const dividendos = sumar(cobros.filter((c) => c.tipo === "dividendo"));
  const intereses = sumar(cobros.filter((c) => c.tipo === "interes" || c.tipo === "cupon"));
  const comisiones = sumar(cobros.filter((c) => c.tipo === "comision"));
  const noRealizado = valor.amount - libro.costo.amount;

  return {
    activo: libro.activo,
    moneda,
    cantidad: libro.cantidad,
    costo: libro.costo,
    valor,
    noRealizado: m(noRealizado),
    realizado: m(realizado),
    dividendos: m(dividendos),
    intereses: m(intereses),
    comisiones: m(comisiones),
    total: m(noRealizado + realizado + dividendos + intereses + comisiones),
  };
}

/** Suma los resultados de varios activos (todos en la misma moneda de libro). */
export function resultadoTotal(
  resultados: readonly ResultadoDeActivo[],
  moneda: Currency,
): Omit<ResultadoDeActivo, "activo" | "cantidad"> {
  const campo = (
    k:
      | "costo"
      | "valor"
      | "noRealizado"
      | "realizado"
      | "dividendos"
      | "intereses"
      | "comisiones"
      | "total",
  ) =>
    resultados.reduce((s, r) => {
      if (r.moneda !== moneda)
        throw new TypeError(`Resultado en ${r.moneda}, se esperaba ${moneda}`);
      return s + r[k].amount;
    }, 0n);
  const m = (amount: bigint): Money => ({ amount, currency: moneda });
  return {
    moneda,
    costo: m(campo("costo")),
    valor: m(campo("valor")),
    noRealizado: m(campo("noRealizado")),
    realizado: m(campo("realizado")),
    dividendos: m(campo("dividendos")),
    intereses: m(campo("intereses")),
    comisiones: m(campo("comisiones")),
    total: m(campo("total")),
  };
}
