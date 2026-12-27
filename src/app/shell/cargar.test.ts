import { describe, expect, it } from "vitest";
import { achicar, SIN_BAJAR } from "./cargar";

const mover = (ys: number[], max = 1000) =>
  ys.reduce((a, y) => achicar(a, y, max), SIN_BAJAR).corto;

describe("achicar", () => {
  it("se achica al bajar y vuelve al subir", () => {
    expect(mover([200])).toBe(true);
    expect(mover([200, 400, 380])).toBe(false);
  });

  it("arriba de todo va siempre con texto", () => {
    expect(mover([10])).toBe(false);
    expect(mover([400, 0])).toBe(false);
  });

  it("no cambia con un movimiento de pocos píxeles", () => {
    expect(mover([400, 396])).toBe(true);
    expect(mover([400, 300, 304])).toBe(false);
  });

  it("bajando despacio, de a poco, también se achica", () => {
    expect(mover(Array.from({ length: 30 }, (_, i) => i * 2))).toBe(true);
  });

  it("el rebote de iOS al final no cuenta como subir", () => {
    expect(mover([900, 1000, 1060, 1020, 1000])).toBe(true);
  });

  it("que la lista se acorte no cuenta como subir, y subir después sí", () => {
    const alFinal = achicar(SIN_BAJAR, 1000, 1000);
    const corta = achicar(alFinal, 940, 940);
    expect(corta.corto).toBe(true);
    expect(achicar(corta, 900, 940).corto).toBe(false);
  });

  it("si la lista entra entera, no se achica", () => {
    expect(mover([40], 0)).toBe(false);
  });
});
