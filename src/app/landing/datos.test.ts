import { describe, expect, it } from "vitest";
import { CUANTOS_MESES, ENTRA, GASTOS, gastado, queda } from "./datos";

const MESES = Array.from({ length: CUANTOS_MESES }, (_, m) => m);

describe("el mes de ejemplo", () => {
  it("lo que queda sube todos los meses, también cuando ajusta el alquiler", () => {
    expect(MESES.map(queda)).toEqual([423_200, 587_000, 729_350, 892_550, 1_079_450, 1_201_200]);
  });

  it("gasto y resto dan siempre lo que entra", () => {
    for (const m of MESES) expect(gastado(m) + queda(m)).toBe(ENTRA);
  });

  it("una cuota no pasa de la última", () => {
    for (const g of GASTOS)
      for (const m of MESES) {
        if (!g.cuota || !g.monto(m)) continue;
        const [va = 0, de = 0] = g.cuota(m).split("/").map(Number);
        expect(va).toBeLessThanOrEqual(de);
      }
  });
});
