import { describe, expect, it } from "vitest";
import type { Fila } from "../data";
import { tablaDeCambio, toDecimalString } from "../domain";
import { bancosAl, porMoneda, totalDeBancos } from "./bancos";

const T = "2026-12-01T12:00:00Z";
const cuenta = (id: string, moneda = "ARS", borrada_at: string | null = null): Fila<"cuentas"> => ({
  id,
  nombre: id,
  tipo: "banco",
  moneda,
  orden: 0,
  borrada_at,
  created_at: T,
});
const saldo = (cuenta_id: string, fecha: string, monto: string): Fila<"saldos"> => ({
  id: `${cuenta_id}-${fecha}`,
  cuenta_id,
  fecha,
  monto,
  created_at: T,
});

const cuentas = [cuenta("santander"), cuenta("mp"), cuenta("dolares", "USD")];
const saldos = [
  saldo("santander", "2026-12-01", "100000.50"),
  saldo("santander", "2026-12-15", "90000"),
  saldo("mp", "2026-12-10", "5000"),
  saldo("dolares", "2026-12-01", "100"),
];
const mep = tablaDeCambio([{ fecha: "2026-12-01", de: "USD", a: "ARS", tasa: "1180" }]);

describe("bancosAl", () => {
  it("toma el último saldo cargado hasta esa fecha", () => {
    const b = bancosAl(cuentas, saldos, "2026-12-12");
    expect(b.map((x) => [x.cuenta.id, x.saldo && toDecimalString(x.saldo), x.al])).toEqual([
      ["santander", "100000.50", "2026-12-01"],
      ["mp", "5000.00", "2026-12-10"],
      ["dolares", "100.00", "2026-12-01"],
    ]);
  });

  it("una cuenta sin saldo todavía queda sin saldo, y una borrada deja de contar desde ese día", () => {
    const conBorrada = [...cuentas, cuenta("uala", "ARS", "2026-12-20T15:00:00Z")];
    const antes = bancosAl(conBorrada, saldos, "2026-12-05");
    expect(antes.find((x) => x.cuenta.id === "mp")?.saldo).toBeNull();
    expect(antes.some((x) => x.cuenta.id === "uala")).toBe(true);
    expect(bancosAl(conBorrada, saldos, "2026-12-20").some((x) => x.cuenta.id === "uala")).toBe(
      false,
    );
  });
});

describe("totalDeBancos", () => {
  const b = bancosAl(cuentas, saldos, "2026-12-15");
  it("suma en pesos con los dólares al MEP del día", () => {
    const t = totalDeBancos(b, "ARS", "2026-12-15", mep);
    expect(t && toDecimalString(t)).toBe("213000.00");
  });
  it("y en dólares, los pesos al mismo MEP", () => {
    const t = totalDeBancos(b, "USD", "2026-12-15", mep);
    expect(t && toDecimalString(t)).toBe("180.51");
  });
  it("sin cotización no inventa un total", () => {
    expect(totalDeBancos(b, "ARS", "2026-12-15", null)).toBeNull();
  });
  it("por moneda, cada una con lo suyo y pesos primero", () => {
    expect(porMoneda(b).map((m) => `${m.currency} ${toDecimalString(m)}`)).toEqual([
      "ARS 95000.00",
      "USD 100.00",
    ]);
  });
});
