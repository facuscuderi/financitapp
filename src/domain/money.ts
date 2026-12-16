/**
 * Dinero sin floats: cada monto es un entero (`bigint`) en la unidad mínima de su moneda
 * (centavos en ARS y USD, satoshis en BTC…). Las cotizaciones y precios son fracciones exactas
 * (`Ratio`) que salen de strings decimales. Se redondea una sola vez, al final de cada cuenta,
 * al entero más cercano y las mitades lejos del cero (como redondea un banco: 0,005 → 0,01).
 */

export type Currency = "ARS" | "USD" | "USDT" | "BTC" | "NEXO";

/** Decimales de la unidad mínima de cada moneda. */
export const DECIMALS: Readonly<Record<Currency, number>> = {
  ARS: 2,
  USD: 2,
  USDT: 6,
  BTC: 8,
  NEXO: 8,
};

export interface Money {
  /** Monto en la unidad mínima de la moneda (ej. centavos). */
  readonly amount: bigint;
  readonly currency: Currency;
}

/** Fracción exacta `n / d`, con `d > 0`. */
export interface Ratio {
  readonly n: bigint;
  readonly d: bigint;
}

const DECIMAL_RE = /^([+-])?(\d+)(?:\.(\d+))?$/;

export function pow10(exp: number): bigint {
  return 10n ** BigInt(exp);
}

/** División entera redondeando al más cercano, mitades lejos del cero. */
export function divRound(n: bigint, d: bigint): bigint {
  if (d === 0n) throw new RangeError("División por cero");
  const num = d < 0n ? -n : n;
  const den = d < 0n ? -d : d;
  const q = num / den;
  const r = num % den;
  const absR = r < 0n ? -r : r;
  if (2n * absR >= den) return num < 0n ? q - 1n : q + 1n;
  return q;
}

/**
 * Lee un decimal en formato de máquina ("1234.56", "-0.5", "100") como un entero escalado a
 * `decimals` decimales. Sin separador de miles. Si trae más decimales de los que entran, falla:
 * no se redondea a escondidas.
 */
export function parseScaled(value: string, decimals: number): bigint {
  const match = DECIMAL_RE.exec(value.trim());
  if (!match) throw new RangeError(`No es un número decimal válido: "${value}"`);
  const [, sign, int = "0", frac = ""] = match;
  const trimmed = frac.replace(/0+$/, "");
  if (trimmed.length > decimals) {
    throw new RangeError(`"${value}" tiene más de ${decimals} decimales`);
  }
  const units = BigInt(int) * pow10(decimals) + BigInt(trimmed.padEnd(decimals, "0") || "0");
  return sign === "-" ? -units : units;
}

/** Escribe un entero escalado como decimal de máquina, con todos sus decimales ("1234.50"). */
export function formatScaled(units: bigint, decimals: number): string {
  const neg = units < 0n;
  const abs = neg ? -units : units;
  const scale = pow10(decimals);
  const int = (abs / scale).toString();
  const frac = decimals > 0 ? `.${(abs % scale).toString().padStart(decimals, "0")}` : "";
  return `${neg ? "-" : ""}${int}${frac}`;
}

/**
 * Crea un monto. Un string es un decimal en unidades enteras ("11353028.00", "0.00123456");
 * un number solo se acepta si es un entero seguro (pesos enteros, sin centavos).
 */
export function money(value: string | number, currency: Currency): Money {
  if (typeof value === "number") {
    if (!Number.isSafeInteger(value)) {
      throw new RangeError("Un monto como number tiene que ser entero; usá un string decimal");
    }
    return { amount: BigInt(value) * pow10(DECIMALS[currency]), currency };
  }
  return { amount: parseScaled(value, DECIMALS[currency]), currency };
}

/** Crea un monto desde unidades mínimas (centavos, satoshis…). */
export function fromMinor(amount: bigint, currency: Currency): Money {
  return { amount, currency };
}

export function zero(currency: Currency): Money {
  return { amount: 0n, currency };
}

/** El monto como decimal de máquina, con todos los decimales de su moneda ("11111.11"). */
export function toDecimalString(m: Money): string {
  return formatScaled(m.amount, DECIMALS[m.currency]);
}

function sameCurrency(a: Money, b: Money): void {
  if (a.currency !== b.currency) {
    throw new TypeError(`No se pueden operar ${a.currency} y ${b.currency} sin convertir`);
  }
}

export function add(a: Money, b: Money): Money {
  sameCurrency(a, b);
  return { amount: a.amount + b.amount, currency: a.currency };
}

