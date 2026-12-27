import { describe, expect, it } from "vitest";
import { type Cuenta, money, toDecimalString } from "../domain";
import { cuentaAl, type DatosCompartidos, gastosCompartidosDe } from "./compartido";
import { miParteDe } from "./motor";
import type { Fila } from "./tablas";

const T = "2026-01-01T00:00:00Z";
const mov = (
  id: string,
  monto: string,
  extra: Partial<Fila<"movimientos">> = {},
): Fila<"movimientos"> => ({
  id,
  fecha: "2026-12-10",
  hora: "10:00:00",
  descripcion: id,
  tipo: "gasto",
  monto,
  moneda: "ARS",
  medio_id: null,
  pagado_por: null,
  reparto: "mio",
  reparto_con: [],
  solo_mio: null,
  es_daily: false,
  mes_impacto: "2026-12",
  estado: "confirmado",
  origen: "manual",
  origen_ref: null,
  nota: null,
  operacion_id: null,
  canal: null,
  created_at: T,
  ...extra,
});
const fijo = (id: string, extra: Partial<Fila<"fijos">> = {}): Fila<"fijos"> => ({
  id,
  tipo: "gasto",
  descripcion: id,
  grupo: "suscripciones",
  moneda: "ARS",
  dia_pago: 7,
  medio_id: null,
  pagado_por: null,
  reparto: "mio",
  reparto_con: [],
  desde: "2026-10",
  hasta: null,
  orden: 0,
  origen: "manual",
  origen_ref: null,
  meses: null,
  canal: null,
  suma_pagos: false,
  created_at: T,
  ...extra,
});
const monto = (fijo_id: string, mes: string, m: string): Fila<"fijo_montos"> => ({
  id: `${fijo_id}-${mes}`,
  fijo_id,
  mes,
  monto: m,
  solo_ese_mes: false,
  created_at: T,
});
const plan = (
  id: string,
  extra: Partial<Fila<"planes_de_cuotas">> = {},
): Fila<"planes_de_cuotas"> => ({
  id,
  descripcion: id,
  fecha_compra: "2026-11-02",
  total: "600000",
  moneda: "ARS",
  cantidad: 6,
  primer_mes: "2026-12",
  medio_id: null,
  pagado_por: null,
  reparto: "mitad",
  reparto_con: ["agos"],
  origen: "manual",
  origen_ref: null,
  nota: null,
  canal: null,
  created_at: T,
  ...extra,
});
const pago = (
  persona_id: string,
  sentido: "me_paso" | "le_pase",
  m: string,
  fecha: string,
): Fila<"pagos_entre_personas"> => ({
  id: `${persona_id}-${fecha}`,
  persona_id,
  sentido,
  monto: m,
  moneda: "ARS",
  fecha,
  medio_id: null,
  nota: null,
  origen: "manual",
  origen_ref: null,
  created_at: T,
});
const persona = (id: string, daily = true) => ({ id, daily_suma_a_cuenta: daily });
const s = (c: Cuenta) => toDecimalString(c.saldo);

// Netflix lo paga Agustina y se divide en 3 con Yami; sube en enero
const netflix = fijo("Netflix", {
  pagado_por: "agustina",
  reparto: "varios",
  reparto_con: ["yami"],
});
// el vuelo a Bariloche en 6 cuotas, mitad con Agos
const vuelo = plan("Vuelo");
const vacio: DatosCompartidos = { movimientos: [], fijos: [], montos: [], planes: [], pagos: [] };

