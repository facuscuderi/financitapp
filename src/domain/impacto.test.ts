import { describe, expect, it } from "vitest";
import { cuotaDelMes, planDeCuotas } from "./cuotas";
import {
  diaDeLaSemana,
  diaDelMes,
  fecha,
  mesDe,
  mesesEntre,
  sumarMeses,
  ultimoDiaDeSemana,
} from "./fechas";
import { esHabil, habilAntes, habilDespues } from "./feriados";
import {
  cierreDelMes,
  cierreQueToma,
  mesDeImpacto,
  type Tarjeta,
  vencimientoDelMes,
} from "./impacto";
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
    expect(mesDeImpacto("2026-11-01", VISA)).toBe("2026-12");
    expect(mesDeImpacto("2026-11-24", VISA)).toBe("2026-12");
    expect(mesDeImpacto("2026-11-25", VISA)).toBe("2027-01");
  });

  it("Master cierra el 22", () => {
    expect(mesDeImpacto("2026-10-22", MASTER)).toBe("2026-11");
    expect(mesDeImpacto("2026-10-23", MASTER)).toBe("2026-12");
  });

  it("un cierre que no existe en el mes cae el último día", () => {
    const t: Tarjeta = { tipo: "credito", cierre: 31 };
    expect(cierreDelMes(t, "2027-04")).toBe("2027-04-30");
    expect(mesDeImpacto("2027-04-30", t)).toBe("2027-05");
  });

  it("el calendario del banco pisa la regla por defecto", () => {
    const visa: Tarjeta = { ...VISA, cierres: { "2026-12": "2026-12-26" } };
    expect(cierreQueToma(visa, "2026-12-25")).toBe("2026-12-26");
    expect(mesDeImpacto("2026-12-25", visa)).toBe("2027-01");
    expect(mesDeImpacto("2026-12-27", visa)).toBe("2027-02");
    // enero no está en el calendario: vuelve al 24
    expect(mesDeImpacto("2027-01-25", visa)).toBe("2027-03");
  });

  it("Santander cierra el último jueves de cada mes y vence 10 días después", () => {
    const santander: Tarjeta = { tipo: "credito", cierre: 28, cierreUltimo: 4, venceA: 10 };
    expect(diaDeLaSemana("2026-12-31")).toBe(4);
    expect(cierreDelMes(santander, "2026-11")).toBe("2026-11-26");
    expect(cierreDelMes(santander, "2027-02")).toBe("2027-02-25");
    // el último jueves de diciembre es el 31, sin bancos: cierra el miércoles 30, como el resumen real
    expect(cierreDelMes(santander, "2026-12")).toBe("2026-12-30");
    // 10 días después es el sábado 9: vence el lunes 11
    expect(vencimientoDelMes(santander, "2026-12")).toBe("2027-01-11");
    // el vuelo del 1/11 entra en el resumen que cierra el 26/11 y vence en diciembre
    expect(mesDeImpacto("2026-11-01", santander)).toBe("2026-12");
    // una compra del 27/11, después del cierre, va al de diciembre: vence en enero
    expect(mesDeImpacto("2026-11-27", santander)).toBe("2027-01");
  });

  it("corregir un mes con el resumen pisa la regla solo en ese mes", () => {
    const santander: Tarjeta = {
      tipo: "credito",
      cierre: 28,
      cierreUltimo: 4,
      venceA: 10,
      cierres: { "2026-12": "2026-12-23" },
      vencimientos: { "2026-12": "2027-01-05" },
    };
    expect(cierreDelMes(santander, "2026-12")).toBe("2026-12-23");
    expect(vencimientoDelMes(santander, "2026-12")).toBe("2027-01-05");
    expect(mesDeImpacto("2026-12-24", santander)).toBe("2027-02");
    // enero sigue con la regla
    expect(cierreDelMes(santander, "2027-01")).toBe("2027-01-28");
    // el 7/2 es domingo y el 8 y el 9 son Carnaval: vence el miércoles 10
    expect(vencimientoDelMes(santander, "2027-01")).toBe("2027-02-10");
    // sin días al vencimiento no lo inventa
    expect(vencimientoDelMes(VISA, "2027-01")).toBeNull();
    expect(() => ultimoDiaDeSemana("2027-01", 7)).toThrow(RangeError);
  });

  it("un cierre estimado que cae sin bancos se adelanta al hábil anterior", () => {
    const santander: Tarjeta = { tipo: "credito", cierre: 28, cierreUltimo: 4 };
    // Jueves Santo 25/3/2027 y el 24 es feriado: cierra el martes 23
    expect(cierreDelMes(santander, "2027-03")).toBe("2027-03-23");
    expect(mesDeImpacto("2027-03-24", santander)).toBe("2027-05");
    // día fijo: el 24/12 no abren los bancos y el 22/11/2026 es domingo
    expect(cierreDelMes(VISA, "2026-12")).toBe("2026-12-23");
    expect(cierreDelMes(MASTER, "2026-11")).toBe("2026-11-20");
    // el resto del año, el día de la regla
    expect(cierreDelMes(santander, "2027-06")).toBe("2027-06-24");
    expect(esHabil("2027-06-21")).toBe(false);
    expect(habilDespues("2027-06-19")).toBe("2027-06-22");
    expect(habilAntes("2027-01-01")).toBe("2026-12-30");
  });

  it("suma en el mes en que vence: Mercado Pago cierra el 12 y vence el 18 del mismo mes", () => {
    const mp: Tarjeta = { tipo: "credito", cierre: 12, diaVence: 18 };
    // el 12/12 es sábado: el resumen de diciembre cierra el 11 y lo del 15 va al de enero, que vence el 18/1
    expect(mesDeImpacto("2026-12-15", mp)).toBe("2027-01");
    expect(mesDeImpacto("2027-01-12", mp)).toBe("2027-01");
    expect(mesDeImpacto("2027-01-13", mp)).toBe("2027-02");
    expect(vencimientoDelMes(mp, "2027-01")).toBe("2027-01-18");
    // la Visa vence el mes siguiente al cierre: da lo mismo que antes
    const santander: Tarjeta = { tipo: "credito", cierre: 28, cierreUltimo: 4, diaVence: 10 };
    expect(vencimientoDelMes(santander, "2026-12")).toBe("2027-01-11");
    expect(mesDeImpacto("2026-12-30", santander)).toBe("2027-01");
    expect(mesDeImpacto("2026-12-31", santander)).toBe("2027-02");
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
