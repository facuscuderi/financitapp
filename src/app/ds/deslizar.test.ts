import { describe, expect, it } from "vitest";
import { altoEn, destino, partesDe, tironDe } from "./deslizar";

describe("las tabs que se deslizan", () => {
  it("entre dos tabs las partes suman 1", () => {
    expect(partesDe(1.25, 3)).toEqual([0, 0.75, 0.25]);
  });
  it("al soltar va a la más cercana, y con un tirón a la de al lado", () => {
    expect([0.4, 0.6].map((x) => destino(0, x, 0, 3))).toEqual([0, 1]);
    expect(destino(0, 0.1, 0.5, 3)).toBe(1);
    expect(destino(1, 0.9, -0.5, 3)).toBe(0);
    // agarrada a mitad de camino, a la que sigue para ese lado, sin saltearse ninguna
    expect([destino(0.5, 0.6, 0.5, 3), destino(0.5, 0.4, -0.5, 3)]).toEqual([1, 0]);
    expect([destino(2, 2, 0.5, 3), destino(0, 0, -0.5, 3)]).toEqual([2, 0]);
  });
  it("el tirón es lo de los últimos 100 ms: un temblor al soltar no lo borra y frenar sí", () => {
    const m = [0, 16, 32, 48, 64].map((t) => ({ x: -t, t }));
    expect(tironDe(m, 64)).toBe(-1);
    expect(tironDe([...m, { x: -64, t: 80 }], 84)).toBeCloseTo(-0.8);
    expect(tironDe(m, 300)).toBe(0);
    expect(tironDe([], 10)).toBe(0);
    // con cuadros de 50 ms sigue siendo un tirón
    expect(
      tironDe(
        [0, 50, 100, 150].map((t) => ({ x: t / 2, t })),
        200,
      ),
    ).toBe(0.5);
  });
  it("el alto pasa de un panel al otro, y pasado el borde queda en el último", () => {
    expect([0, 0.5, 1, 1.4, -0.2].map((x) => altoEn(x, [1000, 200]))).toEqual([
      1000, 600, 200, 200, 1000,
    ]);
    expect(altoEn(0, [])).toBe(0);
  });
});
