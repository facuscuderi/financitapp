import { describe, expect, it } from "vitest";
import { type Money, toDecimalString } from "../domain";
import { comprometido, filaDePlan, planesDesde } from "./cuotas";
import { cuandoEntra, resumenDeCuota } from "./panel/cuota";
import { type Catalogo, calcular, type Form, type Plan } from "./panel/formulario";

const T = "2026-01-01T00:00:00Z";
const texto = (m: Money) => toDecimalString(m);
const cat = {
  personas: [{ id: "agos", nombre: "Agos", boton_rapido: true, daily_suma_a_cuenta: false }],
  medios: [
    { id: "visa", nombre: "Visa Galicia", tipo: "credito", dia_cierre: 24, borrado_at: null },
    {
      id: "mp",
      nombre: "Mastercard Mercado Pago",
      tipo: "credito",
      dia_cierre: 12,
      dia_vencimiento: 18,
      borrado_at: null,
    },
  ],
  cierres: [],
} as unknown as Catalogo;
const plan = (
  id: string,
  total: string,
  cantidad: number,
  primer_mes: string,
  extra: Partial<Plan> = {},
): Plan => ({
  id,
  descripcion: id,
  fecha_compra: "2026-10-01",
  total,
  moneda: "ARS",
  cantidad,
  primer_mes,
  medio_id: "visa",
  pagado_por: null,
  reparto: "mio",
  reparto_con: [],
  origen: "manual",
  origen_ref: null,
  nota: null,
  canal: null,
  created_at: T,
  ...extra,
});

const aire = plan("Aire", "1200000", 12, "2026-09");
const vuelo = plan("Vuelo", "600000", 6, "2026-11", { reparto: "mitad", reparto_con: ["agos"] });
const heladera = plan("Heladera", "300000", 3, "2027-02");
const vieja = plan("Vieja", "90000", 3, "2026-01");

describe("cuotas vistas desde un mes", () => {
  it("la cuota del mes, tu parte, lo que falta y las de más adelante", () => {
    const filas = planesDesde([aire, vuelo, heladera, vieja], "2026-12", "ARS", cat);
    expect(filas.map((r) => [r.desc, r.pre, texto(r.parte), texto(r.falta)])).toEqual([
      ["Aire", "4/12", "-100000.00", "-800000.00"],
      ["Vuelo", "2/6", "-50000.00", "-200000.00"],
      ["Heladera", "", "0.00", "-300000.00"],
    ]);
    expect(filaDePlan(aire, "2026-12", cat)).toMatchObject({
      primera: "sep 2026",
      ultima: "ago 2027",
      compra: "1 oct",
      cuotas: "Sep 2026 a ago 2027",
    });
    // de la planilla: el 1 del mes es inventado, va solo el mes
    expect(filaDePlan({ ...aire, origen: "sheet" }, "2026-12", cat).compra).toBe("Oct");
    expect(
      filaDePlan({ ...aire, origen: "sheet", fecha_compra: "2026-10-03" }, "2026-12", cat).compra,
    ).toBe("3 oct");
  });

  it("lo comprometido baja cuando terminan y sube cuando entra una que ya compraste", () => {
    const filas = planesDesde([aire, vuelo, heladera], "2026-12", "ARS", cat);
    expect(comprometido(filas, "2026-12", 5, "ARS").map(texto)).toEqual([
      "150000.00",
      "150000.00",
      "250000.00",
      "250000.00",
      "250000.00",
    ]);
  });
});

