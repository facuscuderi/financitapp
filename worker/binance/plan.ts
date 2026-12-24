/**
 * De lo que responde Binance a operaciones, y si el saldo cierra. Puro: ni red ni base (eso es `tarea.ts`).
 *
 * Cada cosa se guarda como la guarda el importador del PDF (`scripts/migracion/inversiones/binance.ts`), con la misma
 * referencia, así lo que ya se importó no se duplica:
 *   - Una orden spot es la compra del activo más la venta del USDT que la pagó (`<orden>:<ticker>`), con la comisión
 *     que cobró Binance de verdad. Sus trades se juntan: una orden, una operación.
 *   - Una conversión («Convertir»), igual (`conv:<id>:<ticker>`). No cobra comisión aparte: va en el precio.
 *   - Un depósito de USDT es un pase desde Nexo (`dep:<id>`): siempre fondeás Binance así (confirmado por Facu).
 *   - El rendimiento de Simple Earn es un interés en especie, uno por mes cerrado y activo (`earn:<mes>:<ticker>`).
 * Lo que no se puede saber (a dónde fue un retiro, cuánto valía algo que no se pagó en dólares) no se inventa: queda
 * como aviso, y el saldo lo confirma.
 */
import type { Op } from "../../src/app/inversiones";
import {
  type Cantidad,
  cantidad,
  DECIMALES_CANTIDAD,
  divRound,
  type Fecha,
  formatCantidad,
  formatScaled,
  pow10,
  sumarDias,
} from "../../src/domain";
import { fechaAR } from "../precios/util";

// ---------- lo que responde Binance (solo lo que se usa) ----------

export interface Trade {
  symbol: string;
  orderId: number | string;
  qty: string;
  quoteQty: string;
  commission: string;
  commissionAsset: string;
  time: number;
  isBuyer: boolean;
}
export interface Conversion {
  orderId: number | string;
  orderStatus: string;
  fromAsset: string;
  fromAmount: string;
  toAsset: string;
  toAmount: string;
  createTime: number;
}
export interface Deposito {
  id: string;
  amount: string;
  coin: string;
  status: number;
  insertTime: number;
}
export interface Retiro {
  id: string;
  amount: string;
  transactionFee?: string;
  coin: string;
  status: number;
  /** UTC, «2019-10-12 11:12:02». */
  applyTime: string;
}
/** Un rendimiento de Simple Earn, flexible (`rewards`) o fijo (`amount`). */
export interface Rendimiento {
  asset: string;
  rewards?: string;
  amount?: string;
  time: number;
}

export interface Leido {
  readonly trades: readonly Trade[];
  /** Órdenes que todavía pueden sumar trades: esperan a la próxima pasada. */
  readonly abiertas: ReadonlySet<string>;
  readonly conversiones: readonly Conversion[];
  readonly depositos: readonly Deposito[];
  readonly retiros: readonly Retiro[];
  readonly rendimientos: readonly Rendimiento[];
  /** Desde cuándo están todos los rendimientos. Null si faltó leer alguno: un mes a medias no se carga. */
  readonly rendimientosDesde: Fecha | null;
}

// ---------- las operaciones ----------

type Tipo = "compra" | "venta" | "transferencia" | "interes";

/** Una operación por cargar, con el activo por su ticker. */
export interface Nueva {
  readonly tipo: Tipo;
  readonly fecha: Fecha;
  readonly ticker: string;
  readonly cantidad: string;
  readonly monto: string;
  readonly moneda: "USDT" | "USD";
  readonly comision: string | null;
  readonly origen_ref: string;
  readonly nota: string;
  /** La otra punta: el USDT con que se pagó una compra, o el que entró por una venta. */
  readonly parte: Omit<Nueva, "parte"> | null;
}

export interface Plan {
  readonly nuevas: Nueva[];
  readonly avisos: string[];
  /** Ya cargadas con otra comisión o cantidad (el PDF la estimaba): se muestran, no se tocan. */
  readonly diferencias: string[];
}

/** Dólares estables: lo que se paga o se cobra con esto ya está en dólares. */
export const DOLARES: Readonly<Record<string, "USDT" | "USD">> = {
  USDT: "USDT",
  USDC: "USD",
  FDUSD: "USD",
};

