import { expect, it } from "vitest";
import { escala, sostener } from "./Chart";

const de = (vals: number[]) => escala(vals, 14, 178, false);

it("la escala se queda mientras el último punto entre, y se rehace si no entra o queda grande", () => {
  const antes = de([100, 190]);
  expect([antes.min, antes.max]).toEqual([100, 200]);
  expect(sostener(antes, de([100, 199]), [100, 199])).toBe(antes);
  const mayor = de([100, 205]);
  expect(sostener(antes, mayor, [100, 205])).toBe(mayor);
  // de vuelta abajo de la marca, no salta otra vez
  expect(sostener(mayor, de([100, 199]), [100, 199])).toBe(mayor);
  const chica = de([100, 110]);
  expect(sostener(mayor, chica, [100, 110])).toBe(chica);
  expect(sostener(null, chica, [100, 110])).toBe(chica);
});

it("los conteos marcan solo enteros en el eje, también con muy poca gente", () => {
  const marcas = (vals: number[]) => escala(vals, 14, 178, true, true).ticks;
  expect(marcas([0, 0])).toEqual([0, 1, 2, 3, 4]);
  expect(marcas([1, 1])).toEqual([0, 1, 2, 3, 4]);
  expect(marcas([7, 5])).toEqual([0, 2, 4, 6, 8]);
  expect(marcas([10])).toEqual([0, 3, 6, 9, 12]);
  expect(marcas([396])).toEqual([0, 100, 200, 300, 400]);
});
