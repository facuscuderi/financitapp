// Formato argentino: $ 1.210.777,32, − $ 82.733,00 (menos tipográfico), + 2,4 %.
export const MINUS = "−";
export const NB = " ";

export function groupInt(s: string): string {
  return s.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

/** Parte un decimal de máquina exacto ("-11600.5") sin pasar por float, si entra en `decimals`. */
export function splitDecimal(text: string, decimals: number) {
  const neg = text.startsWith("-");
  const [int = "0", frac = ""] = (neg ? text.slice(1) : text).split(".");
  const sobra = frac.slice(decimals);
  if (/[1-9]/.test(sobra)) return splitNumber(Number(text), decimals);
  const dec = frac.slice(0, decimals).padEnd(decimals, "0");
  const cero = /^0*$/.test(int) && /^0*$/.test(dec);
  return { neg: neg && !cero, int: groupInt(int.replace(/^0+(?=\d)/, "")), dec };
}

export function splitNumber(value: number, decimals: number) {
  const fixed = Math.abs(value).toFixed(decimals);
  const [int = "0", dec = ""] = fixed.split(".");
  return { neg: value < 0 && Number(fixed) !== 0, int: groupInt(int), dec };
}

export interface FormatOptions {
  /** `null` o `''` para ninguna; por defecto `$`. */
  currency?: string | null;
  unit?: string;
  decimals?: number;
  sign?: "auto" | "always";
}

export function formatAmount(value: number, o: FormatOptions = {}): string {
  const d = o.decimals ?? 2;
  const p = splitNumber(value, d);
  const sign = p.neg ? MINUS + NB : o.sign === "always" && value > 0 ? `+${NB}` : "";
  const cur = o.currency === null || o.currency === "" ? "" : (o.currency || "$") + NB;
  return sign + cur + p.int + (d ? `,${p.dec}` : "") + (o.unit ? NB + o.unit : "");
}

/** Compacto, solo para ejes de gráficos: $ 11,3 M, $ 820 mil. */
export function formatCompact(value: number, currency?: string | null): string {
  const v = Math.abs(value);
  let s: string;
  if (v >= 1e6)
    s = `${(v / 1e6)
      .toFixed(v >= 1e7 ? 0 : 1)
      .replace(".", ",")
      .replace(/,0$/, "")}${NB}M`;
  else if (v >= 1e3) s = `${groupInt(String(Math.round(v / 1e3)))}${NB}mil`;
  else s = String(Math.round(v));
  return (value < 0 ? MINUS + NB : "") + (currency === null ? "" : (currency || "$") + NB) + s;
}

/** Lee un importe escrito en formato argentino ("1.234,5" → 1234.5). */
export function parseAmount(text: string): number | null {
  const s = String(text).replace(/\./g, "").replace(",", ".").replace(MINUS, "-");
  const n = Number.parseFloat(s);
  return Number.isNaN(n) ? null : n;
}
