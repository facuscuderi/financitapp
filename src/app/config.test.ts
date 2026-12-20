import { describe, expect, it } from "vitest";
import type { Fila } from "../data";
import { cierreDeOpcion, claseDe, resumenesDe, textoDeCierre, tipoDe } from "./config";

const visa = { id: "visa", dia_cierre: 24, dia_vencimiento: 4 };
const cierre = (mes: string, c: string, v: string | null): Fila<"cierres_de_tarjeta"> => ({
  medio_id: "visa",
  mes,
  cierre: c,
  vencimiento: v,
  created_at: "2026-12-01T00:00:00Z",
});

describe("tipos de medio", () => {
  it("agrupa los seis tipos en las tres opciones del panel", () => {
    expect(["debito", "saldo", "efectivo"].map(claseDe)).toEqual(["daily", "daily", "daily"]);
    expect(["transferencia", "debito_automatico"].map(claseDe)).toEqual(["otro", "otro"]);
    expect(claseDe("credito")).toBe("credito");
  });

  it("conserva el tipo si no cambia de opción y elige uno razonable si cambia", () => {
    expect(tipoDe("daily", "", "efectivo")).toBe("efectivo");
    expect(tipoDe("otro", "Santander", "debito_automatico")).toBe("debito_automatico");
    expect(tipoDe("daily", "Galicia")).toBe("debito");
    expect(tipoDe("daily", " ")).toBe("saldo");
    expect(tipoDe("otro", "", "debito")).toBe("transferencia");
    expect(tipoDe("credito", "", "debito")).toBe("credito");
  });
});

describe("resumenesDe", () => {
  it("arranca por el resumen abierto y estima con los días de la tarjeta", () => {
    const r = resumenesDe(visa, [], "2026-12-14");
    expect(r).toHaveLength(5);
    // el 24/12 no abren los bancos: cierra el 23
    expect(r[0]).toMatchObject({
      mes: "2026-12",
      desde: "2026-11-25",
      cierre: "2026-12-23",
      vence: "2027-01-04",
      gasto: "2027-01",
      delBanco: false,
    });
    expect(r[4]?.mes).toBe("2027-04");
  });

  it("el día del cierre el resumen sigue abierto; al otro día pasa al siguiente", () => {
    expect(resumenesDe(visa, [], "2026-12-23")[0]?.mes).toBe("2026-12");
    expect(resumenesDe(visa, [], "2026-12-24")[0]?.mes).toBe("2027-01");
  });

  it("las fechas del banco pisan a las estimadas, también el inicio del siguiente", () => {
    const r = resumenesDe(visa, [cierre("2026-12", "2026-12-22", "2027-01-05")], "2026-12-14");
    expect(r[0]).toMatchObject({ cierre: "2026-12-22", vence: "2027-01-05", delBanco: true });
    // el 24/1 es domingo: cierra el viernes 22
    expect(r[1]).toMatchObject({ desde: "2026-12-23", cierre: "2027-01-22", delBanco: false });
  });

  it("vence el mismo mes cuando el día de vencimiento es posterior al cierre", () => {
    const r = resumenesDe({ id: "x", dia_cierre: 3, dia_vencimiento: 17 }, [], "2026-12-01");
    expect(r[0]).toMatchObject({ cierre: "2026-12-03", vence: "2026-12-17" });
    // un vencimiento en domingo pasa al lunes
    const d = resumenesDe({ id: "x", dia_cierre: 3, dia_vencimiento: 20 }, [], "2026-12-01");
    expect(d[0]?.vence).toBe("2026-12-21");
  });

  it("sin día de cierre no hay resúmenes, y sin vencimiento queda vacío", () => {
    expect(
      resumenesDe({ id: "x", dia_cierre: null, dia_vencimiento: null }, [], "2026-12-01"),
    ).toEqual([]);
    expect(
      resumenesDe({ id: "x", dia_cierre: 10, dia_vencimiento: null }, [], "2026-12-01")[0]?.vence,
    ).toBeNull();
  });
});

describe("tarjetas que cierran el último jueves", () => {
  const santander = { id: "visa", dia_cierre: 28, cierre_ultimo: 4, dia_vencimiento: 8 };

  it("cada resumen cierra el último jueves de su mes", () => {
    const [dic, ene] = resumenesDe(santander, [], "2026-12-20", 2);
    // el 31/12 no abren los bancos: cierra el 30, como el resumen real de la Visa
    expect(dic).toMatchObject({ desde: "2026-11-27", cierre: "2026-12-30", vence: "2027-01-08" });
    // el 8 y el 9 de febrero son Carnaval: vence el miércoles 10
    expect(ene).toMatchObject({ desde: "2026-12-31", cierre: "2027-01-28", vence: "2027-02-10" });
  });

  it("la fecha del banco pisa la regla solo en ese mes", () => {
    const [dic, ene] = resumenesDe(
      santander,
      [cierre("2026-12", "2026-12-23", null)],
      "2026-12-20",
      2,
    );
    expect(dic).toMatchObject({ cierre: "2026-12-23", delBanco: true });
    expect(ene).toMatchObject({ desde: "2026-12-24", cierre: "2027-01-28", delBanco: false });
  });

  it("lo que cierra y vence en el mismo mes va al gasto de ese mes (Mercado Pago)", () => {
    const mp = { id: "mp", dia_cierre: 12, cierre_ultimo: null, dia_vencimiento: 18 };
    const [ene, feb] = resumenesDe(mp, [], "2026-12-20", 2);
    expect(ene).toMatchObject({ cierre: "2027-01-12", vence: "2027-01-18", gasto: "2027-01" });
    expect(feb).toMatchObject({ cierre: "2027-02-12", vence: "2027-02-18", gasto: "2027-02" });
  });

  it("se elige en el mismo select que el día, y se muestra así en la tabla", () => {
    expect(cierreDeOpcion("u4", 28)).toEqual({ dia_cierre: 28, cierre_ultimo: 4 });
    expect(cierreDeOpcion("u4", null)).toEqual({ dia_cierre: 28, cierre_ultimo: 4 });
    expect(cierreDeOpcion("24", 28)).toEqual({ dia_cierre: 24, cierre_ultimo: null });
    expect(textoDeCierre(santander)).toBe("Último jueves");
    expect(textoDeCierre({ dia_cierre: 24, cierre_ultimo: null })).toBe("Día 24");
  });
});
