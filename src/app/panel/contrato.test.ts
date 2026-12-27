import { describe, expect, it } from "vitest";
import type { Cambio } from "../../data";
import { toDecimalString } from "../../domain";
import { type Contrato, contratoDelMes, contratosEn } from "../fijos";
import {
  avisoDeContrato,
  type BaseContrato,
  calcularContrato,
  cambiosDeContrato,
  type FormContrato,
  formContratoDe,
  leerDuracion,
  mesesParaEmpezar,
} from "./contrato";
import type { Fijo, FijoMonto } from "./formulario";

const T = "2026-01-01T00:00:00Z";
const AHORA = new Date("2026-12-14T15:00:00Z");
const alquiler = {
  id: "alq",
  meses: null,
  canal: null,
  suma_pagos: false,
  tipo: "gasto",
  descripcion: "Alquiler",
  grupo: "alquiler_expensas",
  moneda: "ARS",
  dia_pago: 1,
  medio_id: null,
  pagado_por: null,
  reparto: "mio",
  reparto_con: [],
  desde: "2024-09",
  hasta: null,
  orden: 0,
  origen: "manual",
  origen_ref: null,
  created_at: T,
} as Fijo;
const monto = (mes: string, m: string, solo = false): FijoMonto => ({
  id: `${mes}-${solo}`,
  fijo_id: "alq",
  mes,
  monto: m,
  solo_ese_mes: solo,
  created_at: T,
});
const contrato = (desde: string, extra: Partial<Contrato> = {}): Contrato => ({
  id: desde,
  fijo_id: "alq",
  desde,
  meses: 24,
  ajuste_cada: 6,
  indice: "IPC",
  created_at: T,
  ...extra,
});
const vigente = contrato("2025-09");
const montos = [monto("2025-09", "600000"), monto("2026-09", "720000")];

const armar = (
  base: BaseContrato,
  form: Partial<FormContrato> = {},
  extra: { contratos?: Contrato[]; montos?: FijoMonto[]; fijo?: Fijo } = {},
) => {
  const f = { ...formContratoDe(base), ...form };
  const ms = extra.montos ?? montos;
  const x = calcularContrato(f, base, {
    contratos: extra.contratos ?? [vigente],
    fijos: [extra.fijo ?? alquiler],
    montos: ms,
    mesHoy: "2026-12",
  });
  const queda = x.resumen.map((l) => [
    l.label,
    typeof l.value === "string" ? l.value : toDecimalString(l.value) + (l.extra ?? ""),
  ]);
  return { f, x, queda, cambios: cambiosDeContrato(f, x, base, ms, AHORA) };
};
const corto = (cs: Cambio[]) =>
  cs.map((c) => [c.tipo, c.tabla, c.tipo === "editar" ? c.despues : c.fila]);
const editar = { modo: "editar", contrato: vigente } as const;
const renovar = { modo: "renovar", contrato: vigente } as const;
const nuevo = { modo: "nuevo", mes: "2026-12", fijo: "alq" } as const;

