/**
 * Lo que suma cada mes: los conceptos de gasto (Fijos con el Daily primero, Cuotas y Únicos del mes), los ingresos
 * y el resto. Todo en tu parte, con el motor. Lo usan Gasto del mes (un mes y cinco) y Daily.
 *
 * - Movimientos: por su mes de impacto (una compra con crédito suma al mes en que la pagás). Los de daily van
 *   juntos en una fila «Daily»; los demás gastos son únicos; los ingresos suman a Ingresos.
 * - Fijos: el monto que rige ese mes (`montoDelFijo`), de enero en adelante el último conocido.
 * - Cuotas: la cuota de ese mes de cada plan.
 * - Lo que está en otra moneda que la de la vista se convierte al dólar del día en que se paga (`cambio.ts`).
 * - Freelance: las facturas cobradas ese mes, netas de sus impuestos (Ingresos Brutos). En pesos, las C y las E con
 *   el dólar al que las cobraste; en dólares, las E que no pasaste a pesos.
 */
import { dinero, type Fila, miParteDe, miParteDeCuota, montoDelFijo, planDe } from "../data";
import {
  add,
  type Currency,
  convert,
  cuotaDelMes,
  etiquetaCuota,
  type Mes,
  type Money,
  neg,
  parseRatio,
  sub,
  sum,
  zero,
} from "../domain";
import { conOriginal, type Dolar, enVista } from "./cambio";
import type { IconName } from "./ds";
import { textoMedio, textoPago } from "./filas";
import {
  type Base,
  type Catalogo,
  diaDePago,
  type Fijo,
  type FijoMonto,
  type Mov,
  type Plan,
} from "./panel/formulario";

export type Tipo = "Fijos" | "Cuotas" | "Únicos del mes";
/** Para la barra de «Cómo viene el mes»: la casa (Vivir solo) separada del resto de los fijos. */
export type Clase = "vivir" | "daily" | "cuotas" | "unicos" | "recurrentes";

export interface Concepto {
  id: string;
  tipo: Tipo;
  clase: Clase;
  desc: string;
  icon?: IconName;
  /** La cuota («4/12»), antes del nombre. */
  pre?: string;
  medio: string;
  /** Tu parte, en negativo. */
  parte: Money;
  /** Lo que abre el panel al tocarlo; el Daily lleva a su pantalla. */
  abre: Base | null;
}

export interface Ingreso {
  id: string;
  desc: string;
  monto: Money;
}

export interface MesDeGasto {
  mes: Mes;
  ingresos: Ingreso[];
  totalIngresos: Money;
  /** Ordenados: Fijos (Daily, la casa, el resto), Cuotas y Únicos; adentro, del más grande al más chico. */
  conceptos: Concepto[];
  /** Negativo. */
  gasto: Money;
  resto: Money;
  /** Tu parte del daily, en positivo. */
  daily: Money;
  porClase: Record<Clase, Money>;
}

export interface Datos {
  /** Movimientos confirmados; se toman los de `mes` por su mes de impacto. */
  movimientos: readonly Mov[];
  fijos: readonly Fijo[];
  montos: readonly FijoMonto[];
  planes: readonly Plan[];
  /** Facturas cobradas; se toman las de `mes` por su fecha de cobro. */
  facturas: readonly Fila<"facturas">[];
  cat: Catalogo;
  /** El dólar de cada día; sin él, lo que está en otra moneda no va. */
  cambio?: Dolar | null;
}

const CASA = new Set(["alquiler_expensas", "servicios_casa"]);
const ORDEN_TIPO: Record<Tipo, number> = { Fijos: 0, Cuotas: 1, "Únicos del mes": 2 };
const ORDEN_CLASE: Record<Clase, number> = {
  daily: 0,
  vivir: 1,
  recurrentes: 2,
  cuotas: 3,
  unicos: 4,
};

/** «MP, MODO y Santander»: los medios con que pagaste el daily, sin repetir. */
function lista(nombres: string[]): string {
  const u = [...new Set(nombres.filter(Boolean))];
  if (u.length < 2) return u[0] ?? "";
  return `${u.slice(0, -1).join(", ")} y ${u[u.length - 1]}`;
}

/**
 * Ingreso de una factura (neto de sus impuestos) en la moneda de la vista. En pesos, una E va con el dólar al que la
 * cobraste, si lo cargaste; si no, al MEP del día del cobro. Sin `cambio`, `null` si no va en esa moneda: en dólares,
 * solo las E que quedaron en dólares.
 */
function deFactura(f: Fila<"facturas">, moneda: Currency, cambio?: Dolar | null): Money | null {
  const monto = sub(dinero(f.monto, f.moneda), dinero(f.impuestos, f.moneda));
  const enPesos = f.tipo === "C" || !!f.tipo_cambio;
  if (moneda === "ARS" && enPesos)
    return f.tipo_cambio ? convert(monto, "ARS", parseRatio(f.tipo_cambio)) : monto;
  if (moneda === "USD" && !enPesos) return monto;
  if (!cambio || !f.fecha_cobro) return null;
  const tasa = cambio.buscar(monto.currency, moneda, f.fecha_cobro);
  return tasa && convert(monto, moneda, tasa);
}