describe("lo compartido, a futuro", () => {
  it("Netflix que paga Agustina suma cada mes que viene con el monto que rige, aunque suba", () => {
    const x = {
      ...vacio,
      fijos: [netflix],
      montos: [monto("Netflix", "2026-10", "24000"), monto("Netflix", "2027-01", "27000")],
    };
    const gastos = gastosCompartidosDe(x, "2027-02", "ARS");
    expect(gastos.map((g) => [g.mes, toDecimalString(g.total)])).toEqual([
      ["2026-10", "24000.00"],
      ["2026-11", "24000.00"],
      ["2026-12", "24000.00"],
      ["2027-01", "27000.00"],
      ["2027-02", "27000.00"],
    ]);
    // en diciembre le debés tres meses de 8.000; en febrero, dos más de 9.000
    expect(s(cuentaAl(persona("agustina"), x, "2026-12", "ARS"))).toBe("-24000.00");
    expect(s(cuentaAl(persona("agustina"), x, "2027-02", "ARS"))).toBe("-42000.00");
    // lo de Yami con Agustina no es tu cuenta
    expect(s(cuentaAl(persona("yami"), x, "2027-02", "ARS"))).toBe("0.00");
  });

  it("un fijo compartido que terminó deja de sumar en su último mes", () => {
    const x = {
      ...vacio,
      fijos: [{ ...netflix, hasta: "2026-11" }],
      montos: [monto("Netflix", "2026-10", "24000")],
    };
    expect(gastosCompartidosDe(x, "2027-06", "ARS").map((g) => g.mes)).toEqual([
      "2026-10",
      "2026-11",
    ]);
  });

  it("las cuotas con Agos: cada mes que viene te debe la mitad de esa cuota", () => {
    const x = { ...vacio, planes: [vuelo] };
    expect(s(cuentaAl(persona("agos", false), x, "2026-12", "ARS"))).toBe("50000.00");
    expect(s(cuentaAl(persona("agos", false), x, "2027-03", "ARS"))).toBe("200000.00");
    // después de la última cuota no suma más
    expect(s(cuentaAl(persona("agos", false), x, "2027-12", "ARS"))).toBe("300000.00");
  });

  it("se compensa sola: Agos te paga algo tuyo y baja lo que te debe, y un pago también", () => {
    const x: DatosCompartidos = {
      ...vacio,
      planes: [vuelo],
      // Agos pagó una cena que es toda tuya: se la debés entera
      movimientos: [mov("Cena", "30000", { pagado_por: "agos", mes_impacto: "2027-01" })],
      pagos: [pago("agos", "me_paso", "40000", "2027-02-05")],
    };
    const c = cuentaAl(persona("agos", false), x, "2027-02", "ARS");
    // 3 cuotas (diciembre a febrero) × 50.000 − la cena 30.000 − el pago 40.000
    expect(s(c)).toBe("80000.00");
    expect(
      c.lineas.map((l) => [l.mes, toDecimalString(l.efecto), toDecimalString(l.saldo)]),
    ).toEqual([
      ["2026-12", "50000.00", "50000.00"],
      ["2027-01", "-30000.00", "20000.00"],
      ["2027-01", "50000.00", "70000.00"],
      ["2027-02", "50000.00", "120000.00"],
      ["2027-02", "-40000.00", "80000.00"],
    ]);
  });

  it("el daily con Agos no mueve su cuenta; lo que es todo tuyo no entra", () => {
    const x: DatosCompartidos = {
      ...vacio,
      movimientos: [
        mov("Súper", "20000", { es_daily: true, reparto: "mitad", reparto_con: ["agos"] }),
        mov("Café", "5000"),
      ],
    };
    expect(gastosCompartidosDe(x, "2026-12", "ARS").map((g) => g.id)).toEqual(["Súper"]);
    expect(s(cuentaAl(persona("agos", false), x, "2026-12", "ARS"))).toBe("0.00");
    expect(
      s(
        cuentaAl(
          persona("yami"),
          {
            ...x,
            movimientos: [
              mov("Súper", "20000", { es_daily: true, reparto: "mitad", reparto_con: ["yami"] }),
            ],
          },
          "2026-12",
          "ARS",
        ),
      ),
    ).toBe("10000.00");
  });
});

it("lo que es solo tuyo no entra en la cuenta", () => {
  const pastas = { reparto: "mitad", solo_mio: "2000.00000000" };
  const x: DatosCompartidos = {
    movimientos: [mov("pastas", "62000.00000000", { ...pastas, reparto_con: ["yami"] })],
    fijos: [],
    montos: [],
    planes: [],
    pagos: [],
  };
  expect(s(cuentaAl(persona("yami"), x, "2026-12", "ARS"))).toBe("30000.00");
  // si pagó Yami, le debés tu mitad y lo tuyo
  const pagoElla = {
    ...x,
    movimientos: [mov("pastas", "62000.00000000", { ...pastas, pagado_por: "yami" })],
  };
  expect(s(cuentaAl(persona("yami"), pagoElla, "2026-12", "ARS"))).toBe("-32000.00");
});

describe("lo de un grupo", () => {
  const delGrupo = { gasto_id: "g", mi_parte: "2000", reparto: "mitad", reparto_con: ["agos"] };
  const ids = (movimientos: Fila<"movimientos">[]) =>
    gastosCompartidosDe(
      { movimientos, fijos: [], montos: [], planes: [], pagos: [] },
      "2026-12",
      "ARS",
    ).map((g) => g.id);

  it("no suma en la cuenta de antes con esa persona; una fila que quedó suelta, como cualquiera", () => {
    expect(
      ids([mov("a", "5000", delGrupo), mov("b", "10", { ...delGrupo, gasto_id: null })]),
    ).toEqual(["b"]);
    expect(ids([mov("c", "10", { ...delGrupo, mi_parte: null })])).toEqual(["c"]);
  });

  it("tu parte es la guardada, no la del reparto, también en otra moneda y si es cero", () => {
    const m = mov("a", "5000", delGrupo);
    expect(toDecimalString(miParteDe(m, money("5000", "ARS")))).toBe("2000.00");
    expect(toDecimalString(miParteDe(m, money("10", "USD")))).toBe("4.00");
    expect(toDecimalString(miParteDe({ ...m, mi_parte: "0" }, money("5000", "ARS")))).toBe("0.00");
  });
});