/** Antes de esto no se carga nada: la primera compra en Binance es del 3/11/2026 (lo viejo quedó afuera a propósito). */
export const DESDE: Fecha = "2026-11-01";
/**
 * Lo que ya había en Binance de antes de `DESDE` y la app no tiene (vale unos US$ 2): no cuenta como diferencia. El BNB
 * lleva un poco más, porque sigue rindiendo en Simple Earn.
 */
const DE_ANTES: Readonly<Record<string, string>> = { BNB: "0.0043", ETHW: "0.3065" };
/** Una orden recién tocada puede sumar trades mientras se la lee. */
const REPOSO = 2 * 60_000;

const UNO = pow10(DECIMALES_CANTIDAD);

/** Un decimal de Binance como cantidad. Lo que pase de 12 decimales no existe en la base. */
export function leer(s: string): Cantidad {
  const [entero = "0", frac = ""] = s.trim().split(".");
  return cantidad(`${entero || "0"}.${frac.slice(0, DECIMALES_CANTIDAD).padEnd(1, "0")}`);
}

/** Una cantidad de dólares estables como monto de la base, con los decimales de su moneda. */
function plata(c: Cantidad, moneda: "USDT" | "USD"): string {
  const d = moneda === "USDT" ? 6 : 2;
  return formatScaled(divRound(c, pow10(DECIMALES_CANTIDAD - d)), d);
}

const abs = (c: Cantidad) => (c < 0n ? -c : c);

/** El par de una compra o venta: el activo y los dólares estables con que se pagó o que entraron. */
function par(e: {
  compra: boolean;
  fecha: Fecha;
  base: string;
  dolar: string;
  /** Lo que se movió del activo, ya sin la comisión si se cobró en él. */
  cantidad: Cantidad;
  /** Dólares que salieron (compra) o entraron (venta), con la comisión adentro. */
  dolares: Cantidad;
  comision: Cantidad;
  ref: string;
  nota: string;
}): Nueva {
  const moneda = DOLARES[e.dolar] as "USDT" | "USD";
  const comun = { fecha: e.fecha, moneda, nota: e.nota };
  // el monto va bruto: en una compra, lo pagado menos la comisión; en una venta, lo cobrado más la comisión
  const bruto = e.compra ? e.dolares - e.comision : e.dolares + e.comision;
  return {
    ...comun,
    tipo: e.compra ? "compra" : "venta",
    ticker: e.base,
    cantidad: formatCantidad(e.cantidad),
    monto: plata(bruto, moneda),
    comision: e.comision > 0n ? plata(e.comision, moneda) : null,
    origen_ref: `${e.ref}:${e.base}`,
    parte: {
      ...comun,
      tipo: e.compra ? "venta" : "compra",
      ticker: e.dolar,
      cantidad: formatCantidad(e.dolares),
      monto: plata(e.dolares, moneda),
      comision: null,
      origen_ref: `${e.ref}:${e.dolar}`,
    },
  };
}

function deOrdenes(l: Leido, ahora: number, avisos: string[]): Nueva[] {
  const ordenes = new Map<string, Trade[]>();
  for (const t of l.trades) {
    const k = String(t.orderId);
    ordenes.set(k, [...(ordenes.get(k) ?? []), t]);
  }
  const out: Nueva[] = [];
  for (const [orden, trades] of ordenes) {
    const primero = trades[0] as Trade;
    const ultimo = Math.max(...trades.map((t) => t.time));
    if (l.abiertas.has(orden) || ahora - ultimo < REPOSO) continue;
    const dolar = Object.keys(DOLARES).find((d) => primero.symbol.endsWith(d));
    if (!dolar) continue;
    const base = primero.symbol.slice(0, -dolar.length);
    const suma = (f: (t: Trade) => string) => trades.reduce((s, t) => s + leer(f(t)), 0n);
    const cant = suma((t) => t.qty);
    const total = suma((t) => t.quoteQty);
    let enBase = 0n;
    let enDolar = 0n;
    for (const t of trades) {
      const c = leer(t.commission);
      if (c === 0n) continue;
      if (t.commissionAsset === base) enBase += c;
      else if (t.commissionAsset === dolar) enDolar += c;
      else
        avisos.push(
          `La orden ${orden} pagó ${formatCantidad(c)} ${t.commissionAsset} de comisión: no se descontó.`,
        );
    }
    const compra = primero.isBuyer;
    // la comisión en el activo, en dólares al precio de la orden
    const valor = cant > 0n ? divRound(enBase * total, cant) : 0n;
    out.push(
      par({
        compra,
        fecha: fechaAR(new Date(ultimo)),
        base,
        dolar,
        cantidad: compra ? cant - enBase : cant + enBase,
        dolares: compra ? total + enDolar : total - enDolar,
        comision: valor + enDolar,
        ref: orden,
        nota: `Orden ${orden} (${primero.symbol})`,
      }),
    );
  }
  return out;
}

