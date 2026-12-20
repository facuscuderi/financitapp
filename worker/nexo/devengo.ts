/**
 * Devengo diario de Nexo, como lo paga Nexo (comprobado contra el CSV de nov y dic 2026):
 *
 *   - Flexible de NEXO: todo tu NEXO rinde 3 % anual compuesto por día, en NEXO
 *     (`saldo × (1,03^(1/365) − 1)`; da lo del CSV con 0,0000003 NEXO de diferencia por día).
 *   - Flexible de USDT: el USDT libre (lo que no está en un plazo fijo) rinde 9,5 % simple. Nexo calcula
 *     los dólares del día (`libre × 0,095 / 365`, a 6 decimales: la nota «1.767290 USDT») y los paga en NEXO
 *     al precio de ese momento.
 *   - Plazo fijo: no paga por día; el día que vence paga todo junto (lo estima `estadoDelPlazo`).
 *
 * Cada interés es una operación `interes` en NEXO como las del CSV (misma nota), con `origen_ref`
 * `devengo:AAAA-MM-DD:ACTIVO` (o `devengo:plazo:<id>`): un día por activo, aunque el cron corra dos veces.
 * Cuando llega un CSV nuevo, el importador borra estos estimados de los días que el CSV ya trae.
 *
 * Si Nexo cambia las tasas (nivel de fidelidad, nuevas condiciones), se actualizan en `TASAS`.
 */
import { Acumulador, type Op, ordenar } from "../../src/app/inversiones";
import type { Fila } from "../../src/data/tablas";
import {
  type Cantidad,
  type Cotizacion,
  type Currency,
  cantidad,
  DECIMALES_CANTIDAD,
  DECIMALS,
  divRound,
  estadoDelPlazo,
  type Fecha,
  formatCantidad,
  type PlazoFijo,
  parseRatio,
  pow10,
  sumarDias,
  tablaDeCambio,
} from "../../src/domain";

type Plazo = Fila<"plazos_fijos">;

/** Lo que rinde cada activo en el flexible, por día, como fracción. */
export const TASAS = {
  NEXO: parseRatio("0.000080986299053118"), // 1,03^(1/365) − 1
  USDT: { n: 95n, d: 1000n * 365n }, // 9,5 % / 365
} as const;

const NOTA_NEXO = "NEXO Interest Earned";
const NOTA_PLAZO = "Term Deposit";

/** Un interés por registrar, ya como fila de `operaciones`. */
export interface Interes {
  readonly fecha: Fecha;
  readonly activo_id: string;
  readonly cantidad: string;
  readonly monto: string;
  readonly moneda: "USD";
  readonly origen: "nexo";
  readonly origen_ref: string;
  readonly nota: string;
}

export interface EntradaDevengo {
  /** Día de hoy en UTC (Nexo paga a las 06:00 UTC). */
  readonly hoy: Fecha;
  /** Operaciones de la plataforma Nexo (y los pases hacia ella). */
  readonly ops: readonly Op[];
  readonly plataformaId: string;
  /** Id del activo por ticker (NEXO, USDT). */
  readonly activos: ReadonlyMap<string, string>;
  readonly plazos: readonly Plazo[];
  /** Dólares por NEXO para pasar a NEXO el interés de `fecha`; null si no hay precio. */
  readonly precioNexo: (fecha: Fecha) => string | null;
  /** Cierres diarios de NEXO en dólares, para el pago de un plazo fijo que vence. */
  readonly cierresNexo: readonly { fecha: Fecha; precio: string }[];
  /** Cuántos días para atrás completa si el cron no corrió. */
  readonly maxDias?: number;
}

export interface Devengo {
  readonly intereses: Interes[];
  readonly dias: Fecha[];
  readonly avisos: string[];
}

/** Redondea una cantidad (12 decimales) a `dec` decimales, como las muestra Nexo. */
const redondear = (c: Cantidad, dec: number) => {
  const paso = pow10(DECIMALES_CANTIDAD - dec);
  return divRound(c, paso) * paso;
};
/** Dólares de `c` NEXO a `precio`, a centavos (como el «USD Equivalent» del CSV). */
const enDolares = (c: Cantidad, precio: { n: bigint; d: bigint }) =>
  formatCantidad(redondear(divRound(c * precio.n, precio.d), 2)) || "0";

/** Un interés diario del flexible: «NEXO Interest Earned» o «1.767290 USDT» (los dólares del día). */
const esFlexible = (o: Op) =>
  o.tipo === "interes" && (o.nota === NOTA_NEXO || /^\d+\.\d{6} [A-Z]+$/.test(o.nota ?? ""));

/** «1.767290»: una cantidad con 6 decimales justos, como la nota de Nexo. */
function seisDecimales(c: Cantidad): string {
  const [entero, frac = ""] = formatCantidad(c).split(".");
  return `${entero || "0"}.${frac.padEnd(6, "0")}`;
}

/** USDT bloqueado en plazos fijos el día `fecha` (bloquea desde el primer día y libera el día que vence). */
function bloqueado(plazos: readonly Plazo[], usdt: string, fecha: Fecha): Cantidad {
  let total = 0n;
  for (const p of plazos)
    if (p.activo_id === usdt && p.desde <= fecha && fecha < p.hasta) total += cantidad(p.cantidad);
  return total;
}

