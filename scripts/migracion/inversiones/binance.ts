/**
 * Importador del historial de órdenes spot de Binance (PDF "Spot Order History", ya pasado a
 * texto). Cada orden ejecutada es un exchange: compra del activo base (BTC) y venta del activo de
 * cotización (USDT), por el "Trading total". Las fechas del PDF ya vienen en hora argentina
 * (UTC−3). Se deduplica por número de orden.
 *
 * El PDF da la cantidad bruta: si Binance cobró la comisión en BTC, la tenencia real es un poco
 * menor (se ve en la conciliación).
 */
import { DECIMALS } from "../../../src/domain/money";
import { tickerDelCatalogo } from "./catalogo";
import { aCantidad, aDecimal } from "./decimal";
import { type Moneda, type OperacionNueva, op } from "./tipos";

// 2026-11-21 01:18:54 68871532059 BTCUSDT Limit BUY 55905.85 0.05366BTC 2026-11-21 01:18:57 0.05366BTC 55904.01 2999.8096038USDT FILLED
const ORDEN =
  /^(\d{4}-\d{2}-\d{2}) \d{2}:\d{2}:\d{2} (\d+) ([A-Z0-9]+) \S+ (BUY|SELL) \S+ \S+ \d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2} ([\d.]+)([A-Z0-9]+) [\d.]+ ([\d.]+)([A-Z0-9]+) (\w+)$/;

const MONEDAS = new Set<Moneda>(["ARS", "USD", "USDT", "BTC", "NEXO"]);

export function importarBinance(texto: string): OperacionNueva[] {
  const ops: OperacionNueva[] = [];
  for (const linea of texto.split(/\r?\n/)) {
    const m = ORDEN.exec(linea.trim());
    if (!m) continue;
    const [
      ,
      fecha = "",
      orden = "",
      par = "",
      lado,
      ejecutado = "",
      baseRaw = "",
      total = "",
      cotRaw = "",
      estado,
    ] = m;
    if (estado !== "FILLED" && estado !== "PARTIALLY_FILLED") continue;
    if (Number(ejecutado) === 0) continue;
    const base = tickerDelCatalogo(baseRaw);
    const cotizacion = tickerDelCatalogo(cotRaw);
    if (`${baseRaw}${cotRaw}` !== par) throw new RangeError(`Binance: orden ${orden} con par raro`);
    if (!MONEDAS.has(cotizacion as Moneda)) {
      throw new RangeError(`Binance: ${cotizacion} no está en la tabla de monedas`);
    }
    const moneda = cotizacion as Moneda;
    const monto = aDecimal(total, DECIMALS[moneda]);
    const compra = lado === "BUY";
    const comun = { plataforma: "Binance", origen: "binance", fecha, moneda, monto } as const;
    ops.push(
      op({
        ...comun,
        tipo: compra ? "compra" : "venta",
        activo: base,
        cantidad: aCantidad(ejecutado),
        origenRef: `${orden}:${base}`,
        nota: `Orden ${orden} (${par})`,
      }),
      op({
        ...comun,
        tipo: compra ? "venta" : "compra",
        activo: cotizacion,
        cantidad: aCantidad(total),
        origenRef: `${orden}:${cotizacion}`,
        nota: `Orden ${orden} (${par})`,
      }),
    );
  }
  return ops.sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0));
}
