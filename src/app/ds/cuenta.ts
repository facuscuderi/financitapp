import { groupInt, MINUS } from "./format";

// La calculadora de los campos de números: «2000x3+500» vale 6500. Entiende x, X, * y × para multiplicar, / y ÷ para
// dividir, + y −; multiplicar y dividir van primero, como en papel. Todo con fracciones de bigint: nunca float.

/** Los operadores como se muestran, con su nombre para los botones de las pantallas táctiles. */
export const OPERADORES = [
  { signo: "+", nombre: "Sumar" },
  { signo: MINUS, nombre: "Restar" },
  { signo: "×", nombre: "Multiplicar" },
  { signo: "÷", nombre: "Dividir" },
] as const;

const DE_TECLA: Record<string, string> = {
  x: "×",
  X: "×",
  "*": "×",
  "/": "÷",
  "-": MINUS,
  "–": MINUS,
};
/** Cuántos decimales se dejan escribir adentro de una cuenta (10.000 × 1,035). */
const DECIMALES_EN_CUENTA = 8;

const conSignos = (s: string) => s.replace(/[xX*/–-]/g, (c) => DE_TECLA[c] ?? c);

export const esOperador = (c: string) => /[+−×÷]/.test(c);

/** ¿Hay una cuenta escrita, o es un número solo? Un «−» adelante es el signo, no una resta. */
export const esCuenta = (s: string) => /[\d,.]\s*[+−×÷]/.test(conSignos(s));

/**
 * Un número escrito a mano, con punto decimal: «1.234,5» → «1234.5», «1.500» → «1500» (miles con punto) y «0.5» queda
 * igual. No revisa que sea un número.
 */
export function aDecimal(s: string): string {
  const t = s.replace(/\s/g, "");
  if (t.includes(",")) return t.replace(/\./g, "").replace(",", ".");
  return /^[1-9]\d{0,2}(\.\d{3})+$/.test(t) ? t.replace(/\./g, "") : t;
}

type Fraccion = readonly [bigint, bigint];

function fraccion(s: string): Fraccion | null {
  // a medio escribir: «5,» es 5 y «,5» es 0,5
  const t = aDecimal(s.trim().replace(/[.,]$/, "").replace(/^,/, "0,"));
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  const [e = "0", d = ""] = t.split(".");
  return [BigInt(e + d), 10n ** BigInt(d.length)];
}

/** Redondea a `decimales` (la mitad, para afuera) y lo da como decimal de máquina, sin ceros de más. */
function redondear([n, d]: Fraccion, decimales: number): string {
  const neg = n < 0n;
  const m = (neg ? -n : n) * 10n ** BigInt(decimales);
  const q = ((2n * m + d) / (2n * d)).toString().padStart(decimales + 1, "0");
  const corte = q.length - decimales;
  const dec = q.slice(corte).replace(/0+$/, "");
  const r = q.slice(0, corte) + (dec ? `.${dec}` : "");
  return neg && r !== "0" ? `-${r}` : r;
}

/**
 * Lo que da la cuenta, como decimal de máquina («6500.5»). Un operador al final, a medio escribir, no cuenta. null si
 * no se entiende o divide por cero.
 */
export function resolver(s: string, decimales: number): string | null {
  let t = conSignos(s).trim();
  const neg = t.startsWith(MINUS);
  if (neg) t = t.slice(1);
  t = t.replace(/\s*[+−×÷]\s*$/, "");
  const partes = t.split(/([+−×÷])/);
  const primero = fraccion(partes[0] ?? "");
  if (!primero) return null;
  // los términos se suman al final; × y ÷ operan sobre el último
  const terminos: Fraccion[] = [neg ? [-primero[0], primero[1]] : primero];
  for (let i = 1; i < partes.length; i += 2) {
    const f = fraccion(partes[i + 1] ?? "");
    if (!f) return null;
    const [n, d] = f;
    const ult = terminos[terminos.length - 1] as Fraccion;
    switch (partes[i]) {
      case "+":
        terminos.push(f);
        break;
      case MINUS:
        terminos.push([-n, d]);
        break;
      case "×":
        terminos[terminos.length - 1] = [ult[0] * n, ult[1] * d];
        break;
      default:
        if (n === 0n) return null;
        terminos[terminos.length - 1] = [ult[0] * d, ult[1] * n];
    }
  }
  return redondear(
    terminos.reduce(([a, b], [n, d]) => [a * d + n * b, b * d]),
    decimales,
  );
}

function numero(s: string, decimales: number): string {
  const ci = s.indexOf(",");
  let int = (ci >= 0 ? s.slice(0, ci) : s).replace(/^0+(?=\d)/, "");
  if (ci < 0) return groupInt(int);
  if (int === "") int = "0";
  const dec = s
    .slice(ci + 1)
    .replace(/,/g, "")
    .slice(0, decimales);
  return `${groupInt(int)},${dec}`;
}

/**
 * Lo escrito en un `AmountInput`, con los miles puestos en cada número y los operadores con su signo. Dos operadores
 * seguidos: queda el último. Un número solo lleva dos decimales.
 */
export function formatear(raw: string, conNegativos?: boolean, cuenta = esCuenta(raw)): string {
  const s = conSignos(raw).replace(/[^\d,+−×÷]/g, "");
  const neg = !!conNegativos && s.startsWith(MINUS);
  const cuerpo = s
    .replace(/^[+−×÷]+/, "")
    .split(/([+−×÷]+)/)
    .map((x, i) => (i % 2 ? x.slice(-1) : numero(x, cuenta ? DECIMALES_EN_CUENTA : 2)))
    .join("");
  return (neg ? MINUS : "") + cuerpo;
}

/** Dónde queda el cursor en el texto con formato, si en lo escrito estaba en `pos`. */
export function cursorEn(raw: string, pos: number, conNegativos?: boolean): number {
  const t = formatear(raw, conNegativos);
  const antes = formatear(raw.slice(0, pos), conNegativos, esCuenta(raw));
  const inicio = t.startsWith(MINUS) ? 1 : 0;
  let faltan = antes.replace(/^−/, "").replace(/\./g, "").length;
  let i = inicio;
  for (; i < t.length && faltan > 0; i++) if (t.charAt(i) !== ".") faltan--;
  return i;
}