describe("panel de cuotas", () => {
  const form: Form = {
    tipo: "gasto",
    monto: 1296000,
    nombre: "Lavarropas",
    fecha: new Date(2026, 11, 14),
    medio: "visa",
    quien: "vos",
    frec: "cuotas",
    cuotas: 6,
    rep: "mitad",
    con: ["agos"],
    conModo: false,
    nota: "",
  };

  const pasos = (x: { pasos: { label: string; value: string }[] }) =>
    x.pasos.map((p) => `${p.label}: ${p.value}`);

  it("así queda: tu parte, la última cuota y las del mes con esta", () => {
    const c = calcular(form, cat, "ARS");
    const otros = planesDesde([aire], "2026-12", "ARS", cat);
    const r = resumenDeCuota(c, "2026-12", otros);
    const de = (label: string) => r.find((l) => l.label === label)?.value;
    expect(texto(de("Tu parte") as Money)).toBe("-108000.00");
    expect(texto(de("Tu parte en total") as Money)).toBe("-648000.00");
    expect(de("Primera cuota")).toBeUndefined();
    expect(de("Última cuota")).toBe("Junio 2027");
    expect(texto(de("Cuotas de enero, con esta") as Money)).toBe("-208000.00");
    expect(texto(de("Agos te debe por mes") as Money)).toBe("108000.00");
  });

  it("cuándo entra: la compra, el cierre de la tarjeta y la primera cuota", () => {
    const c = calcular(form, cat, "ARS");
    const x = cuandoEntra(c, "2026-12-14", cat, false);
    // la Visa cierra el 24, pero el 24/12 no abren los bancos; sin día de vencimiento, va al mes siguiente
    expect(pasos(x)).toEqual(["Compraste: Lun 14/12", "Cierra: Mié 23/12", "Primera cuota: Enero"]);
    expect(x.pasos.at(-1)?.fin).toBe(true);
    expect(x.nota).toBe("El 24/12 no abren los bancos: cierra el miércoles 23/12.");
    const despues = calcular({ ...form, fecha: new Date(2026, 11, 26) }, cat, "ARS");
    expect(cuandoEntra(despues, "2026-12-26", cat, false)).toEqual({
      pasos: expect.arrayContaining([
        { label: "Cierra", value: "Vie 22/1" },
        { label: "Primera cuota", value: "Febrero", fin: true },
      ]),
      nota: "El 24/1 es domingo: cierra el viernes 22/1.",
    });
  });

  it("con Mercado Pago vence el mismo mes: la primera cuota es ese mes", () => {
    const c = calcular({ ...form, fecha: new Date(2026, 11, 10), medio: "mp" }, cat, "ARS");
    const x = cuandoEntra(c, "2026-12-10", cat, false);
    expect(pasos(x)).toEqual([
      "Compraste: Jue 10/12",
      "Cierra: Vie 11/12",
      "Vence: Vie 18/12",
      "Primera cuota: Diciembre",
    ]);
    expect(x.nota).toBe("El 12/12 es sábado: cierra el viernes 11/12.");
    // con las fechas del resumen no hay nada que explicar
    const conBanco = {
      ...cat,
      cierres: [
        {
          medio_id: "mp",
          mes: "2026-12",
          cierre: "2026-12-11",
          vencimiento: "2026-12-18",
          created_at: T,
        },
      ],
    } as Catalogo;
    expect(cuandoEntra(c, "2026-12-10", conBanco, false).nota).toBeNull();
  });

  it("lo que pagó otra persona y lo que vino de la planilla", () => {
    const deAgos = calcular({ ...form, quien: "agos", rep: "mitad" }, cat, "ARS");
    expect(cuandoEntra(deAgos, "2026-12-14", cat, false)).toEqual({
      pasos: [
        { label: "Compró Agos", value: "Lun 14/12" },
        { label: "Primera cuota", value: "Enero", fin: true },
      ],
      nota: "Lo pagó Agos con su tarjeta: entra el mes siguiente.",
    });
    const hoja = calcular({ ...form, fecha: new Date(2026, 9, 1) }, cat, "ARS", { mes: "2026-11" });
    expect(cuandoEntra(hoja, "2026-10-01", cat, true)).toEqual({
      pasos: [
        { label: "Compraste", value: "Octubre" },
        { label: "Primera cuota", value: "Noviembre", fin: true },
      ],
      nota: "Vino de la planilla con el mes de compra. Poné el día y se calcula con el cierre de la Visa Galicia.",
    });
  });
});
