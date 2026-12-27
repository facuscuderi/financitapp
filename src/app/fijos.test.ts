import { describe, expect, it } from "vitest";
import { montoDelFijo } from "../data";
import { type Money, money, toDecimalString } from "../domain";
import {
  type Contrato,
  contratoDelMes,
  fijosDelMes,
  mayorSalto,
  sueldoDelMes,
  ultimoAumento,
  yaSePago,
} from "./fijos";
import { borrarFijo, calcularFijo, cambiosDeFijo, formFijoDe } from "./panel/fijo";
import type { Catalogo, Fijo, FijoMonto } from "./panel/formulario";

const T = "2026-01-01T00:00:00Z";
const fijo = (id: string, extra: Partial<Fijo> = {}): Fijo => ({
  id,
  meses: null,
  canal: null,
  suma_pagos: false,
  tipo: "gasto",
  descripcion: id,
  grupo: "suscripciones",
  moneda: "ARS",
  dia_pago: 9,
  medio_id: "visa",
  pagado_por: null,
  reparto: "mio",
  reparto_con: [],
  desde: "2026-01",
  hasta: null,
  orden: 0,
  origen: "manual",
  origen_ref: null,
  created_at: T,
  ...extra,
});
const monto = (fijo_id: string, mes: string, m: string, solo = false): FijoMonto => ({
  id: `${fijo_id}-${mes}-${solo}`,
  fijo_id,
  mes,
  monto: m,
  solo_ese_mes: solo,
  created_at: T,
});
const cat: Catalogo = {
  personas: [
    {
      id: "agos",
      nombre: "Agos",
      boton_rapido: true,
      daily_suma_a_cuenta: false,
      orden: 0,
      borrado_at: null,
      created_at: T,
    } as unknown as Catalogo["personas"][number],
  ],
  medios: [
    {
      id: "visa",
      nombre: "Visa",
      tipo: "credito",
      banco: null,
      dia_cierre: 25,
      orden: 0,
      borrado_at: null,
      created_at: T,
    } as unknown as Catalogo["medios"][number],
  ],
  cierres: [],
};
const ars = (s: string) => money(s, "ARS");
const texto = (m: Money | undefined) => (m ? toDecimalString(m) : "");

const alquiler = fijo("Alquiler", { grupo: "alquiler_expensas", dia_pago: 1, medio_id: null });
const netflix = fijo("Netflix", { reparto: "mitad", reparto_con: ["agos"], dia_pago: 20 });
const sueldo = fijo("Sueldo", { tipo: "ingreso", grupo: null, dia_pago: 1 });
const montos = [
  monto("Alquiler", "2026-01", "560000"),
  monto("Alquiler", "2026-09", "720000"),
  monto("Netflix", "2026-01", "20000"),
  monto("Netflix", "2026-12", "26000", true),
  monto("Sueldo", "2026-01", "4000000"),
];
const fijos = [netflix, alquiler, sueldo];

describe("fijos del mes", () => {
  it("van por grupo, con tu parte, cuándo se pagan y el último aumento", () => {
    const filas = fijosDelMes(fijos, montos, "2026-12", "ARS", "2026-12-14");
    expect(filas.map((r) => [r.desc, texto(r.parte), r.estado, r.aumento])).toEqual([
      ["Alquiler", "-720000.00", "Pagado el 1", "Subió 29 % en septiembre"],
      ["Netflix", "-13000.00", "Vence el 20", "Solo en diciembre, un 30 % más"],
    ]);
    expect(texto(sueldoDelMes(fijos, montos, "2026-12", "ARS"))).toBe("4000000.00");
  });

  it("sin aumentos dice desde cuándo; uno nuevo, que es nuevo", () => {
    expect(ultimoAumento(netflix, montos, "2026-06")).toBe("Sin cambios desde enero");
    const nuevo = fijo("Gym", { desde: "2026-12" });
    expect(ultimoAumento(nuevo, [monto("Gym", "2026-12", "30000")], "2026-12")).toBe(
      "Nuevo, desde diciembre",
    );
  });

  it("ya se pagó: un mes pasado sí, uno que viene no, este según el día", () => {
    expect(yaSePago("2026-11", 30, "2026-12-14")).toBe(true);
    expect(yaSePago("2027-01", 1, "2026-12-14")).toBe(false);
    expect(yaSePago("2026-12", 14, "2026-12-14")).toBe(true);
    expect(yaSePago("2026-12", 15, "2026-12-14")).toBe(false);
  });

  it("el salto más grande del año es el aumento del alquiler", () => {
    const meses = Array.from({ length: 12 }, (_, i) => `2026-${String(i + 1).padStart(2, "0")}`);
    expect(mayorSalto(fijos, montos, meses, "ARS")).toEqual({ mes: "2026-09", fijo: "Alquiler" });
  });
});

