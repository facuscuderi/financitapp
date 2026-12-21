import { describe, expect, it } from "vitest";
import { tablaDeCambio, toDecimalString } from "../../domain";
import { diaReciente } from "../formato";
import {
  type ContextoCuenta,
  type Cuenta,
  calcularCuenta,
  calcularSaldo,
  cambiosDeBorrarCuenta,
  cambiosDeCuentaNueva,
  cambiosDeSaldo,
  historialDe,
  type LineaCuenta,
  nombreDeCuenta,
  type Saldo,
} from "./cuenta";

const T = "2026-12-01T12:00:00Z";
const HOY = "2026-12-14";
const cuenta = (id: string, moneda = "ARS", orden = 0): Cuenta => ({
  id,
  nombre: "Santander",
  tipo: "banco",
  moneda,
  orden,
  borrada_at: null,
  created_at: T,
});
const saldo = (cuenta_id: string, fecha: string, monto: string): Saldo => ({
  id: `${cuenta_id}-${fecha}`,
  cuenta_id,
  fecha,
  monto,
  created_at: T,
});
const pesos = cuenta("pesos");
const dolares = cuenta("dolares", "USD", 1);
const nueva = cuenta("nueva", "ARS", 2);
const ctx: ContextoCuenta = {
  cuentas: [pesos, dolares, nueva],
  saldos: [
    saldo("pesos", "2026-11-30", "80000"),
    saldo("pesos", "2026-12-08", "100000.50000000"),
    saldo("dolares", "2026-12-01", "100"),
  ],
  hoyF: HOY,
  cambio: tablaDeCambio([{ fecha: "2026-12-01", de: "USD", a: "ARS", tasa: "1180" }]),
};
const ver = (ls: LineaCuenta[]) =>
  ls.map(
    (l) =>
      `${l.label}: ${typeof l.value === "string" ? l.value : toDecimalString(l.value)}${l.extra ?? ""}`,
  );

describe("el saldo de una cuenta", () => {
  it("dice lo que había, lo que cambia y el total en pesos con los dólares al MEP", () => {
    const c = calcularSaldo({ monto: 90000.25, fecha: HOY }, pesos, ctx);
    expect(ver(c.resumen)).toEqual([
      "Antes: 100000.50, del martes 8",
      "Cambia: -10000.25",
      "En bancos y billeteras: 208000.25",
    ]);
  });

  it("en dólares, la diferencia va en dólares y el total en pesos", () => {
    const c = calcularSaldo({ monto: 150, fecha: HOY }, dolares, ctx);
    expect(ver(c.resumen).slice(1)).toEqual(["Cambia: 50.00", "En bancos y billeteras: 277000.50"]);
  });

  it("una cuenta sin saldos no tiene «Antes», y vacío no se guarda", () => {
    const c = calcularSaldo({ monto: 0, fecha: HOY }, nueva, ctx);
    expect(ver(c.resumen)).toEqual(["En bancos y billeteras: 218000.50"]);
    expect(cambiosDeSaldo({ monto: 0, fecha: HOY }, c, nueva, ctx.saldos)).toHaveLength(1);
    const vacio = calcularSaldo({ monto: null, fecha: HOY }, nueva, ctx);
    expect(vacio.error).toBe("Poné cuánto hay");
    expect(cambiosDeSaldo({ monto: null, fecha: HOY }, vacio, nueva, ctx.saldos)).toEqual([]);
  });

  it("un saldo de un día que ya tenía lo corrige; corregir uno viejo no mueve el total de hoy", () => {
    const f = { monto: 70000, fecha: "2026-11-30" };
    const c = calcularSaldo(f, pesos, ctx);
    expect(ver(c.resumen)).toEqual([
      "Antes: 80000.00, del 30 nov",
      "Cambia: -10000.00",
      "En bancos y billeteras: 218000.50",
    ]);
    expect(cambiosDeSaldo(f, c, pesos, ctx.saldos)).toMatchObject([
      { tipo: "editar", tabla: "saldos", despues: { id: "pesos-2026-11-30", monto: "70000.00" } },
    ]);
    const hoy = { monto: 1, fecha: HOY };
    expect(cambiosDeSaldo(hoy, calcularSaldo(hoy, pesos, ctx), pesos, ctx.saldos)).toMatchObject([
      { tipo: "crear", tabla: "saldos", fila: { cuenta_id: "pesos", fecha: HOY, monto: "1.00" } },
    ]);
  });

  it("sin el dólar del día no inventa un total", () => {
    const c = calcularSaldo({ monto: 1, fecha: HOY }, pesos, { ...ctx, cambio: null });
    expect(ver(c.resumen).at(-1)).toBe("En bancos y billeteras: Falta el dólar del día");
  });

  it("el historial va del más nuevo al más viejo, solo de esa cuenta", () => {
    expect(historialDe(pesos, ctx.saldos).map((s) => s.fecha)).toEqual([
      "2026-12-08",
      "2026-11-30",
    ]);
    expect([nombreDeCuenta(pesos), nombreDeCuenta(dolares)]).toEqual([
      "Santander",
      "Santander en dólares",
    ]);
  });
});

describe("una cuenta nueva", () => {
  const f = { nombre: " Galicia ", tipo: "banco" as const, moneda: "USD" as const, monto: 10 };
  it("suma al patrimonio y se guarda con su saldo en la misma tanda", () => {
    const c = calcularCuenta(f, ctx);
    expect(ver(c.resumen)).toEqual([
      "Va a: En dólares",
      "Suma a tu patrimonio: 11800.00, al MEP del día",
      "En bancos y billeteras: 229800.50",
    ]);
    const cambios = cambiosDeCuentaNueva(f, c, ctx);
    expect(cambios).toMatchObject([
      { tabla: "cuentas", fila: { nombre: "Galicia", moneda: "USD", orden: 3 } },
      { tabla: "saldos", fila: { fecha: HOY, monto: "10.00" } },
    ]);
    const [a, b] = cambios as unknown as { fila: { id: string; cuenta_id: string } }[];
    expect(b?.fila.cuenta_id).toBe(a?.fila.id);
  });

  it("sin nombre avisa, y sin saldo se guarda sola la cuenta", () => {
    expect(calcularCuenta({ ...f, nombre: " " }, ctx).error).toBe("Ponele un nombre");
    const sin = { ...f, monto: null };
    expect(cambiosDeCuentaNueva(sin, calcularCuenta(sin, ctx), ctx)).toHaveLength(1);
  });

  it("borrar le pone fecha, no toca sus saldos", () => {
    expect(cambiosDeBorrarCuenta(pesos, new Date(T))).toMatchObject([
      { tipo: "editar", tabla: "cuentas", despues: { borrada_at: "2026-12-01T12:00:00.000Z" } },
    ]);
  });
});

it("diaReciente: hoy, el día de la semana, la fecha y el año si es otro", () => {
  expect(
    ["2026-12-14", "2026-12-08", "2026-12-07", "2025-11-30"].map((d) => diaReciente(d, HOY)),
  ).toEqual(["Hoy", "Martes 8", "7 dic", "30 nov 2025"]);
});
