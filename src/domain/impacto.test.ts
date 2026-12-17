import { describe, expect, it } from "vitest";
import { cuotaDelMes, planDeCuotas } from "./cuotas";
import { diaDelMes, fecha, mesDe, mesesEntre, sumarMeses } from "./fechas";
import { cierreDelMes, cierreQueToma, mesDeImpacto, type Tarjeta } from "./impacto";
import { money } from "./money";

const VISA: Tarjeta = { tipo: "credito", cierre: 24 };
const MASTER: Tarjeta = { tipo: "credito", cierre: 22 };

describe("fechas", () => {
  it("corre meses cruzando el año", () => {
    expect(sumarMeses("2026-12", 1)).toBe("2027-01");
    expect(sumarMeses("2026-01", -1)).toBe("2025-12");
    expect(sumarMeses("2026-08", 23)).toBe("2028-07");
    expect(mesesEntre("2026-11", "2027-02")).toBe(3);
  });

  it("valida fechas y ajusta el día al largo del mes", () => {
    expect(() => fecha(2026, 2, 29)).toThrow(RangeError);
    expect(fecha(2028, 2, 29)).toBe("2028-02-29");
    expect(diaDelMes("2027-02", 31)).toBe("2027-02-28");
    expect(mesDe("2026-12-31")).toBe("2026-12");
    expect(() => mesDe("2026-13-01")).toThrow(RangeError);
  });
});

describe("mes de impacto", () => {
  it("débito, saldo, transferencia y efectivo van al mismo mes", () => {
    for (const tipo of [
      "debito",
      "saldo",
      "transferencia",
      "efectivo",
      "debito_automatico",
    ] as const) {
      expect(mesDeImpacto("2026-12-31", { tipo })).toBe("2026-12");
    }
  });

  it("crédito: hasta el cierre al mes siguiente, después al otro (Visa cierra el 24)", () => {
    expect(mesDeImpacto("2026-12-01", VISA)).toBe("2027-01");
    expect(mesDeImpacto("2026-12-24", VISA)).toBe("2027-01");
    expect(mesDeImpacto("2026-12-25", VISA)).toBe("2027-02");
  });

  it("Master cierra el 22", () => {
    expect(mesDeImpacto("2026-11-22", MASTER)).toBe("2026-12");
    expect(mesDeImpacto("2026-11-23", MASTER)).toBe("2027-01");
  });

  it("un cierre que no existe en el mes cae el último día", () => {
    const t: Tarjeta = { tipo: "credito", cierre: 30 };
    expect(cierreDelMes(t, "2027-02")).toBe("2027-02-28");
    expect(mesDeImpacto("2027-02-28", t)).toBe("2027-03");
    expect(mesDeImpacto("2027-01-31", t)).toBe("2027-03");
  });

  it("el calendario del banco pisa la regla por defecto", () => {
    const visa: Tarjeta = { ...VISA, cierres: { "2026-12": "2026-12-26" } };
    expect(cierreQueToma(visa, "2026-12-25")).toBe("2026-12-26");
    expect(mesDeImpacto("2026-12-25", visa)).toBe("2027-01");
    expect(mesDeImpacto("2026-12-27", visa)).toBe("2027-02");
    // enero no está en el calendario: vuelve al 24
    expect(mesDeImpacto("2027-01-25", visa)).toBe("2027-03");
  });

  it("rechaza días de cierre imposibles", () => {
    expect(() => mesDeImpacto("2026-12-01", { tipo: "credito", cierre: 0 })).toThrow(RangeError);
  });

  it("en 1 pago o en cuotas entra igual: el 16/12 con Visa, en enero", () => {
    const plan = planDeCuotas({
      total: money(60000, "ARS"),
      cantidad: 3,
      primera: mesDeImpacto("2026-12-16", VISA),
    });
    expect(mesDeImpacto("2026-12-16", VISA)).toBe("2027-01");
    expect(cuotaDelMes(plan, "2027-01")?.numero).toBe(1);
    expect(cuotaDelMes(plan, "2026-12")).toBeNull();
  });

  it("lo que pagó otra persona entra el mes siguiente, en 1 pago o en cuotas", () => {
    expect(mesDeImpacto("2026-10-28", { tipo: "otra_persona" })).toBe("2026-11");
    expect(mesDeImpacto("2026-12-16", { tipo: "otra_persona" })).toBe("2027-01");
  });
});
