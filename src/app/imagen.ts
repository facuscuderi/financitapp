/**
 * La imagen para compartir una cuenta por WhatsApp (canvas: `AgosImagen.dc.html`). Se dibuja con Canvas 2D sobre la
 * lámina de 540 × 675 a escala 2, así sale a 1080 × 1350 y nítida en el celu. No se saca una captura del DOM: en
 * Safari de iOS las capturas con `foreignObject` salen en blanco o sin la fuente. Colores y fuente salen de los
 * tokens del tema activo.
 */
import { type Money, toDecimalString } from "../domain";
import { MINUS, NB, splitDecimal } from "./ds/format";

export interface DatosImagen {
  /** «Cuentas con Agos». */
  titulo: string;
  /** «Diciembre 2026». */
  mes: string;
  /** «Al 14 de diciembre». */
  al: string;
  /** «Te debo» y «Me debés», cada una con sus filas y lo que suman. */
  secciones: readonly {
    titulo: string;
    filas: readonly { pre: string; desc: string; monto: Money }[];
    subtotal: Money;
  }[];
  /** «En total me debés», «En total te debo», «Estamos a mano». */
  totalLabel: string;
  total: Money;
  /** «$» o «USD». */
  sim: string;
}

export const ANCHO = 540;
export const ALTO = 675;
export const ESCALA = 2;
const PAD = 40;
/** Alto del título de una sección, de una fila y el aire entre secciones: con 7 filas en dos secciones, entra justo. */
const TITULO = 32;
const FILA = 36;
const AIRE = 18;

interface Tokens {
  surface: string;
  ink: string;
  ink3: string;
  line: string;
  font: string;
}

function tokens(): Tokens {
  const cs = getComputedStyle(document.documentElement);
  const v = (n: string, def: string) => cs.getPropertyValue(n).trim() || def;
  return {
    surface: v("--surface", "#fff"),
    ink: v("--ink", "#1c1b19"),
    ink3: v("--ink-3", "#8a877f"),
    line: v("--line", "#e4e1da"),
    font: v("--font-sans", '"Schibsted Grotesk", system-ui, sans-serif'),
  };
}

type Ctx = CanvasRenderingContext2D & { letterSpacing?: string };

function fuente(ctx: Ctx, t: Tokens, peso: number, px: number, espaciado = 0) {
  ctx.font = `${peso} ${px}px ${t.font}`;
  if ("letterSpacing" in ctx) ctx.letterSpacing = `${espaciado}px`;
}

/** La línea base de un texto con la fuente actual dentro de una caja de alto `alto` que arranca en `top`, como CSS. */
function base(ctx: Ctx, top: number, alto: number): number {
  const m = ctx.measureText("Hg");
  const asc = m.fontBoundingBoxAscent ?? m.actualBoundingBoxAscent;
  const desc = m.fontBoundingBoxDescent ?? m.actualBoundingBoxDescent;
  return top + (alto - (asc + desc)) / 2 + asc;
}

/** Corta con «…» lo que no entra en `max`. */
function cortar(ctx: Ctx, s: string, max: number): string {
  if (ctx.measureText(s).width <= max) return s;
  let t = s;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > max) t = t.slice(0, -1);
  return `${t.trimEnd()}…`;
}

/**
 * Un importe con los centavos más chicos y al 65 %, como `Amount`. `borde` es el derecho, o el izquierdo con
 * `izquierda`.
 */
function monto(
  ctx: Ctx,
  t: Tokens,
  m: Money,
  sim: string,
  borde: number,
  top: number,
  o: {
    px: number;
    alto: number;
    peso: number;
    espaciado: number;
    centavos: number;
    izquierda?: boolean;
  },
): number {
  const p = splitDecimal(toDecimalString(m), 2);
  const entero = `${p.neg ? MINUS + NB : ""}${sim}${NB}${p.int}`;
  const cents = `,${p.dec}`;
  fuente(ctx, t, o.peso, o.px, o.espaciado);
  const y = base(ctx, top, o.alto);
  const w1 = ctx.measureText(entero).width;
  fuente(ctx, t, 500, o.px * o.centavos, 0);
  const w2 = ctx.measureText(cents).width;
  const x = o.izquierda ? borde : borde - w1 - w2;
  ctx.fillStyle = t.ink;
  fuente(ctx, t, o.peso, o.px, o.espaciado);
  ctx.fillText(entero, x, y);
  fuente(ctx, t, 500, o.px * o.centavos, 0);
  ctx.globalAlpha = 0.65;
  ctx.fillText(cents, x + w1, y);
  ctx.globalAlpha = 1;
  return w1 + w2;
}

/** El anillo del logo: 6 tramos, 4 pagados (`Mark` del DS). */
function anillo(ctx: Ctx, t: Tokens, x: number, y: number, size: number) {
  const s = size / 48;
  const r = 15 * s;
  const gap = 7;
  ctx.save();
  ctx.strokeStyle = t.ink;
  ctx.lineWidth = 5 * s;
  ctx.lineCap = "butt";
  for (let i = 0; i < 6; i++) {
    const a0 = ((-90 + i * 60 + gap) * Math.PI) / 180;
    const a1 = ((-90 + (i + 1) * 60 - gap) * Math.PI) / 180;
    ctx.globalAlpha = i < 4 ? 1 : 0.22;
    ctx.beginPath();
    ctx.arc(x + 24 * s, y + 24 * s, r, a0, a1);
    ctx.stroke();
  }
  ctx.restore();
}