/** El pago de un plazo fijo que vence `fecha`, si no está cargado ya (el CSV lo trae como «Term Deposit»). */
function pagoDelPlazo(
  p: Plazo,
  e: EntradaDevengo,
  tickers: ReadonlyMap<string, string>,
): Omit<Interes, "fecha" | "moneda" | "origen"> | null {
  const activo = tickers.get(p.activo_id) as Currency | undefined;
  const pagaEn = (p.paga_en_id ? tickers.get(p.paga_en_id) : activo) as Currency | undefined;
  if (!activo || !pagaEn || !p.tasa || Number(p.tasa) <= 0) return null;
  const motor: PlazoFijo = {
    desde: p.desde,
    hasta: p.hasta,
    activo,
    cantidad: p.cantidad,
    tasa: p.tasa,
    pagaEn,
  };
  const cot: Cotizacion[] = [{ fecha: "2000-01-01", de: "USDT", a: "USD", tasa: "1" }];
  for (const c of e.cierresNexo) cot.push({ fecha: c.fecha, de: "NEXO", a: "USD", tasa: c.precio });
  const pago = estadoDelPlazo(motor, p.hasta, tablaDeCambio(cot)).alVencimiento;
  const q = pago.amount * pow10(DECIMALES_CANTIDAD - DECIMALS[pago.currency]);
  const id = e.activos.get(pagaEn);
  if (!id || q <= 0n) return null;
  const precio = pagaEn === "NEXO" ? e.precioNexo(p.hasta) : pagaEn === "USDT" ? "1" : null;
  return {
    activo_id: id,
    cantidad: formatCantidad(q),
    monto: precio ? enDolares(q, parseRatio(precio)) : "0",
    origen_ref: `devengo:plazo:${p.id}`,
    nota: `${activo} ${NOTA_PLAZO} Interest ${pagaEn === activo ? "in kind" : `in ${pagaEn}`}`,
  };
}

/**
 * Los intereses que faltan desde el último flexible cargado hasta hoy (como mucho `maxDias`), día por día: el
 * de cada día cuenta sobre el saldo con los anteriores ya sumados. Si un día no tiene precio de NEXO, para ahí.
 */
export function devengoPendiente(e: EntradaDevengo): Devengo {
  const nexo = e.activos.get("NEXO");
  const usdt = e.activos.get("USDT");
  if (!nexo || !usdt)
    return { intereses: [], dias: [], avisos: ["Falta NEXO o USDT en el catálogo"] };
  const tickers = new Map([...e.activos].map(([t, id]) => [id, t]));

  const flexibles = e.ops.filter((o) => o.plataforma_id === e.plataformaId && esFlexible(o));
  const ultimo = flexibles.reduce<Fecha | null>((m, o) => (!m || o.fecha > m ? o.fecha : m), null);
  const tope = sumarDias(e.hoy, -((e.maxDias ?? 31) - 1));
  let desde = ultimo ? sumarDias(ultimo, 1) : e.hoy;
  if (desde < tope) desde = tope;

  const yaPagados = new Set(
    e.ops
      .filter((o) => o.tipo === "interes" && (o.nota ?? "").includes(NOTA_PLAZO))
      .map((o) => o.fecha),
  );

  const acc = new Acumulador(new Set());
  const ordenadas = ordenar(e.ops);
  let i = 0;
  const sumados = new Map<string, Cantidad>();
  const intereses: Interes[] = [];
  const dias: Fecha[] = [];
  const avisos: string[] = [];

  for (let d = desde; d <= e.hoy; d = sumarDias(d, 1)) {
    while (i < ordenadas.length && (ordenadas[i] as Op).fecha < d) acc.sumar(ordenadas[i++] as Op);
    const precio = e.precioNexo(d);
    if (!precio) {
      avisos.push(`Sin precio de NEXO para el ${d}: el devengo para ahí`);
      break;
    }
    const px = parseRatio(precio);
    const saldo = (id: string) =>
      (acc.porPlataforma.get(e.plataformaId)?.activos.get(id) ?? 0n) + (sumados.get(id) ?? 0n);
    const del = (fila: Omit<Interes, "fecha" | "moneda" | "origen">) => {
      intereses.push({ fecha: d, moneda: "USD", origen: "nexo", ...fila });
      const q = cantidad(fila.cantidad);
      sumados.set(fila.activo_id, (sumados.get(fila.activo_id) ?? 0n) + q);
    };

    // NEXO sobre NEXO
    const qNexo = redondear(divRound(saldo(nexo) * TASAS.NEXO.n, TASAS.NEXO.d), 8);
    // USDT libre: dólares del día (6 decimales) pasados a NEXO
    const libre = saldo(usdt) - bloqueado(e.plazos, usdt, d);
    const usd = libre > 0n ? redondear(divRound(libre * TASAS.USDT.n, TASAS.USDT.d), 6) : 0n;
    const qUsdt = redondear(divRound(usd * px.d, px.n), 8);

    if (qNexo > 0n)
      del({
        activo_id: nexo,
        cantidad: formatCantidad(qNexo),
        monto: enDolares(qNexo, px),
        origen_ref: `devengo:${d}:NEXO`,
        nota: NOTA_NEXO,
      });
    if (qUsdt > 0n)
      del({
        activo_id: nexo,
        cantidad: formatCantidad(qUsdt),
        monto: enDolares(qUsdt, px),
        origen_ref: `devengo:${d}:USDT`,
        nota: `${seisDecimales(usd)} USDT`,
      });

    if (!yaPagados.has(d))
      for (const p of e.plazos.filter((x) => x.hasta === d)) {
        const pago = pagoDelPlazo(p, e, tickers);
        if (pago) del(pago);
      }
    dias.push(d);
  }
  return { intereses, dias, avisos };
}
