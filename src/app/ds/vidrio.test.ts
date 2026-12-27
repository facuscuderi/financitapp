import { describe, expect, it } from "vitest";
import { acotar, destino, partesDe } from "./deslizar";
import { avanzar, crece, type Resorte, tirar } from "./vidrio";

describe("el botón de vidrio", () => {
  it("crece 16 px si es redondo, 12 si lleva texto y 6 con el mouse", () => {
    expect(crece(36, 36, false)).toBe(16);
    expect(crece(120, 36, false)).toBe(12);
    expect(crece(36, 36, true)).toBe(6);
    expect(crece(120, 36, true)).toBe(6);
  });

  it("sigue al dedo con resistencia y nunca pasa de 9 px", () => {
    expect(tirar(0)).toBe(0);
    expect(tirar(60)).toBeCloseTo(4.5);
    expect(tirar(-60)).toBeCloseTo(-4.5);
    expect(tirar(5000)).toBeLessThan(9);
  });

  it("al soltar baja hasta cerca del 90 % y termina en su tamaño", () => {
    const r: Resorte = { x: 1 + 16 / 36, v: 0 };
    let minimo = 1;
    for (let i = 0; i < 1200; i++) {
      avanzar(r, 1, 17, 0.37, 1 / 1000);
      minimo = Math.min(minimo, r.x);
    }
    expect(minimo).toBeGreaterThan(0.86);
    expect(minimo).toBeLessThan(0.92);
    expect(r.x).toBeCloseTo(1, 2);
  });
});

describe("las tabs que se deslizan", () => {
  it("reparten lo activo entre las dos vecinas", () => {
    expect(partesDe(0, 3)).toEqual([1, 0, 0]);
    expect(partesDe(1.25, 3)).toEqual([0, 0.75, 0.25]);
  });

  it("al soltar sin velocidad van a la más cercana", () => {
    expect(destino(0, 0.4, 0, 3)).toBe(0);
    expect(destino(0, 0.6, 0.1, 3)).toBe(1);
    expect(destino(0, 1.7, 0, 3)).toBe(2);
  });

  it("con un tirón corto pasan a la de al lado, sin salirse", () => {
    expect(destino(0, 0.1, 0.8, 3)).toBe(1);
    expect(destino(1, 0.9, -0.8, 3)).toBe(0);
    expect(destino(2, 2, 0.8, 3)).toBe(2);
    expect(destino(0, 0, -0.8, 3)).toBe(0);
    expect(acotar(-0.4, 3)).toBe(0);
  });
});