/** Espera la fuente del DS en los pesos que usa la imagen (si no, el canvas dibuja con la del sistema). */
async function cargarFuente(t: Tokens) {
  if (!document.fonts) return;
  await Promise.all([400, 500, 600].map((w) => document.fonts.load(`${w} 16px ${t.font}`)));
}

/** Dibuja la imagen y la devuelve como PNG de 1080 × 1350. */
export async function dibujarImagen(d: DatosImagen): Promise<Blob> {
  const t = tokens();
  await cargarFuente(t);
  const canvas = document.createElement("canvas");
  canvas.width = ANCHO * ESCALA;
  canvas.height = ALTO * ESCALA;
  const ctx = canvas.getContext("2d") as Ctx | null;
  if (!ctx) throw new Error("Este navegador no puede dibujar la imagen");
  ctx.scale(ESCALA, ESCALA);
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = t.surface;
  ctx.fillRect(0, 0, ANCHO, ALTO);
  const der = ANCHO - PAD;

  // arriba: el logo (anillo de 33 y la palabra en 22) y la fecha
  const fila0 = 33;
  anillo(ctx, t, PAD, PAD, fila0);
  fuente(ctx, t, 600, 22, -0.66);
  ctx.fillStyle = t.ink;
  ctx.fillText("financitapp", PAD + fila0 + 9, base(ctx, PAD + (fila0 - 22) / 2, 22));
  fuente(ctx, t, 400, 13);
  ctx.fillStyle = t.ink3;
  ctx.textAlign = "right";
  ctx.fillText(d.al, der, base(ctx, PAD + (fila0 - 18) / 2, 18));
  ctx.textAlign = "left";

  // el mes y el título
  let y = PAD + fila0 + 40;
  fuente(ctx, t, 400, 13);
  ctx.fillText(d.mes, PAD, base(ctx, y, 18));
  y += 18 + 2;
  fuente(ctx, t, 600, 28, -0.56);
  ctx.fillStyle = t.ink;
  ctx.fillText(cortar(ctx, d.titulo, der - PAD), PAD, base(ctx, y, 34));
  y += 34 + 24;

  // «Te debo» y «Me debés»: el título con lo que suma y abajo sus filas, con la etiqueta de 52 y el monto a la derecha
  const divisor = () => {
    ctx.globalAlpha = 0.65;
    ctx.fillStyle = t.line;
    ctx.fillRect(PAD, y, der - PAD, 1);
    ctx.globalAlpha = 1;
    y += 1;
  };
  d.secciones.forEach((s, k) => {
    if (k > 0) y += AIRE;
    fuente(ctx, t, 600, 15);
    ctx.fillStyle = t.ink;
    ctx.fillText(s.titulo, PAD, base(ctx, y + 4, 20));
    monto(ctx, t, s.subtotal, d.sim, der, y + 4, {
      px: 15,
      alto: 20,
      peso: 600,
      espaciado: 0,
      centavos: 0.85,
    });
    y += TITULO;
    for (const f of s.filas) {
      divisor();
      if (f.pre) {
        const ty = y + 8;
        ctx.strokeStyle = t.line;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(PAD + 0.5, ty + 0.5, 51, 19, 4);
        ctx.stroke();
        fuente(ctx, t, 500, 12);
        ctx.fillStyle = t.ink3;
        ctx.textAlign = "center";
        ctx.fillText(f.pre, PAD + 26, base(ctx, ty + 2, 16));
        ctx.textAlign = "left";
      }
      // el monto primero, para saber cuánto lugar le queda al nombre
      const ancho = monto(ctx, t, f.monto, d.sim, der, y + 8, {
        px: 15,
        alto: 20,
        peso: 400,
        espaciado: 0,
        centavos: 0.85,
      });
      fuente(ctx, t, 400, 15);
      ctx.fillStyle = t.ink;
      const x = f.pre ? PAD + 52 + 12 : PAD;
      ctx.fillText(cortar(ctx, f.desc, der - x - ancho - 12), x, base(ctx, y + 8, 20));
      y += FILA - 1;
    }
  });

  // abajo: lo que se deben, en grande
  const pie = ALTO - PAD - (1 + 24 + 18 + 4 + 38);
  ctx.fillStyle = t.line;
  ctx.fillRect(PAD, pie, der - PAD, 1);
  fuente(ctx, t, 400, 13);
  ctx.fillStyle = t.ink3;
  ctx.fillText(d.totalLabel, PAD, base(ctx, pie + 25, 18));
  monto(ctx, t, d.total, d.sim, PAD, pie + 25 + 18 + 4, {
    px: 32,
    alto: 38,
    peso: 600,
    espaciado: -0.64,
    centavos: 0.7,
    izquierda: true,
  });

  return new Promise((ok, mal) =>
    canvas.toBlob((b) => (b ? ok(b) : mal(new Error("No se pudo armar la imagen"))), "image/png"),
  );
}
