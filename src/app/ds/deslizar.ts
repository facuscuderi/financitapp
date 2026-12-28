// La cuenta de las tabs que se deslizan: `prog` es por dónde va el paso de una a otra (0 la primera, 1,5 a mitad de camino
// entre la segunda y la tercera).

/** Cuánto tiene de activa cada tab, de 0 a 1. Entre dos vecinas siempre suma 1. */
export function partesDe(prog: number, n: number): number[] {
  return Array.from({ length: n }, (_, i) => Math.max(0, 1 - Math.abs(prog - i)));
}

/** Siempre adentro de las `n` tabs. */
export function acotar(prog: number, n: number): number {
  return Math.max(0, Math.min(n - 1, prog));
}

/**
 * A qué tab va al soltar: con un tirón (`vel`, en px por ms y hacia dónde avanza), a la de al lado de donde arrancó;
 * sin él, a la más cercana.
 */
export function destino(base: number, prog: number, vel: number, n: number): number {
  if (Math.abs(vel) <= 0.3) return acotar(Math.round(prog), n);
  return acotar(vel > 0 ? Math.floor(base + 1.001) : Math.ceil(base - 1.001), n);
}

/** Dónde estaba el dedo (px) y cuándo (ms). */
export interface Muestra {
  x: number;
  t: number;
}

/**
 * El tirón con que se suelta en `t`, en px por ms: a qué velocidad venía en los últimos 100 ms que se movió. Si estuvo quieto
 * antes de soltar, 0. No se cuenta lo que pasa hasta soltar: en un teléfono lento un tirón parecería una frenada.
 */
export function tironDe(muestras: readonly Muestra[], t: number): number {
  const a = muestras.at(-1);
  if (!a || t - a.t > 80) return 0;
  const de = muestras.find((m) => a.t - m.t <= 100);
  return de && a.t > de.t ? (a.x - de.x) / (a.t - de.t) : 0;
}

/** El alto que toca yendo por `prog`, entre lo que miden los dos paneles que se ven. */
export function altoEn(prog: number, altos: readonly number[]): number {
  const q = acotar(prog, altos.length);
  const i = Math.floor(q);
  const este = altos[i] ?? 0;
  return este + ((altos[i + 1] ?? este) - este) * (q - i);
}