describe("panel de fijos", () => {
  const base = { kind: "fijo" as const, fila: alquiler, mes: "2026-12", montos };
  const ctx = { otros: ars("-13000"), sueldo: ars("4000000") };

  it("un monto nuevo de acá en adelante pisa el aumento del mes o crea uno", () => {
    const f = { ...formFijoDe(base, cat, "2026-12-14"), monto: 800000 };
    const x = calcularFijo(f, base, cat, ctx);
    expect(x.cambio).toBe(true);
    expect(x.resumen.find((l) => l.label === "Antes")?.extra).toBe(", sube un 11 %");
    expect(x.resumen.at(-1)).toMatchObject({
      label: "Fijos de diciembre",
      extra: ", el 20 % del sueldo",
    });
    const cambios = cambiosDeFijo(f, x, base);
    expect(cambios.map((c) => [c.tabla, c.tipo])).toEqual([
      ["fijos", "editar"],
      ["fijo_montos", "crear"],
    ]);
    expect(cambios[1]).toMatchObject({
      fila: { mes: "2026-12", monto: "800000.00", solo_ese_mes: false },
    });
  });

  it("de acá en adelante también cambia los meses que vienen: un aumento ya cargado deja de correr", () => {
    // el saldo de la app: 270.000 desde octubre y 320.000 ya puestos para enero; en diciembre pasa a 300.000
    const app = fijo("App", { tipo: "ingreso", grupo: null, dia_pago: 1, desde: "2026-10" });
    const ms = [
      monto("App", "2026-10", "270000"),
      monto("App", "2027-01", "320000"),
      monto("App", "2027-03", "400000", true),
    ];
    const b = { kind: "fijo" as const, fila: app, mes: "2026-12", montos: ms };
    const f = { ...formFijoDe(b, cat, "2026-12-14"), monto: 300000 };
    const x = calcularFijo(f, b, cat, ctx);
    expect(x.resumen.find((l) => l.label === "Lo de enero")?.extra).toBe(", ya no corre");
    const cambios = cambiosDeFijo(f, x, b);
    expect(cambios.map((c) => [c.tabla, c.tipo])).toEqual([
      ["fijos", "editar"],
      ["fijo_montos", "crear"],
      ["fijo_montos", "borrar"],
    ]);
    expect(cambios[2]).toMatchObject({ fila: { mes: "2027-01" } });
    // los meses que ya pasaron no se tocan y el «solo ese mes» de marzo sigue
    const despues = [...ms.filter((m) => m.mes !== "2027-01"), monto("App", "2026-12", "300000")];
    const de = (mes: string) => texto(montoDelFijo(app, despues, mes) ?? undefined);
    expect([de("2026-11"), de("2027-01"), de("2027-03"), de("2027-06")]).toEqual([
      "270000.00",
      "300000.00",
      "400000.00",
      "300000.00",
    ]);
  });

  describe("sumar todos los pagos del mes", () => {
    const peaje = fijo("Peaje", { grupo: "clubes_servicios", suma_pagos: true });
    const ms = [monto("Peaje", "2026-12", "56291"), monto("Peaje", "2027-01", "27808.44")];
    const b = { kind: "fijo" as const, fila: peaje, mes: "2027-01", montos: ms };
    const labels = (f: ReturnType<typeof formFijoDe>, x: typeof b) =>
      calcularFijo(f, x, cat, ctx).resumen.map((l) => l.label);

    it("«Así queda» dice que suma, y con la tarjeta en qué mes", () => {
      const f = formFijoDe(b, cat, "2026-12-26");
      const { resumen } = calcularFijo(f, b, cat, ctx);
      expect(resumen[0]).toMatchObject({ label: "Tu gasto", extra: " en enero" });
      expect(resumen.find((l) => l.label === "Los pagos que llegan")?.value).toBe(
        "Se suman al monto del mes",
      );
      expect(labels(f, b)).toContain("Con la tarjeta");
      expect(labels({ ...f, suma: false }, b)).not.toContain("Los pagos que llegan");
    });

    it("se guarda, y se apaga si pasa a pagarlo otra persona", () => {
      const comun = { ...b, fila: { ...peaje, suma_pagos: false } };
      const guarda = (f: ReturnType<typeof formFijoDe>, x: typeof b) =>
        cambiosDeFijo(f, calcularFijo(f, x, cat, ctx), x)[0];
      expect(guarda({ ...formFijoDe(comun, cat, "2026-12-26"), suma: true }, comun)).toMatchObject({
        despues: { suma_pagos: true },
      });
      const f = formFijoDe(b, cat, "2026-12-26");
      expect(f.suma).toBe(true);
      expect(guarda({ ...f, quien: "agos" }, b)).toMatchObject({
        despues: { suma_pagos: false, pagado_por: "agos" },
      });
      expect(labels({ ...f, quien: "agos" }, b)).not.toContain("Los pagos que llegan");
    });

    it("no cuenta como aumento", () => {
      expect(ultimoAumento(peaje, ms, "2027-01")).toBe("Suma los pagos del mes");
      const sube = [monto("Peaje", "2026-12", "100"), monto("Peaje", "2027-01", "90000")];
      expect(mayorSalto([peaje], sube, ["2026-12", "2027-01"], "ARS")).toBeNull();
    });
  });

  it("solo este mes edita el «solo ese mes» que ya había", () => {
    const b = { kind: "fijo" as const, fila: netflix, mes: "2026-12", montos };
    const f = { ...formFijoDe(b, cat, "2026-12-14"), monto: 27000, rige: "mes" as const };
    const x = calcularFijo(f, b, cat, ctx);
    expect(x.resumen.find((l) => l.label === "Desde enero")?.extra).toBe(", como antes");
    const cambios = cambiosDeFijo(f, x, b);
    expect(cambios[1]).toMatchObject({ tabla: "fijo_montos", tipo: "editar" });
  });

  it("borrar: si ya se pagó, deja de sumar el mes que viene; si no, ya no suma este", () => {
    expect(borrarFijo(base, "2026-12-14").aviso).toBe("Borraste Alquiler: deja de sumar en enero");
    expect(borrarFijo(base, "2026-12-14").cambios[0]).toMatchObject({
      despues: { hasta: "2026-12" },
    });
    const b = { kind: "fijo" as const, fila: netflix, mes: "2026-12", montos };
    expect(borrarFijo(b, "2026-12-14").aviso).toBe("Borraste Netflix: ya no suma en diciembre");
    expect(borrarFijo(b, "2026-12-14").cambios[0]).toMatchObject({ despues: { hasta: "2026-11" } });
  });

  it("un fijo sin medio (de la planilla) no pide medio ni se lo inventa", () => {
    const sinMedio = fijo("Luz", { medio_id: null, grupo: "servicios_casa" });
    const b = {
      kind: "fijo" as const,
      fila: sinMedio,
      mes: "2026-12",
      montos: [monto("Luz", "2026-01", "70000")],
    };
    const f = formFijoDe(b, cat, "2026-12-14");
    expect(f.medio).toBeNull();
    const x = calcularFijo({ ...f, monto: 75000 }, b, cat, ctx);
    expect(x.errores.medio).toBeUndefined();
    expect(cambiosDeFijo({ ...f, monto: 75000 }, x, b)[0]).toMatchObject({
      despues: { medio_id: null },
    });
  });
});