describe("panel del contrato", () => {
  it("cargar el primero: en qué mes va, cuándo vence y su primer ajuste", () => {
    const { x, queda, cambios } = armar(nuevo, {}, { contratos: [] });
    expect(x.errores).toEqual({});
    expect(queda).toEqual([
      ["En diciembre", "Mes 1 de 24"],
      ["Vence", "Noviembre 2028"],
      ["Primer ajuste", "Marzo 2027, después cada 3 meses"],
    ]);
    expect(cambios).toMatchObject([
      {
        tipo: "crear",
        tabla: "contratos",
        fila: { fijo_id: "alq", desde: "2026-12", meses: 24, ajuste_cada: 3, indice: "IPC" },
      },
    ]);
  });

  it("editar: cambia solo el contrato, y sin ajuste el índice queda guardado", () => {
    expect(armar(editar).queda).toEqual([
      ["En diciembre", "Mes 16 de 24"],
      ["Vence", "Agosto 2027"],
      ["Próximo ajuste", "Marzo 2027, el único que queda"],
    ]);
    const { queda, cambios } = armar(editar, { dura: "36", cada: null });
    expect(queda.at(-1)).toEqual(["Ajustes", "No ajusta"]);
    expect(corto(cambios)).toEqual([
      ["editar", "contratos", { ...vigente, meses: 36, ajuste_cada: null }],
    ]);
  });

  it("la duración es un entero de 1 a 120, y mientras falta no se guarda nada", () => {
    expect(["24", " 1 ", "120", "0", "121", "", "2,5", "x"].map(leerDuracion)).toEqual([
      24,
      1,
      120,
      null,
      null,
      null,
      null,
      null,
    ]);
    const { x, queda, cambios } = armar(editar, { dura: "" });
    expect(x.errores.dura).toBe("Entre 1 y 120 meses");
    expect(queda).toEqual([["Vence", "Falta cuánto dura"]]);
    expect(cambios).toEqual([]);
  });

  it("renovar cuando termina: arranca al mes siguiente, con el alquiler nuevo desde ahí", () => {
    const { x, f, queda, cambios } = armar(renovar, { monto: 900000 });
    expect(x.corta).toBeNull();
    expect(queda).toEqual([
      ["Vence", "Agosto 2029"],
      ["Primer ajuste", "Marzo 2028, después cada 6 meses"],
      ["Alquiler desde septiembre", "-900000.00 por mes"],
    ]);
    expect(cambios).toMatchObject([
      { tipo: "crear", tabla: "contratos", fila: { desde: "2027-09", meses: 24 } },
      {
        tipo: "crear",
        tabla: "fijo_montos",
        fila: { mes: "2027-09", monto: "900000.00", solo_ese_mes: false },
      },
    ]);
    expect(avisoDeContrato(f, x, renovar)).toBe("Renovaste el contrato hasta agosto 2029");
  });

  it("renovar sin monto deja el de siempre y no toca los montos", () => {
    const { queda, cambios } = armar(renovar);
    expect(queda.at(-1)).toEqual(["Alquiler desde septiembre", "-720000.00, como hasta ahora"]);
    expect(cambios.map((c) => c.tabla)).toEqual(["contratos"]);
    // poner el mismo monto tampoco los toca
    expect(armar(renovar, { monto: 720000 }).cambios.map((c) => c.tabla)).toEqual(["contratos"]);
  });

  it("renovar antes de tiempo corta el que está en curso y pisa el aumento que venía", () => {
    const { x, queda, cambios } = armar(
      renovar,
      { desde: "2026-12", monto: 950000 },
      { montos: [...montos, monto("2026-12", "500000", true), monto("2027-03", "800000")] },
    );
    expect(x.errores).toEqual({});
    expect(queda.slice(-3)).toEqual([
      ["Alquiler desde diciembre", "-950000.00 por mes"],
      ["Lo de marzo", "-800000.00, ya no corre"],
      ["El actual", "Termina en noviembre 2026, 9 meses antes"],
    ]);
    expect(corto(cambios)).toMatchObject([
      ["editar", "contratos", { id: "2025-09", meses: 15 }],
      ["crear", "contratos", { desde: "2026-12" }],
      ["borrar", "fijo_montos", { id: "2026-12-true" }],
      ["crear", "fijo_montos", { mes: "2026-12", monto: "950000.00" }],
      ["borrar", "fijo_montos", { id: "2027-03-false" }],
    ]);
  });

  it("renovar uno que venció: si arrancó en un mes que ya pasó, el alquiler no se toca", () => {
    const vencido = contrato("2024-09");
    const base = { modo: "renovar", contrato: vencido } as const;
    const pasado = armar(base, { monto: 900000 }, { contratos: [vencido] });
    expect(pasado.f.desde).toBe("2026-09");
    expect(pasado.x.conMonto).toBe(false);
    expect(pasado.cambios.map((c) => c.tabla)).toEqual(["contratos"]);
    expect(armar(base, { desde: "2026-12" }, { contratos: [vencido] }).x.conMonto).toBe(true);
  });

  it("dos contratos no se pisan", () => {
    const contratos = [vigente, contrato("2027-09")];
    expect(armar(editar, { dura: "30" }, { contratos }).x.errores.dura).toBe(
      "El otro empieza en septiembre 2027",
    );
    const segundo = { modo: "editar", contrato: contratos[1] as Contrato } as const;
    expect(armar(segundo, { desde: "2027-08" }, { contratos }).x.errores.desde).toBe(
      "El otro termina en agosto 2027",
    );
    // el de otro fijo no molesta
    const deOtro = contrato("2027-01", { id: "otro", fijo_id: "cochera" });
    expect(armar(editar, {}, { contratos: [vigente, deOtro] }).x.errores).toEqual({});
  });

  it("con el alquiler a medias se carga el total y «Así queda» dice tu parte", () => {
    const fijo = { ...alquiler, reparto: "mitad", reparto_con: ["agos"] } as Fijo;
    const { x, queda } = armar(renovar, { monto: 900000 }, { fijo });
    expect(x.compartido).toBe(true);
    expect(queda.at(-1)).toEqual(["Tu parte desde septiembre", "-450000.00 por mes"]);
  });

  it("los meses para elegir incluyen siempre el elegido", () => {
    const ms = mesesParaEmpezar(renovar, "2027-09", "2026-12");
    expect([ms[0], ms.at(-1)]).toEqual(["2025-10", "2028-09"]);
    expect(mesesParaEmpezar(nuevo, "2020-01", "2026-12")[0]).toBe("2020-01");
  });
});

describe("qué contratos hay alrededor de un mes", () => {
  const segundo = contrato("2027-09");
  const en = (mes: string, contratos = [vigente, segundo], fijo = alquiler) => {
    const { rige, previo, sigue } = contratosEn(contratos, [fijo], montos, mes);
    return [rige?.id, previo?.id, sigue?.id];
  };

  it("el que rige, el que ya terminó y el que viene", () => {
    expect(en("2026-12")).toEqual(["2025-09", undefined, "2027-09"]);
    expect(en("2027-09")).toEqual(["2027-09", "2025-09", undefined]);
    expect(en("2029-09")).toEqual([undefined, "2027-09", undefined]);
    expect(en("2026-12", [])).toEqual([undefined, undefined, undefined]);
  });

  it("si dos se pisaran, manda el que arrancó último", () => {
    const pisado = contrato("2026-10");
    expect(en("2026-12", [vigente, pisado])[0]).toBe("2026-10");
    expect(
      contratoDelMes([vigente, pisado], [alquiler], montos, "2026-12", "ARS")?.contrato.id,
    ).toBe("2026-10");
  });

  it("los de un alquiler que ya terminó no cuentan", () => {
    const mudado = { ...alquiler, hasta: "2026-10" } as Fijo;
    expect(en("2026-12", [vigente], mudado)).toEqual([undefined, undefined, undefined]);
  });
});
