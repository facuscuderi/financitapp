import { describe, expect, it } from "vitest";
import type { Fila } from "../data";
import { toDecimalString } from "../domain";
import type { Datos, Mercado, Op } from "./inversiones";
import { BANCOS, evolucionDelAnio, patrimonio } from "./patrimonio";

const T = "2026-01-01T00:00:00Z";
const deposito: Op = {
  id: "op1",
  plataforma_id: "b",
  tipo: "deposito",
  fecha: "2026-11-02",
  activo_id: null,
  cantidad: null,
  monto: "1000000",
  moneda: "ARS",
  comision: null,
  plataforma_destino_id: null,
  cantidad_destino: null,
  tipo_cambio: null,
  origen: "manual",
  origen_ref: null,
  nota: null,
  medio_id: null,
  parte_de: null,
  created_at: T,
};
const datos: Datos = {
  plataformas: [
    { id: "b", nombre: "Balanz", tipo: "tradicional", orden: 0, borrada_at: null, created_at: T },
  ],
  activos: [],
  operaciones: [deposito],
};
const mercado: Mercado = {
  cierres: [],
  vivos: new Map(),
  mep: [{ fecha: "2026-11-01", tasa: "1000" }],
  mepHoy: "1200",
};
const cuenta = (id: string, moneda: string): Fila<"cuentas"> => ({
  id,
  nombre: "Santander",
  tipo: "banco",
  moneda,
  orden: 0,
  borrada_at: null,
  created_at: T,
});
const saldo = (cuenta_id: string, fecha: string, monto: string): Fila<"saldos"> => ({
  id: `${cuenta_id}${fecha}`,
  cuenta_id,
  fecha,
  monto,
  created_at: T,
});
const d = {
  inversiones: { datos, mercado },
  cuentas: [cuenta("ars", "ARS"), cuenta("usd", "USD"), cuenta("mp", "ARS")],
  saldos: [
    saldo("ars", "2026-11-20", "500000"),
    saldo("ars", "2026-12-10", "600000"),
    // nueva en diciembre: suma al total, no a lo que ganaste en el mes
    saldo("usd", "2026-12-05", "100"),
  ],
};
const HOY = "2026-12-15";
const txt = (m: { amount: bigint; currency: string } | null) =>
  m && toDecimalString(m as Parameters<typeof toDecimalString>[0]);

describe("patrimonio", () => {
  const p = patrimonio(d, "ARS", HOY);
  it("suma lo invertido y los bancos, con los dólares al MEP de hoy", () => {
    expect(txt(p.total)).toBe("1720000.00");
  });
  it("en el mes cuentan solo las cuentas que ya tenían saldo", () => {
    expect(txt(p.delMes)).toBe("100000.00");
    expect(p.delMesPct).toBeCloseTo(6.17, 1);
  });
  it("las partes: las plataformas y al final los bancos y billeteras", () => {
    expect(p.partes.map((x) => [x.nombre, txt(x.valor)])).toEqual([
      ["Balanz", "1000000.00"],
      [BANCOS, "720000.00"],
    ]);
    expect(p.vacio).toBe(false);
  });
  it("sin inversiones ni saldos queda vacío", () => {
    expect(patrimonio({ inversiones: null, cuentas: [], saldos: [] }, "ARS", HOY).vacio).toBe(true);
  });
  it("en dólares, al mismo MEP", () => {
    expect(txt(patrimonio(d, "USD", HOY).total)).toBe("1433.33");
  });
});

describe("evolucionDelAnio", () => {
  const e = evolucionDelAnio(d, "ARS", HOY);
  it("un punto por mes de este año, el último a hoy", () => {
    expect(e.puntos).toHaveLength(12);
    expect(e.puntos.at(-1)).toEqual({ fecha: HOY, label: "dic", title: "Hoy" });
    expect(e.puntos[10]?.title).toBe("noviembre 2026");
  });
  it("el cierre de cada mes, con los bancos de ese día", () => {
    expect(e.serie[0]).toBe(0n);
    expect(e.serie[10]).toBe(150000000n);
    expect(e.serie[11]).toBe(172000000n);
  });
  it("el año pasado, sin nada, queda vacío", () => {
    expect(e.anterior.every((v) => v === null)).toBe(true);
  });
});