function deConversiones(l: Leido, cargadas: readonly Cargada[], avisos: string[]): Nueva[] {
  const out: Nueva[] = [];
  for (const c of l.conversiones) {
    if (c.orderStatus !== "SUCCESS") continue;
    const fecha = fechaAR(new Date(c.createTime));
    // de dólares a algo es una compra; de algo a dólares, una venta
    const compra = c.fromAsset in DOLARES;
    if (!compra && !(c.toAsset in DOLARES)) {
      const venta = { fecha, ticker: c.fromAsset, cantidad: formatCantidad(leer(c.fromAmount)) };
      if (cargadas.some((x) => x.tipo === "venta" && coincide(venta, x))) continue;
      avisos.push(
        `Convertiste ${formatCantidad(leer(c.fromAmount))} ${c.fromAsset} en ${formatCantidad(leer(c.toAmount))} ${c.toAsset} el ${fecha}: cargalo a mano, no pasó por dólares.`,
      );
      continue;
    }
    out.push(
      par({
        compra,
        fecha,
        base: compra ? c.toAsset : c.fromAsset,
        dolar: compra ? c.fromAsset : c.toAsset,
        cantidad: leer(compra ? c.toAmount : c.fromAmount),
        dolares: leer(compra ? c.fromAmount : c.toAmount),
        comision: 0n,
        ref: `conv:${c.orderId}`,
        nota: `Conversión de ${c.fromAsset} a ${c.toAsset}`,
      }),
    );
  }
  return out;
}

function deDepositos(l: Leido, cargadas: readonly Cargada[], avisos: string[]): Nueva[] {
  const out: Nueva[] = [];
  for (const d of l.depositos) {
    // 1: acreditado; 6: acreditado, todavía no se puede retirar
    if (d.status !== 1 && d.status !== 6) continue;
    const fecha = fechaAR(new Date(d.insertTime));
    const c = leer(d.amount);
    if (d.coin !== "USDT") {
      const llego = { fecha, ticker: d.coin, cantidad: formatCantidad(c) };
      if (cargadas.some((x) => ENTRA.has(x.tipo) && coincide(llego, x))) continue;
      avisos.push(
        `Llegaron ${formatCantidad(c)} ${d.coin} a Binance el ${fecha}: cargalo a mano, no se sabe de dónde vienen.`,
      );
      continue;
    }
    out.push({
      tipo: "transferencia",
      fecha,
      ticker: "USDT",
      cantidad: formatCantidad(c),
      monto: plata(c, "USD"),
      moneda: "USD",
      comision: null,
      origen_ref: `dep:${d.id}`,
      nota: "Pase desde Nexo",
      parte: null,
    });
  }
  return out;
}

function avisosDeRetiros(l: Leido, cargadas: readonly Cargada[], avisos: string[]) {
  for (const r of l.retiros) {
    if (r.status !== 6) continue;
    const fecha = fechaAR(new Date(`${r.applyTime.replace(" ", "T")}Z`));
    if (fecha < DESDE) continue;
    const total = leer(r.amount) + leer(r.transactionFee ?? "0");
    const salio = { fecha, ticker: r.coin, cantidad: formatCantidad(total) };
    if (cargadas.some((x) => SALE.has(x.tipo) && coincide(salio, { ...x, cantidad_destino: null })))
      continue;
    avisos.push(
      `Salieron ${formatCantidad(total)} ${r.coin} de Binance el ${fecha}: cargá a dónde fueron.`,
    );
  }
}

