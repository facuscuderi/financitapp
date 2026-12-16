import { describe, expect, it } from "vitest";
import {
  CUOTAS_VALIDAS,
  cuotaDelMes,
  cuotasRestantes,
  etiquetaCuota,
  planDeCuotas,
  saldoPendiente,
} from "./cuotas";
import { mesPrimeraCuota } from "./impacto";
import { money, sum, toDecimalString } from "./money";

const s = toDecimalString;

describe("cuotas", () => {
  it("solo 2, 3, 6, 9, 12, 18 o 24", () => {
    expect(CUOTAS_VALIDAS).toEqual([2, 3, 6, 9, 12, 18, 24]);
    for (const n of [1, 4, 5, 10, 36, 0, -3, 2.5]) {
      expect(() =>
        planDeCuotas({ total: money(1000, "ARS"), cantidad: n, primera: "2026-12" }),
      ).toThrow(RangeError);
    }
    expect(() => planDeCuotas({ total: money(0, "ARS"), cantidad: 3, primera: "2026-12" })).toThrow(
      RangeError,
    );
  });

  it("la compra aparece en el mes de su primera cuota como 1/N, nunca 0/N", () => {
    // Vuelo a Bariloche: Visa el 3/10, cierra el 24 → primera cuota en noviembre
    const primera = mesPrimeraCuota("2026-10-03", { tipo: "credito", cierre: 24 });
    const plan = planDeCuotas({ total: money(710400, "ARS"), cantidad: 6, primera });
    expect(cuotaDelMes(plan, "2026-10")).toBeNull();
    const nov = cuotaDelMes(plan, "2026-11");
    expect(nov && etiquetaCuota(nov)).toBe("1/6");
    const dic = cuotaDelMes(plan, "2026-12");
    expect(dic && etiquetaCuota(dic)).toBe("2/6");
    expect(dic && s(dic.monto)).toBe("118400.00");
    expect(plan.ultima).toBe("2027-04");
    expect(cuotaDelMes(plan, "2027-04")?.numero).toBe(6);
    expect(cuotaDelMes(plan, "2027-05")).toBeNull();
  });

  it("las cuotas suman exacto el total; los centavos que sobran van primero", () => {
    const plan = planDeCuotas({
      total: money("662570.01", "ARS"),
      cantidad: 9,
      primera: "2026-10",
    });
    expect(
      s(
        sum(
          plan.cuotas.map((c) => c.monto),
          "ARS",
        ),
      ),
    ).toBe("662570.01");
    expect(plan.cuotas.map((c) => s(c.monto)).slice(0, 2)).toEqual(["73618.89", "73618.89"]);
    expect(s(plan.cuotas[8]?.monto ?? plan.total)).toBe("73618.89");

    const regalo = planDeCuotas({ total: money(100000, "ARS"), cantidad: 3, primera: "2026-11" });
    expect(regalo.cuotas.map((c) => s(c.monto))).toEqual(["33333.34", "33333.33", "33333.33"]);
  });

  it("cuenta lo que falta", () => {
    const plan = planDeCuotas({ total: money(1755000, "ARS"), cantidad: 12, primera: "2026-09" });
    expect(cuotasRestantes(plan, "2026-08")).toBe(12);
    expect(cuotasRestantes(plan, "2026-12")).toBe(8);
    expect(s(saldoPendiente(plan, "2026-12"))).toBe("1170000.00");
    expect(cuotasRestantes(plan, "2027-08")).toBe(0);
    expect(s(saldoPendiente(plan, "2027-08"))).toBe("0.00");
    expect(s(saldoPendiente(plan, "2026-01"))).toBe("1755000.00");
  });

  it("un plan de 24 cruza dos años", () => {
    const plan = planDeCuotas({ total: money(240000, "ARS"), cantidad: 24, primera: "2026-12" });
    expect(plan.ultima).toBe("2028-11");
    expect(cuotaDelMes(plan, "2028-11")?.numero).toBe(24);
  });
});
