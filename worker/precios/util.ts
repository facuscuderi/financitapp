/** Utilidades chicas del carril de precios: decimales como texto y fechas en hora argentina. */

/**
 * Un número de una API como decimal de máquina ("1653.6"), sin notación exponencial. Los precios
 * viajan como texto hasta el motor (`money`, `cantidad`), así no se redondean en el camino.
 */
export function aDecimal(n: number): string {
  if (!Number.isFinite(n)) throw new RangeError(`Número inválido: ${n}`);
  const s = String(n);
  if (!/e/i.test(s)) return s;
  return n.toFixed(12).replace(/\.?0+$/, "");
}

/** Divide un decimal en texto por 10^k corriendo la coma (sin pasar por float). */
export function correrComa(decimal: string, k: number): string {
  const m = /^(-?)(\d+)(?:\.(\d+))?$/.exec(decimal);
  if (!m) throw new RangeError(`No es un decimal: "${decimal}"`);
  const [, signo = "", entero = "", frac = ""] = m;
  const digitos = entero.padStart(k + 1, "0") + frac;
  const corte = digitos.length - frac.length - k;
  const int = digitos.slice(0, corte).replace(/^0+(?=\d)/, "");
  const dec = digitos.slice(corte).replace(/0+$/, "");
  return `${signo}${int}${dec ? `.${dec}` : ""}`;
}

const ZONA = "America/Argentina/Buenos_Aires";

/** La fecha "AAAA-MM-DD" en Argentina para un instante. */
export function fechaAR(instante: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: ZONA,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(instante);
}

/** Corre una fecha "AAAA-MM-DD" `dias` días. */
export function sumarDias(fecha: string, dias: number): string {
  const d = new Date(`${fecha}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}
