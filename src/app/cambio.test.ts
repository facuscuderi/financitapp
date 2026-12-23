import { describe, expect, it } from "vitest";
import { money, toDecimalString } from "../domain";
import { cambioDe, conOriginal, diaDelPago, enVista } from "./cambio";
import type { Catalogo, Medio } from "./panel/formulario";

const medio = (id: string, tipo: string, extra: Partial<Medio> = {}) =>
  ({
    id,
    nombre: id,
    tipo,
    banco: null,
    dia_cierre: null,
    cierre_ultimo: null,
    dia_vencimiento: null,
    borrado_at: null,
    ...extra,
  }) as unknown as Medio;

const cat: Catalogo = {
  personas: [],
  medios: [
    // cierra el último jueves y vence el 10
    medio("visa", "credito", { dia_cierre: 28, cierre_ultimo: 4, dia_vencimiento: 10 }),
    // cierra el 12 y vence el 18 del mismo mes
    medio("mp", "credito", { dia_cierre: 12, dia_vencimiento: 18 }),
    medio("saldo", "debito"),
  ],
  cierres: [],
};
const con = (medio_id: string | null, pagado_por: string | null = null) => ({
  medio_id,
  pagado_por,
});
const cambio = cambioDe({
  mep: [
    { fecha: "2026-12-01", tasa: "1600" },
    { fecha: "2027-01-11", tasa: "1800" },
  ],
  tarjeta: [{ fecha: "2026-12-21", tasa: "2140" }],
  hoy: "2026-12-22",
  tarjetaHoy: "2151.50",
});
const ver = (...a: Parameters<typeof enVista>) => {
  const m = enVista(...a);
  return m && `${m.currency} ${toDecimalString(m)}`;
};

describe("el día en que se paga", () => {
  it("con crédito, el vencimiento del resumen de ese mes; sin crédito, la fecha", () => {
    // el 10/1/2027 es domingo: vence el lunes 11
    expect(diaDelPago(con("visa"), "2027-01", "2026-12-22", cat)).toBe("2027-01-11");
    expect(diaDelPago(con("mp"), "2027-01", "2026-12-22", cat)).toBe("2027-01-18");
    expect(diaDelPago(con("saldo"), "2026-12", "2026-12-22", cat)).toBe("2026-12-22");
    expect(diaDelPago(con(null, "agos"), "2026-12", "2026-12-22", cat)).toBe("2026-12-22");
  });
});

describe("ver en la otra moneda", () => {
  const usd = money("11.17", "USD");

  it("un gasto en dólares con la tarjeta va al dólar tarjeta; lo que falta pagar, al último", () => {
    expect(ver(usd, "ARS", con("visa"), "2027-01", "2026-12-22", cat, cambio)).toBe("ARS 24032.26");
  });

  it("cuando llega el vencimiento queda el dólar de ese día", () => {
    const despues = cambioDe({
      mep: [],
      tarjeta: [
        { fecha: "2027-01-11", tasa: "2200" },
        { fecha: "2027-01-12", tasa: "2500" },
      ],
      hoy: "2027-02-01",
      tarjetaHoy: "3000",
    });
    expect(ver(usd, "ARS", con("visa"), "2027-01", "2026-12-22", cat, despues)).toBe(
      "ARS 24574.00",
    );
  });

  it("sin tarjeta va al MEP del día", () => {
    expect(ver(usd, "ARS", con("saldo"), "2026-12", "2026-12-22", cat, cambio)).toBe(
      "ARS 17872.00",
    );
  });

  it("de pesos a dólares, siempre al MEP del día en que se paga", () => {
    const ars = money("18000", "ARS");
    expect(ver(ars, "USD", con("visa"), "2027-01", "2026-12-22", cat, cambio)).toBe("USD 10.00");
  });

  it("lo que ya está en la moneda de la vista no cambia, y sin dólar no se inventa", () => {
    expect(ver(usd, "USD", con("visa"), "2027-01", "2026-12-22", cat, null)).toBe("USD 11.17");
    expect(ver(usd, "ARS", con("visa"), "2027-01", "2026-12-22", cat, null)).toBeNull();
    expect(ver(usd, "ARS", con("saldo"), "2020-01", "2020-01-10", cat, cambio)).toBeNull();
  });
});

describe("cuánto era", () => {
  const mio = { reparto: "mio", reparto_con: [], pagado_por: null };
  it("lo que está en dólares lo dice en la vista en pesos, con tu parte", () => {
    const usd = money("11.17", "USD");
    expect(conOriginal("Visa Santander", mio, usd, "ARS")).toBe("Visa Santander, US$\u00a011,17");
    expect(
      conOriginal(
        "Visa",
        { ...mio, reparto: "mitad", reparto_con: ["agos"] },
        money("10", "USD"),
        "ARS",
      ),
    ).toBe("Visa, US$\u00a05,00");
    expect(conOriginal("Visa Santander", mio, usd, "USD")).toBe("Visa Santander");
    expect(conOriginal("Visa", mio, money("10", "ARS"), "ARS")).toBe("Visa");
  });
});