/**
 * Los rendimientos de cada mes ya cerrado, juntos por activo: por día son centésimas de centavo. `precio`: dólares por
 * unidad en cada día. Solo de un mes que se leyó entero; lo que no llega al centavo, o no tiene precio, no se carga.
 */
function deRendimientos(
  l: Leido,
  hoy: Fecha,
  precio: (ticker: string, fecha: Fecha) => string | null,
): Nueva[] {
  const desde = l.rendimientosDesde;
  if (desde === null) return [];
  // el día 1 todavía puede faltar lo del último día
  const abierto = sumarDias(hoy, -1).slice(0, 7);
  const meses = new Map<string, { cantidad: Cantidad; valor: Cantidad }>();
  for (const r of l.rendimientos) {
    const fecha = fechaAR(new Date(r.time));
    const mes = fecha.slice(0, 7);
    if (mes >= abierto || `${mes}-01` < desde) continue;
    const px = precio(r.asset, fecha);
    if (px === null) continue;
    const c = leer(r.rewards ?? r.amount ?? "0");
    const k = `${mes}:${r.asset}`;
    const m = meses.get(k) ?? { cantidad: 0n, valor: 0n };
    meses.set(k, { cantidad: m.cantidad + c, valor: m.valor + c * leer(px) });
  }
  const out: Nueva[] = [];
  for (const [k, m] of meses) {
    const monto = plata(divRound(m.valor, UNO), "USD");
    if (monto === "0.00") continue;
    const mes = k.slice(0, 7);
    const [a = 0, n = 0] = mes.split("-").map(Number);
    out.push({
      tipo: "interes",
      // el último día del mes
      fecha: new Date(Date.UTC(a, n, 0)).toISOString().slice(0, 10),
      ticker: k.slice(8),
      cantidad: formatCantidad(m.cantidad),
      monto,
      moneda: "USD",
      comision: null,
      origen_ref: `earn:${k}`,
      nota: "Simple Earn",
      parte: null,
    });
  }
  return out;
}

/** Lo que ya está en Binance por otro lado: a mano, del sheet o del CSV de Nexo. */
export interface Cargada extends Pick<Op, "tipo" | "fecha" | "cantidad" | "cantidad_destino"> {
  readonly ticker: string | null;
  readonly origen: string;
  readonly origen_ref: string | null;
  readonly comision: string | null;
}

const ENTRA: ReadonlySet<string> = new Set(["deposito", "transferencia"]);
const SALE: ReadonlySet<string> = new Set(["retiro", "transferencia"]);

/** Lo mismo: hasta dos días de diferencia y 1 % de cantidad (a mano se redondea, la red cobra). */
function coincide(n: Pick<Nueva, "fecha" | "ticker" | "cantidad">, c: Cargada): boolean {
  if (n.ticker !== c.ticker || c.cantidad === null) return false;
  if (c.fecha < sumarDias(n.fecha, -2) || c.fecha > sumarDias(n.fecha, 2)) return false;
  const a = leer(n.cantidad);
  const b = leer(c.cantidad_destino ?? c.cantidad);
  return abs(a - b) * 100n <= a;
}

/**
 * Lo que falta cargar. `vistas` son las referencias que ya se decidieron: si borraste una operación, no vuelve.
 */