export function gastoDelMes(x: Datos, mes: Mes, moneda: Currency): MesDeGasto {
  const conceptos: Concepto[] = [];
  const ingresos: Ingreso[] = [];

  // movimientos del mes
  const dailies: { m: Mov; parte: Money }[] = [];
  // los ingresos sueltos (el bono, un reintegro) van cada uno con su nombre; los del mismo nombre, juntos
  const sueltos = new Map<string, Ingreso>();
  for (const m of x.movimientos) {
    if (m.mes_impacto !== mes) continue;
    const original = dinero(m.monto, m.moneda);
    const total = enVista(original, moneda, m, mes, m.fecha, x.cat, x.cambio);
    if (!total) continue;
    const parte = miParteDe(m, total);
    if (m.tipo === "ingreso") {
      const clave = m.descripcion.trim().toLowerCase();
      const antes = sueltos.get(clave);
      sueltos.set(
        clave,
        antes
          ? { ...antes, monto: add(antes.monto, parte) }
          : { id: `mov:${clave}`, desc: m.descripcion.trim(), monto: parte },
      );
      continue;
    }
    if (m.es_daily) {
      dailies.push({ m, parte });
      continue;
    }
    conceptos.push({
      id: m.id,
      tipo: "Únicos del mes",
      clase: "unicos",
      desc: m.descripcion,
      medio: conOriginal(textoPago(m, x.cat), m, original, moneda),
      parte: neg(parte),
      abre: { kind: "mov", fila: m },
    });
  }
  const daily = sum(
    dailies.map((d) => d.parte),
    moneda,
  );
  if (dailies.length)
    conceptos.push({
      id: "daily",
      tipo: "Fijos",
      clase: "daily",
      desc: "Daily",
      icon: "cart-large-minimalistic",
      medio: lista(dailies.map((d) => textoMedio(d.m, x.cat))),
      parte: neg(daily),
      abre: null,
    });

  // fijos
  for (const f of x.fijos) {
    const original = montoDelFijo(f, x.montos, mes);
    if (!original) continue;
    const dia = diaDePago(mes, f.dia_pago);
    const total = enVista(original, moneda, f, mes, dia, x.cat, x.cambio);
    if (!total) continue;
    const parte = miParteDe(f, total);
    if (f.tipo === "ingreso") {
      ingresos.push({ id: f.id, desc: f.descripcion, monto: parte });
      continue;
    }
    const casa = CASA.has(f.grupo ?? "");
    conceptos.push({
      id: f.id,
      tipo: "Fijos",
      clase: casa ? "vivir" : "recurrentes",
      desc: f.descripcion,
      icon: casa ? "home-smile" : "refresh",
      medio: conOriginal(textoPago(f, x.cat), f, original, moneda),
      parte: neg(parte),
      abre: { kind: "fijo", fila: f, mes, montos: x.montos.filter((m) => m.fijo_id === f.id) },
    });
  }

  // cuotas
  for (const p of x.planes) {
    const c = cuotaDelMes(planDe(p), mes);
    if (!c) continue;
    const cuota = enVista(c.monto, moneda, p, mes, `${mes}-01`, x.cat, x.cambio);
    if (!cuota) continue;
    conceptos.push({
      id: p.id,
      tipo: "Cuotas",
      clase: "cuotas",
      desc: p.descripcion,
      pre: etiquetaCuota(c),
      medio: conOriginal(textoPago(p, x.cat), p, c.monto, moneda),
      parte: neg(miParteDeCuota(p, c, cuota)),
      abre: { kind: "plan", fila: p },
    });
  }

  // los fijos de ingreso del más grande al más chico (el sueldo primero), después los sueltos y freelance
  ingresos.sort(
    (a, b) => Number(b.monto.amount > a.monto.amount) - Number(b.monto.amount < a.monto.amount),
  );
  ingresos.push(...sueltos.values());

  // freelance
  const facturas = x.facturas
    .filter((f) => f.fecha_cobro?.startsWith(mes))
    .map((f) => deFactura(f, moneda, x.cambio))
    .filter((m): m is Money => m !== null);
  const freelance = sum(facturas, moneda);
  if (freelance.amount !== 0n)
    ingresos.push({ id: "freelance", desc: "Freelance", monto: freelance });

  // lo que es entero de otra persona no es gasto tuyo: vive en su pestaña
  const tuyos = conceptos.filter((c) => c.parte.amount !== 0n);
  tuyos.sort(
    (a, b) =>
      ORDEN_TIPO[a.tipo] - ORDEN_TIPO[b.tipo] ||
      ORDEN_CLASE[a.clase] - ORDEN_CLASE[b.clase] ||
      Number(a.parte.amount - b.parte.amount > 0n) - Number(a.parte.amount - b.parte.amount < 0n),
  );

  const gasto = sum(
    tuyos.map((c) => c.parte),
    moneda,
  );
  const totalIngresos = sum(
    ingresos.map((i) => i.monto),
    moneda,
  );
  const porClase = {
    vivir: zero(moneda),
    daily,
    cuotas: zero(moneda),
    unicos: zero(moneda),
    recurrentes: zero(moneda),
  };
  for (const c of conceptos)
    if (c.clase !== "daily") porClase[c.clase] = add(porClase[c.clase], neg(c.parte));
  return {
    mes,
    ingresos,
    totalIngresos,
    conceptos: tuyos,
    gasto,
    resto: add(totalIngresos, gasto),
    daily,
    porClase,
  };
}

/** Porcentaje entero de `parte` sobre `total` (los dos del mismo signo), sin pasar la plata por float. */
export function porcentaje(parte: Money, total: Money): number {
  if (total.amount === 0n) return 0;
  return Number((parte.amount * 200n + total.amount) / (total.amount * 2n));
}
