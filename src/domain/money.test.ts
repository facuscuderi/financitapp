import { describe, expect, it } from "vitest";
import { convert, share } from "./money";

describe("money", () => {
  it("convierte con la cotización dada", () => {
    expect(convert(100, 1677.09)).toBeCloseTo(167709);
  });

  it("rechaza cotizaciones inválidas", () => {
    expect(() => convert(100, 0)).toThrow(RangeError);
  });

  it("reparte una cuota entre 3 (caso electrodoméstico de mamá)", () => {
    // 100.000 en 3 cuotas = 33.333,33 por cuota; mi tercio = 11.111,11
    expect(share(100000 / 3, 3)).toBe(11111.11);
  });
});
