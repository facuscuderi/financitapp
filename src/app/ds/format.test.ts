import { describe, expect, it } from "vitest";
import { formatEje, NB } from "./format";

// las marcas llevan espacio duro entre la moneda y el número
const n = (s: string) => s.replaceAll(NB, " ");

describe("formatEje", () => {
  it("deja las marcas compactas cuando no chocan", () => {
    expect(formatEje([30e6, 35e6, 40e6, 45e6, 50e6]).map(n)).toEqual([
      "$ 30 M",
      "$ 35 M",
      "$ 40 M",
      "$ 45 M",
      "$ 50 M",
    ]);
  });

  it("con un rango chico usa la precisión del paso", () => {
    expect(formatEje([17600, 17650, 17700, 17750, 17800], "US$").map(n)).toEqual([
      "US$ 17.600",
      "US$ 17.650",
      "US$ 17.700",
      "US$ 17.750",
      "US$ 17.800",
    ]);
    expect(formatEje([42500, 45000, 47500, 50000, 52500]).map(n)).toEqual([
      "$ 42.500",
      "$ 45.000",
      "$ 47.500",
      "$ 50.000",
      "$ 52.500",
    ]);
    expect(formatEje([41.2e6, 41.25e6, 41.3e6, 41.35e6, 41.4e6]).map(n)).toEqual([
      "$ 41,20 M",
      "$ 41,25 M",
      "$ 41,30 M",
      "$ 41,35 M",
      "$ 41,40 M",
    ]);
  });
});
