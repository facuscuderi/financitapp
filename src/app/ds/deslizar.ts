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

/** En qué tab está una caja de paneles de `ancho` px corrida `x`; `null` si quedó entre dos. */
export function enTab(x: number, ancho: number, n: number): number | null {
  const i = acotar(Math.round(x / ancho), n);
  return Math.abs(x - i * ancho) <= 2 ? i : null;
}

/** El alto que toca yendo por `prog`, entre lo que miden los dos paneles que se ven. */
export function altoEn(prog: number, altos: readonly number[]): number {
  const q = acotar(prog, altos.length);
  const i = Math.floor(q);
  const este = altos[i] ?? 0;
  return este + ((altos[i + 1] ?? este) - este) * (q - i);
}
