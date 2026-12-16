import { describe, expect, it } from "vitest";
import {
  add,
  allocate,
  convert,
  divRound,
  fromMinor,
  money,
  mulRatio,
  parseRatio,
  splitEven,
  sub,
  sum,
  toDecimalString,
} from "./money";

const s = toDecimalString;

describe("money", () => {
  it("guarda enteros en la unidad mínima de cada moneda", () => {
    expect(money("11353028", "ARS").amount).toBe(1135302800n);
    expect(money("0.00123456", "BTC").amount).toBe(123456n);
    expect(money(100000, "ARS").amount).toBe(10000000n);
    expect(s(money("-12.5", "USD"))).toBe("-12.50");
  });

  it("no acepta floats ni decimales de más", () => {
    expect(() => money(0.1, "ARS")).toThrow(RangeError);
    expect(() => money("1.005", "ARS")).toThrow(RangeError);
    expect(() => money("1.234,56", "ARS")).toThrow(RangeError);
    expect(s(money("1.500", "ARS"))).toBe("1.50");
  });

  it("suma sin el error de los floats", () => {
    const a = money("0.1", "USD");
    const b = money("0.2", "USD");
    expect(s(add(a, b))).toBe("0.30");
    expect(s(sub(a, b))).toBe("-0.10");
    expect(() => add(a, money(1, "ARS"))).toThrow(TypeError);
    expect(s(sum([a, b, a], "USD"))).toBe("0.40");
  });

  it("redondea las mitades lejos del cero", () => {
    expect(divRound(5n, 2n)).toBe(3n);
    expect(divRound(-5n, 2n)).toBe(-3n);
    expect(divRound(4n, 3n)).toBe(1n);
    expect(divRound(-4n, 3n)).toBe(-1n);
    expect(s(mulRatio(money(100, "ARS"), { n: 1n, d: 3n }))).toBe("33.33");
  });

  it("convierte con la cotización dada", () => {
    expect(s(convert(money(100, "USD"), "ARS", parseRatio("1677.09")))).toBe("167709.00");
    expect(s(convert(money(1000, "ARS"), "USD", { n: 1n, d: 1475n }))).toBe("0.68");
    expect(s(convert(money("0.5", "BTC"), "USD", parseRatio("98765.4321")))).toBe("49382.72");
    expect(() => parseRatio("0")).toThrow(RangeError);
  });

  it("reparte sin perder centavos", () => {
    const partes = splitEven(money(100000, "ARS"), 3);
    expect(partes.map(s)).toEqual(["33333.34", "33333.33", "33333.33"]);
    expect(s(sum(partes, "ARS"))).toBe("100000.00");
    expect(allocate(fromMinor(-100n, "ARS"), [1, 1, 1]).map((m) => m.amount)).toEqual([
      -34n,
      -33n,
      -33n,
    ]);
    expect(allocate(fromMinor(100n, "ARS"), [1, 0, 2]).map((m) => m.amount)).toEqual([
      33n,
      0n,
      67n,
    ]);
  });

  it("reparte una cuota entre 3 (caso electrodoméstico de mamá)", () => {
    // 100.000 en 3 cuotas = 33.333,33 por cuota; mi tercio = 11.111,11
    const cuota = splitEven(money(100000, "ARS"), 3)[2];
    if (!cuota) throw new Error("falta la cuota");
    expect(s(splitEven(cuota, 3)[1] ?? cuota)).toBe("11111.11");
  });
});
