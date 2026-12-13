export type Currency = "ARS" | "USD" | "USDT" | "BTC" | "NEXO";

/**
 * Convierte un monto a otra moneda usando una cotización expresada como
 * "cuántas unidades de `to` vale 1 unidad de `from`".
 */
export function convert(amount: number, rate: number): number {
  if (!Number.isFinite(amount) || !Number.isFinite(rate) || rate <= 0) {
    throw new RangeError("Monto o cotización inválidos");
  }
  return amount * rate;
}

/** Parte de un gasto que corresponde a una persona (ej. 1/3 de una cuota). */
export function share(amount: number, parts: number): number {
  if (!Number.isInteger(parts) || parts < 1) throw new RangeError("parts debe ser un entero ≥ 1");
  return Math.round((amount / parts) * 100) / 100;
}
