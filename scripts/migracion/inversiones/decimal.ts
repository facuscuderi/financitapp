/**
 * Decimales de los exports sin pasar por float: lo que viene de un xlsx o un CSV es texto
 * ("8542.6666666666", "1.2E-5", "$1,234.56") y se redondea una sola vez, con bigint, al estilo del
 * motor (mitades lejos del cero).
 */
import { divRound, formatScaled, pow10 } from "../../../src/domain/money";

const NUMERO = /^([+-])?(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/;

/** Lee un decimal de máquina (con exponente opcional) como fracción exacta n / 10^k. */
function fraccion(valor: string): { n: bigint; escala: number } {
  const m = NUMERO.exec(valor.trim());
  if (!m || (m[2] === "" && (m[3] ?? "") === "")) {
    throw new RangeError(`No es un número: "${valor}"`);
  }
  const [, signo, entero = "", frac = "", exp = "0"] = m;
  let n = BigInt(`${entero}${frac}` || "0");
  let escala = frac.length - Number(exp);
  if (escala < 0) {
    n *= pow10(-escala);
    escala = 0;
  }
  return { n: signo === "-" ? -n : n, escala };
}

/** El valor redondeado a `decimales` decimales, como "1234.50". */
export function aDecimal(valor: string | number, decimales: number): string {
  const { n, escala } = fraccion(String(valor));
  const escalado =
    escala <= decimales ? n * pow10(decimales - escala) : divRound(n, pow10(escala - decimales));
  return formatScaled(escalado, decimales);
}

/** Como `aDecimal`, sin ceros de más a la derecha ("15", "0.5"). */
export function aCantidad(valor: string | number, decimales = 12): string {
  return aDecimal(valor, decimales).replace(/\.?0+$/, "") || "0";
}

/** Valor absoluto de un decimal en string. */
export function abs(valor: string): string {
  return valor.trim().replace(/^[+-]/, "");
}

export function esNegativo(valor: string): boolean {
  return fraccion(valor).n < 0n;
}

/** a ± b con `decimales` decimales. */
export function sumar(a: string, b: string, decimales: number): string {
  const x = BigInt(aDecimal(a, decimales).replace(".", ""));
  const y = BigInt(aDecimal(b, decimales).replace(".", ""));
  return formatScaled(x + y, decimales);
}

export function restar(a: string, b: string, decimales: number): string {
  return sumar(a, b.startsWith("-") ? b.slice(1) : `-${b}`, decimales);
}

/** a × b redondeado a `decimales`. */
export function multiplicar(a: string, b: string, decimales: number): string {
  const x = fraccion(a);
  const y = fraccion(b);
  const escala = x.escala + y.escala;
  return formatScaled(divRound(x.n * y.n * pow10(decimales), pow10(escala)), decimales);
}

/** a / b redondeado a `decimales`. */
export function dividir(a: string, b: string, decimales: number): string {
  const x = fraccion(a);
  const y = fraccion(b);
  if (y.n === 0n) throw new RangeError("División por cero");
  // (x.n / 10^xe) / (y.n / 10^ye) = x.n * 10^ye / (y.n * 10^xe)
  return formatScaled(
    divRound(x.n * pow10(y.escala + decimales), y.n * pow10(x.escala)),
    decimales,
  );
}

/** "$1,234.56" o "$0.12" (Nexo) como "1234.56". */
export function dolaresNexo(valor: string): string {
  return valor.replace(/[$,\s]/g, "");
}