export function planear(e: {
  leido: Leido;
  ahora: Date;
  cargadas: readonly Cargada[];
  vistas: ReadonlySet<string>;
  precio: (ticker: string, fecha: Fecha) => string | null;
}): Plan {
  const avisos: string[] = [];
  const diferencias: string[] = [];
  const todas = [
    ...deOrdenes(e.leido, e.ahora.getTime(), avisos),
    ...deConversiones(e.leido, e.cargadas, avisos),
    ...deDepositos(e.leido, e.cargadas, avisos),
    ...deRendimientos(e.leido, fechaAR(e.ahora), e.precio),
  ]
    .filter((n) => n.fecha >= DESDE)
    .sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0));
  avisosDeRetiros(e.leido, e.cargadas, avisos);

  const porRef = new Map(
    e.cargadas.flatMap((c) =>
      c.origen === "binance" && c.origen_ref ? [[c.origen_ref, c] as const] : [],
    ),
  );
  const otras = e.cargadas.filter((c) => c.origen !== "binance");
  const nuevas: Nueva[] = [];
  for (const n of todas) {
    const ya = porRef.get(n.origen_ref);
    if (ya) {
      if (ya.cantidad !== null && leer(ya.cantidad) !== leer(n.cantidad))
        diferencias.push(
          `${n.nota}: cargado ${formatCantidad(leer(ya.cantidad))} ${n.ticker} con comisión ${ya.comision ?? "0"}; Binance dice ${n.cantidad} con comisión ${n.comision ?? "0"}`,
        );
      continue;
    }
    if (e.vistas.has(n.origen_ref)) continue;
    // cada una de las otras tapa una sola
    const i = otras.findIndex((c) => n.tipo === c.tipo && coincide(n, c));
    if (i >= 0) otras.splice(i, 1);
    else nuevas.push(n);
  }
  return { nuevas, avisos: [...new Set(avisos)], diferencias };
}

// ---------- el saldo ----------

export interface Saldos {
  readonly cuenta: { balances: { asset: string; free: string; locked: string }[] };
  readonly fondos: { asset: string; free: string; locked: string; freeze: string }[];
  readonly flexible: { rows: { asset: string; totalAmount: string }[] };
  readonly fijo: { rows: { asset: string; amount: string }[] };
}

/** Todo lo que hay en Binance por activo: spot, fondos y Simple Earn. */
export function saldoReal(s: Saldos): Map<string, Cantidad> {
  const out = new Map<string, Cantidad>();
  const sumar = (t: string, ...cs: string[]) => {
    const c = cs.reduce((x, y) => x + leer(y), 0n);
    if (c > 0n) out.set(t, (out.get(t) ?? 0n) + c);
  };
  const enFlexible = new Set(s.flexible.rows.map((r) => r.asset));
  for (const b of s.cuenta.balances) {
    // lo del flexible aparece también en spot como LDBTC: se cuenta una sola vez, desde Earn
    if (b.asset.startsWith("LD") && enFlexible.has(b.asset.slice(2))) continue;
    sumar(b.asset, b.free, b.locked);
  }
  for (const b of s.fondos) sumar(b.asset, b.free, b.locked, b.freeze);
  for (const r of s.flexible.rows) sumar(r.asset, r.totalAmount);
  for (const r of s.fijo.rows) sumar(r.asset, r.amount);
  return out;
}

export interface Diferencia {
  readonly ticker: string;
  readonly real: Cantidad;
  readonly calculado: Cantidad;
}

/**
 * Los activos que no cierran. Menos de un dólar no cuenta: es el redondeo de una comisión, y la app tampoco muestra lo
 * que vale menos. Sin precio, cualquier diferencia cuenta.
 */
export function conciliar(
  real: ReadonlyMap<string, Cantidad>,
  calculado: ReadonlyMap<string, Cantidad>,
  precio: (ticker: string) => string | null,
): Diferencia[] {
  const out: Diferencia[] = [];
  for (const ticker of [...new Set([...real.keys(), ...calculado.keys()])].sort()) {
    const todo = real.get(ticker) ?? 0n;
    const antes = leer(DE_ANTES[ticker] ?? "0");
    const r = todo > antes ? todo - antes : 0n;
    const c = calculado.get(ticker) ?? 0n;
    const dif = abs(r - c);
    if (dif === 0n) continue;
    const px = precio(ticker);
    if (px === null || divRound(dif * leer(px), UNO) >= UNO)
      out.push({ ticker, real: todo, calculado: c });
  }
  return out;
}

export const textoDeDiferencia = (d: Diferencia): string =>
  `${d.ticker}: en Binance hay ${formatCantidad(d.real)} y acá ${formatCantidad(d.calculado)}.`;
