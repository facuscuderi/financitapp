/**
 * Lo que solo está en el Google Sheet. Hoy: la solapa "💫Binance" (Fecha, Activo, Cantidad, Precio
 * de compra, en USDT). Se cargan solo las compras que el PDF de órdenes no trae: se cruzan por
 * activo y cantidad bruta (la del PDF, antes de la comisión), con hasta `DIAS` días de diferencia
 * (en el sheet a veces quedó el día siguiente). La cantidad del sheet en la del 03/11 ya es la que
 * llegó, y su precio es lo pagado sobre esa cantidad: el costo ya incluye la comisión. La del 03/11/2026 se pagó con el USDT que llegó de Nexo ese día y no figura como
 * orden spot. Origen `sheet`, deduplicado por fecha y activo.
 */
import { DECIMALS } from "../../../src/domain/money";
import { COMISION } from "./binance";
import { tickerDelCatalogo } from "./catalogo";
import { aCantidad, aDecimal, multiplicar, restar } from "./decimal";
import { type OperacionNueva, op } from "./tipos";

const DIAS = 3;

/** "03/11/2026" o "3/11/2026" → "2026-11-03". */
export function fechaDelSheet(valor: string): string {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(valor.trim());
  if (!m) throw new RangeError(`Sheet: fecha rara "${valor}"`);
  return `${m[3]}-${m[2]?.padStart(2, "0")}-${m[1]?.padStart(2, "0")}`;
}

/** "0,01279761" o "78.138,00" (formato argentino) → decimal de máquina. */
export function numeroDelSheet(valor: string): string {
  return valor.trim().replace(/\./g, "").replace(",", ".");
}

export function importarSheetBinance(
  filas: readonly (readonly string[])[],
  yaImportadas: readonly OperacionNueva[],
): OperacionNueva[] {
  const conocidas = yaImportadas.filter(
    (o) => o.plataforma === "Binance" && o.tipo === "compra" && o.cantidad,
  );
  const usadas = new Set<OperacionNueva>();
  const dias = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 86_400_000;
  const ops: OperacionNueva[] = [];
  for (const [fechaRaw = "", activoRaw = "", cantidadRaw = "", precioRaw = ""] of filas) {
    if (!/^\d/.test(fechaRaw.trim()) || !activoRaw.trim()) continue;
    const fecha = fechaDelSheet(fechaRaw);
    const activo = tickerDelCatalogo(activoRaw);
    const cantidad = aCantidad(numeroDelSheet(cantidadRaw));
    const neta = aCantidad(restar(cantidad, multiplicar(cantidad, COMISION, 12), 12));
    const igual = conocidas.find(
      (o) =>
        !usadas.has(o) &&
        o.activo === activo &&
        (o.cantidad === cantidad || o.cantidad === neta) &&
        dias(o.fecha, fecha) <= DIAS,
    );
    if (igual) {
      usadas.add(igual);
      continue;
    }
    const total = aDecimal(multiplicar(cantidad, numeroDelSheet(precioRaw), 8), DECIMALS.USDT);
    const comun = {
      plataforma: "Binance",
      origen: "sheet",
      fecha,
      moneda: "USDT",
      monto: total,
    } as const;
    ops.push(
      op({
        ...comun,
        tipo: "compra",
        activo,
        cantidad,
        origenRef: `binance:${fecha}:${activo}`,
        nota: "Del sheet (no está en el PDF de órdenes)",
      }),
      op({
        ...comun,
        tipo: "venta",
        activo: "USDT",
        cantidad: aCantidad(total),
        origenRef: `binance:${fecha}:USDT`,
        nota: `Pago de la compra de ${activo} del sheet`,
      }),
    );
  }
  return ops;
}