export function sub(a: Money, b: Money): Money {
  sameCurrency(a, b);
  return { amount: a.amount - b.amount, currency: a.currency };
}

export function neg(m: Money): Money {
  return { amount: -m.amount, currency: m.currency };
}

export function abs(m: Money): Money {
  return m.amount < 0n ? neg(m) : m;
}

export function isZero(m: Money): boolean {
  return m.amount === 0n;
}

export function compare(a: Money, b: Money): -1 | 0 | 1 {
  sameCurrency(a, b);
  return a.amount < b.amount ? -1 : a.amount > b.amount ? 1 : 0;
}

export function equals(a: Money, b: Money): boolean {
  return a.currency === b.currency && a.amount === b.amount;
}

/** Suma una lista; vacía da cero en `currency`. */
export function sum(items: readonly Money[], currency: Currency): Money {
  let total = 0n;
  for (const m of items) {
    if (m.currency !== currency) {
      throw new TypeError(`No se pueden sumar ${m.currency} y ${currency} sin convertir`);
    }
    total += m.amount;
  }
  return { amount: total, currency };
}

/** `m × n / d`, redondeado una sola vez. */
export function mulRatio(m: Money, r: Ratio): Money {
  return { amount: divRound(m.amount * r.n, r.d), currency: m.currency };
}

/** Lee una cotización o precio decimal ("1677.09") como fracción exacta. Tiene que ser > 0. */
export function parseRatio(value: string): Ratio {
  const match = DECIMAL_RE.exec(value.trim());
  if (!match) throw new RangeError(`No es un número decimal válido: "${value}"`);
  const decimals = (match[3] ?? "").length;
  const n = parseScaled(value, decimals);
  if (n <= 0n) throw new RangeError(`La cotización tiene que ser mayor a cero: "${value}"`);
  return { n, d: pow10(decimals) };
}

export function invertRatio(r: Ratio): Ratio {
  return { n: r.d, d: r.n };
}

export function mulRatios(a: Ratio, b: Ratio): Ratio {
  return { n: a.n * b.n, d: a.d * b.d };
}

/**
 * Convierte un monto a otra moneda con una cotización "cuántas unidades de `to` vale 1 unidad
 * de `m.currency`". Redondea a la unidad mínima de `to`.
 */
export function convert(m: Money, to: Currency, rate: Ratio): Money {
  if (rate.n <= 0n || rate.d <= 0n) throw new RangeError("Cotización inválida");
  const fromDec = DECIMALS[m.currency];
  const toDec = DECIMALS[to];
  const num = m.amount * rate.n * pow10(toDec);
  const den = rate.d * pow10(fromDec);
  return { amount: divRound(num, den), currency: to };
}

/**
 * Reparte un monto en partes proporcionales a `weights` sin perder ni inventar centavos: la
 * suma de las partes da siempre el total. Los centavos que sobran van a las partes con mayor
 * resto y, a igualdad, a las primeras (por eso conviene poner primero a quien pagó).
 */
export function allocate(total: Money, weights: readonly (number | bigint)[]): Money[] {
  const ws = weights.map((w) => {
    const b = typeof w === "bigint" ? w : BigInt(w);
    if (typeof w === "number" && !Number.isSafeInteger(w)) {
      throw new RangeError("Los pesos tienen que ser enteros");
    }
    if (b < 0n) throw new RangeError("Los pesos no pueden ser negativos");
    return b;
  });
  const totalWeight = ws.reduce((a, b) => a + b, 0n);
  if (totalWeight === 0n) throw new RangeError("Hace falta al menos un peso mayor a cero");

  const sign = total.amount < 0n ? -1n : 1n;
  const amount = total.amount * sign;
  const parts = ws.map((w) => (amount * w) / totalWeight);
  const rests = ws.map((w, i) => ({ i, rest: (amount * w) % totalWeight }));
  let left = amount - parts.reduce((a, b) => a + b, 0n);
  rests.sort((a, b) => (a.rest === b.rest ? a.i - b.i : a.rest > b.rest ? -1 : 1));
  for (const { i } of rests) {
    if (left === 0n) break;
    if (ws[i] === 0n) continue;
    parts[i] = (parts[i] ?? 0n) + 1n;
    left -= 1n;
  }
  return parts.map((p) => ({ amount: p * sign, currency: total.currency }));
}

/** Parte un monto en `parts` partes iguales (las primeras se llevan los centavos que sobran). */
export function splitEven(total: Money, parts: number): Money[] {
  if (!Number.isInteger(parts) || parts < 1) throw new RangeError("parts debe ser un entero ≥ 1");
  return allocate(
    total,
    Array.from({ length: parts }, () => 1),
  );
}
