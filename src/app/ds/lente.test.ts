import { describe, expect, it } from "vitest";
import { capsula, dibujarLente, type Fuente, type Lente, resorte } from "./lente";

const ANCHO = 200;
const ALTO = 62;
const MARGEN = 16;

/** Una barra con una raya blanca de 3 px en `x`. */
function barraCon(x: number): Fuente {
  const ancho = ANCHO + MARGEN * 2;
  const alto = ALTO + MARGEN * 2;
  const px = new Uint8ClampedArray(ancho * alto * 4);
  for (let y = 0; y < alto; y++)
    for (const c of [x - 1, x, x + 1])
      px.fill(255, (y * ancho + c + MARGEN) * 4, (y * ancho + c + MARGEN) * 4 + 4);
  return { px, ancho, alto, escala: 1, margen: MARGEN };
}
const lente = (cambios: Partial<Lente> = {}): Lente => ({
  cx: 100,
  ancho: 105,
  alto: 71,
  fuerza: 1,
  barra: { ancho: ANCHO, alto: ALTO },
  tono: [60, 60, 60],
  pagina: [20, 20, 20],
  luz: 0,
  contorno: 0,
  ...cambios,
});
function dibujo(f: Fuente, l: Lente) {
  const w = 109;
  const h = 75;
  const out = new Uint8ClampedArray(w * h * 4);
  dibujarLente(out, w, h, 1, f, l);
  /** Opacidad en un punto, desde el centro. */
  return (x: number, y: number) => out[((y + 37) * w + x + 54) * 4 + 3] as number;
}

describe("dibujarLente", () => {
  it("afuera de la cápsula no dibuja nada, y adentro deja ver el vidrio de la barra", () => {
    const en = dibujo(barraCon(0), lente());
    expect(en(-54, -37)).toBe(0);
    expect(en(0, 0)).toBe(0);
  });
  it("agranda: lo que está a 20 px del centro se ve a 23", () => {
    const f = barraCon(120);
    expect(dibujo(f, lente())(23, 0)).toBeGreaterThan(200);
    expect(dibujo(f, lente())(20, 0)).toBe(0);
  });
  it("apoyada (fuerza 0) cada cosa queda en su lugar", () => {
    const en = dibujo(barraCon(120), lente({ fuerza: 0, ancho: 86, alto: 54 }));
    expect(en(20, 0)).toBeGreaterThan(200);
    expect(en(23, 0)).toBe(0);
  });
  it("arriba y abajo mete en la lente lo que hay afuera de la barra", () => {
    const en = dibujo(barraCon(0), lente());
    expect(en(0, -33)).toBeGreaterThan(200);
    expect(en(0, 33)).toBeGreaterThan(200);
    expect(en(0, -20)).toBe(0);
  });
});

describe("resorte", () => {
  it("llega sin pasarse", () => {
    const s = { x: 0, v: 0 };
    let max = 0;
    for (let i = 0; i < 60; i++) {
      resorte(s, 100, 24, 1 / 60);
      max = Math.max(max, s.x);
    }
    expect(s.x).toBeCloseTo(100, 1);
    expect(max).toBeLessThanOrEqual(100);
  });
  it("da lo mismo a 60 que a 120 cuadros por segundo", () => {
    const a = { x: 0, v: 0 };
    const b = { x: 0, v: 0 };
    for (let i = 0; i < 6; i++) resorte(a, 100, 24, 1 / 60);
    for (let i = 0; i < 12; i++) resorte(b, 100, 24, 1 / 120);
    expect(a.x).toBeCloseTo(b.x, 6);
  });
});

it("capsula es una cápsula cerrada", () => {
  expect(capsula(50, 31, 86, 54)).toBe(
    "M34.00 4.00H66.00A27.00 27.00 0 0 1 66.00 58.00H34.00A27.00 27.00 0 0 1 34.00 4.00Z",
  );
});