describe("contrato del alquiler", () => {
  const alq = fijo("alq", { grupo: "alquiler_expensas", desde: "2024-09", medio_id: null });
  // lo que pasó: IPC cada 4 meses desde agosto 2024, y el contrato nuevo de agosto 2026 ajusta cada 3
  const montos = [
    monto("alq", "2024-09", "300000"),
    monto("alq", "2024-12", "340000"),
    monto("alq", "2025-04", "374400"),
    monto("alq", "2025-08", "409000"),
    monto("alq", "2025-12", "447000"),
    monto("alq", "2026-04", "503000"),
    monto("alq", "2026-09", "600000"),
    monto("alq", "2026-11", "634000"),
  ];
  const contrato = (desde: string, cada: number): Contrato => ({
    id: desde,
    fijo_id: "alq",
    desde,
    meses: 24,
    ajuste_cada: cada,
    indice: "IPC",
    created_at: T,
  });
  const contratos = [contrato("2024-08", 4), contrato("2026-08", 3)];

  it("en diciembre va por el mes 5 de 24, ajusta en febrero y estima con el ajuste de noviembre", () => {
    const c = contratoDelMes(contratos, [alq], montos, "2026-12", "ARS");
    expect(c).toMatchObject({ numero: 5, meses: 24, vence: "2028-07", proximo: "2027-02" });
    expect(texto(c?.alquiler)).toBe("-634000.00");
    // 600.000 → 634.000 es un 5,7 %: se redondea a 6
    expect(c?.estimado?.pct).toBe(6);
    expect(texto(c?.estimado?.alquiler)).toBe("-672040.00");
  });

  it("al arrancar el contrato nuevo estima con el último ajuste del anterior, llevado a 3 meses", () => {
    // abril 2026: 447.000 → 503.000 en 4 meses (12,5 %); en 3 meses da un 9 %
    const c = contratoDelMes(contratos, [alq], montos, "2026-09", "ARS");
    expect(c).toMatchObject({ numero: 2, proximo: "2026-11" });
    expect(c?.estimado?.pct).toBe(9);
  });

  it("el último mes no tiene próximo ajuste, y fuera de contrato no hay bloque", () => {
    expect(contratoDelMes(contratos, [alq], montos, "2028-07", "ARS")).toMatchObject({
      numero: 24,
      proximo: null,
      estimado: null,
    });
    expect(contratoDelMes(contratos, [alq], montos, "2028-08", "ARS")).toBeNull();
    expect(contratoDelMes(contratos, [alq], montos, "2026-12", "USD")).toBeNull();
  });
});

