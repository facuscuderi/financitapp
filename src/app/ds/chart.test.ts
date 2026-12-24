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
