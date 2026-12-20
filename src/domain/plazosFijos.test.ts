import { describe, expect, it } from "vitest";
import { tablaDeCambio } from "./cambio";
import { diasEntre, sumarDias } from "./fechas";
import { toDecimalString } from "./money";
import { estadoDelPlazo, type PlazoFijo } from "./plazosFijos";

const usdt: PlazoFijo = {
  desde: "2026-11-04",
  hasta: "2027-02-02",
  activo: "USDT",
  cantidad: "5000",
  tasa: "0.115",
  pagaEn: "USDT",
};

describe("días", () => {
  it("cuenta y suma días cruzando meses y años", () => {
    expect(diasEntre("2026-11-04", "2027-02-02")).toBe(90);
    expect(sumarDias("2026-11-04", 90)).toBe("2027-02-02");
    expect(sumarDias("2028-02-28", 1)).toBe("2028-02-29");
    expect(diasEntre("2026-12-19", "2026-11-04")).toBe(-45);
  });
});

describe("plazo fijo en especie", () => {
  it("devenga interés simple por los días corridos y proyecta el resto", () => {
    const e = estadoDelPlazo(usdt, "2026-12-19");
    expect(e).toMatchObject({ dias: 90, corridos: 45, restantes: 45, vencido: false });
    // 5000 × 0,115 × 45 / 365
    expect(toDecimalString(e.devengado)).toBe("70.890411");
    expect(toDecimalString(e.alVencimiento)).toBe("141.780822");
  });

  it("antes de empezar no devenga y después del vencimiento no sigue", () => {
    expect(toDecimalString(estadoDelPlazo(usdt, "2026-10-01").devengado)).toBe("0.000000");
    const vencido = estadoDelPlazo(usdt, "2027-03-01");
    expect(vencido).toMatchObject({ corridos: 90, restantes: 0, vencido: true });
    expect(vencido.devengado).toEqual(vencido.alVencimiento);
  });
});

describe("plazo fijo que paga en NEXO", () => {
  const nexo: PlazoFijo = { ...usdt, desde: "2026-11-01", hasta: "2026-11-11", pagaEn: "NEXO" };
  // NEXO vale 0,50 USD hasta el 5/11 y 0,25 desde el 6/11; USDT = 1 USD.
  const tabla = tablaDeCambio([
    { fecha: "2026-11-01", de: "USDT", a: "USD", tasa: "1" },
    { fecha: "2026-11-01", de: "NEXO", a: "USD", tasa: "0.5" },
    { fecha: "2026-11-06", de: "NEXO", a: "USD", tasa: "0.25" },
  ]);

  it("convierte cada día al precio de ese día", () => {
    const e = estadoDelPlazo(nexo, "2026-11-08", tabla);
    const diario = (5000 * 0.115) / 365;
    // 5 días a 0,50 (2 NEXO por dólar) y 2 a 0,25 (4 NEXO por dólar)
    expect(Number(toDecimalString(e.devengado))).toBeCloseTo(diario * (5 * 2 + 2 * 4), 6);
    // los 3 que faltan, al precio de hoy
    expect(Number(toDecimalString(e.alVencimiento))).toBeCloseTo(diario * (10 + 8 + 3 * 4), 6);
    expect(e.devengado.currency).toBe("NEXO");
  });

  it("sin cotización no inventa", () => {
    expect(() => estadoDelPlazo(nexo, "2026-11-08")).toThrow(RangeError);
  });
});