describe("fijos que caen solo algunos meses", () => {
  it("el SAC suma en julio y diciembre, con su último monto, y en los demás meses no", () => {
    const sac = fijo("sac", { tipo: "ingreso", grupo: null, desde: "2026-12", meses: [7, 12] });
    const montos = [monto("sac", "2026-12", "1630552")];
    const en = (mes: string) => sueldoDelMes([sac], montos, mes, "ARS");
    expect(texto(en("2026-12"))).toBe("1630552.00");
    expect(texto(en("2027-01"))).toBe("0.00");
    expect(texto(en("2027-06"))).toBe("0.00");
    expect(texto(en("2027-07"))).toBe("1630552.00");
  });
});

describe("panel de un ingreso fijo", () => {
  const sac = fijo("SAC", {
    tipo: "ingreso",
    grupo: null,
    dia_pago: 18,
    medio_id: null,
    meses: [7, 12],
  });
  const todos = [
    ...montos,
    monto("Sueldo", "2027-03", "4400000"),
    monto("SAC", "2026-01", "1500000"),
  ];
  const ctx = { otros: ars("0"), sueldo: ars("4000000") };

  it("de enero en adelante: suma en positivo, dice cuánto sube y pisa el aumento que venía", () => {
    const base = { kind: "fijo" as const, fila: sueldo, mes: "2027-01", montos: todos };
    const f = { ...formFijoDe(base, cat, "2026-12-20"), monto: 4200000 };
    const x = calcularFijo(f, base, cat, ctx);
    expect(x.errores).toEqual({});
    expect(texto(x.parte)).toBe("4200000.00");
    expect(
      x.resumen.map((l) => [
        l.label,
        typeof l.value === "string" ? l.value : texto(l.value),
        l.extra,
      ]),
    ).toEqual([
      ["Tu ingreso", "4200000.00", " por mes"],
      ["Antes", "4000000.00", ", sube un 5 %"],
      ["Lo de marzo", "4400000.00", ", ya no corre"],
      ["Se cobra", "Todos los meses, el 1", undefined],
    ]);
    const cambios = cambiosDeFijo(f, x, base);
    expect(cambios.map((c) => [c.tipo, c.tabla])).toEqual([
      ["editar", "fijos"],
      ["crear", "fijo_montos"],
      ["borrar", "fijo_montos"],
    ]);
    // medio, reparto y grupo de un ingreso quedan como estaban
    expect(cambios[0]).toMatchObject({
      despues: { medio_id: sueldo.medio_id, reparto: "mio", grupo: null },
    });
  });

  it("el SAC solo diciembre: el próximo es el de julio, y se cobra en julio y diciembre", () => {
    const base = { kind: "fijo" as const, fila: sac, mes: "2026-12", montos: todos };
    const f = { ...formFijoDe(base, cat, "2026-12-14"), monto: 1600000, rige: "mes" as const };
    const x = calcularFijo(f, base, cat, ctx);
    expect(x.resumen.map((l) => l.label)).toEqual(["Tu ingreso", "Desde julio", "Se cobra"]);
    expect(x.resumen.at(-1)?.value).toBe("En julio y diciembre, el 18");
    expect(x.resumen[0]?.extra).toBe(" en diciembre");
  });
});

