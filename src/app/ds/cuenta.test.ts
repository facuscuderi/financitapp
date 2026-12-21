import { describe, expect, it } from "vitest";
import { cursorEn, esCuenta, formatear, resolver } from "./cuenta";

describe("resolver", () => {
  it("entiende todas las formas de escribir cada operación", () => {
    for (const s of ["2000x2000", "2000X2000", "2000*2000", "2.000 × 2.000"])
      expect(resolver(s, 2)).toBe("4000000");
    expect(resolver("100/8", 2)).toBe("12.5");
    expect(resolver("100÷8", 2)).toBe("12.5");
    expect(resolver("100-30", 2)).toBe("70");
    expect(resolver("1.500,50+0,5", 2)).toBe("1501");
  });

  it("multiplica y divide antes de sumar y restar", () => {
    expect(resolver("100+50x2-10/4", 2)).toBe("197.5");
    expect(resolver("100/3x3", 2)).toBe("100");
  });

  it("es exacta y redondea la mitad para afuera", () => {
    expect(resolver("0,1+0,2", 8)).toBe("0.3");
    expect(resolver("1,15x1,5", 2)).toBe("1.73");
    expect(resolver("0-1,15x1,5", 2)).toBe("-1.73");
    expect(resolver("10/3", 0)).toBe("3");
    expect(resolver("0,00012x3", 8)).toBe("0.00036");
  });

  it("aguanta la cuenta a medio escribir y el signo de adelante", () => {
    expect(resolver("2000x", 2)).toBe("2000");
    expect(resolver("2000x5,", 2)).toBe("10000");
    expect(resolver("−500+200", 2)).toBe("-300");
  });

  it("no inventa: dividir por cero o algo que no se entiende da null", () => {
    expect(resolver("10/0", 2)).toBeNull();
    expect(resolver("5xrp", 2)).toBeNull();
    expect(resolver("", 2)).toBeNull();
  });
});

describe("esCuenta", () => {
  it("un número solo, aunque sea negativo, no es una cuenta", () => {
    expect(esCuenta("1.234,5")).toBe(false);
    expect(esCuenta("-500")).toBe(false);
    expect(esCuenta("-500+1")).toBe(true);
    expect(esCuenta("500x")).toBe(true);
  });
});

describe("formatear", () => {
  it("pone los miles en cada número y el signo de cada operación", () => {
    expect(formatear("2000x2000")).toBe("2.000×2.000");
    expect(formatear("12500/3-1000,5")).toBe("12.500÷3−1.000,5");
  });

  it("un número solo sigue como siempre", () => {
    expect(formatear("0012345,678")).toBe("12.345,67");
    expect(formatear(",5")).toBe("0,5");
    expect(formatear("-2000")).toBe("2.000");
    expect(formatear("-2000", true)).toBe("−2.000");
  });

  it("dos operadores seguidos: queda el último", () => {
    expect(formatear("5+x3")).toBe("5×3");
  });

  it("en una cuenta entran más de dos decimales", () => {
    expect(formatear("10000x1,035")).toBe("10.000×1,035");
  });
});

describe("cursorEn", () => {
  it("sigue al que escribe", () => {
    expect(cursorEn("1.2345", 6)).toBe(6); // 12.345|
    expect(cursorEn("2.000x", 6)).toBe(6); // 2.000×|
    expect(cursorEn("5×-3", 3)).toBe(2); // 5−|3
    expect(cursorEn("−2000", 1, true)).toBe(1);
    expect(cursorEn("2.0005", 5)).toBe(5); // 20.00|5
  });
});