describe("un fijo compartido y con MODO", () => {
  const ctx = { otros: ars("0"), sueldo: ars("0") };

  it("de «13.627 todo mío» a «27.254 a medias con quien paga»: mi parte no cambia ni figura como aumento", () => {
    const fila = fijo("Netflix", { pagado_por: "agos", medio_id: null, desde: "2026-12" });
    const base = {
      kind: "fijo" as const,
      fila,
      mes: "2026-12",
      montos: [monto("Netflix", "2026-12", "13627")],
    };
    const f = { ...formFijoDe(base, cat, "2026-12-22"), monto: 27254, rep: "mitad" as const };
    const x = calcularFijo(f, base, cat, ctx);
    expect(x.errores).toEqual({});
    expect(texto(x.parte)).toBe("-13627.00");
    expect(x.resumen.find((l) => l.label === "Antes")?.extra).toBe(", lo mismo que antes");
    expect(cambiosDeFijo(f, x, base)).toMatchObject([
      { tipo: "editar", despues: { pagado_por: "agos", reparto: "mitad", reparto_con: [] } },
      { tipo: "editar", despues: { monto: "27254.00" } },
    ]);
  });

  it("guarda el canal, y si paga otra persona lo saca", () => {
    const fila = fijo("Spotify", { medio_id: "visa", canal: "modo" });
    const base = {
      kind: "fijo" as const,
      fila,
      mes: "2026-12",
      montos: [monto("Spotify", "2026-01", "5000")],
    };
    const conVisa = {
      ...cat,
      medios: [
        {
          id: "visa",
          nombre: "Visa",
          tipo: "credito",
          borrado_at: null,
        } as unknown as Catalogo["medios"][number],
      ],
    };
    const f = formFijoDe(base, conVisa, "2026-12-22");
    expect(f.conModo).toBe(true);
    const guarda = (y: typeof f) => cambiosDeFijo(y, calcularFijo(y, base, conVisa, ctx), base)[0];
    expect(guarda(f)).toMatchObject({ despues: { canal: "modo", medio_id: "visa" } });
    expect(guarda({ ...f, conModo: false })).toMatchObject({ despues: { canal: null } });
    expect(guarda({ ...f, quien: "agos" })).toMatchObject({ despues: { canal: null } });
  });
});

describe("un ingreso sin día de cobro", () => {
  it("sigue sin día al cambiarle el monto", () => {
    const saldo = fijo("Saldo app", {
      tipo: "ingreso",
      grupo: null,
      dia_pago: null,
      medio_id: null,
    });
    const ms = [monto("Saldo app", "2026-10", "270000")];
    const base = { kind: "fijo" as const, fila: saldo, mes: "2027-01", montos: ms };
    const f = { ...formFijoDe(base, cat, "2026-12-20"), monto: 320000 };
    const x = calcularFijo(f, base, cat, { otros: ars("0"), sueldo: ars("0") });
    expect(x.resumen.at(-1)?.value).toBe("Todos los meses");
    expect(cambiosDeFijo(f, x, base)[0]).toMatchObject({ despues: { dia_pago: null } });
  });
});
