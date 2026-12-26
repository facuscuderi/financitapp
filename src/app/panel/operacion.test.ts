import { describe, expect, it } from "vitest";
import type { ActivoF, Datos, Op, PlataformaF } from "../inversiones";
import { tenenciasEn } from "../inversiones";
import { type Contexto, calcular, type FormOp, formDe, grupoDe, type Ids } from "./operacion";

const HOY = "2026-12-20";
const plat = (id: string, tipo: string): PlataformaF => ({
  id,
  nombre: id,
  tipo,
  orden: 1,
  borrada_at: null,
  created_at: "2026-01-01T00:00:00Z",
});
const activo = (id: string, clase: string, moneda: string): ActivoF => ({
  id,
  ticker: id,
  nombre: id,
  clase,
  moneda,
  logo_url: null,
  ids_proveedor: {},
  created_at: "2026-01-01T00:00:00Z",
});
const op = (
  o: Partial<Op> & Pick<Op, "id" | "tipo" | "fecha" | "plataforma_id" | "monto">,
): Op => ({
  activo_id: null,
  cantidad: null,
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
  created_at: "2026-01-01T00:00:00Z",
  ...o,
});
const contexto = (
  operaciones: Op[],
  original: Op[] = [],
  plataformas?: PlataformaF[],
): Contexto => {
  const datos: Datos = {
    plataformas: plataformas ?? [plat("Cocos", "tradicional"), plat("Lemon", "cripto")],
    activos: [
      activo("MELI", "cedear", "ARS"),
      activo("BTC", "cripto", "USD"),
      activo("USDT", "stable", "USD"),
    ],
    operaciones,
  };
  return {
    datos,
    mercado: {
      cierres: [],
      vivos: new Map(),
      mep: [{ fecha: "2026-01-02", tasa: "1000" }],
      mepHoy: null,
    },
    hoyF: HOY,
    original,
    ingresos: [],
    nuevos: new Map(),
    cuentas: [],
  };
};
const ids = (): Ids => {
  let i = 0;
  return { principal: "P", creada: "2026-12-20T10:00:00Z", nueva: () => `N${++i}` };
};
const compra = (ctx: Contexto, x: Partial<FormOp>): FormOp => ({
  ...formDe({ kind: "nuevo" }, ctx),
  activo: "MELI",
  cantidad: "2",
  precio: 100,
  ...x,
});
const depositos = (f: FormOp, ctx: Contexto, original: Op | null = null) =>
  (grupoDe(f, ctx, ids(), original)?.partes ?? [])
    .filter((o) => o.tipo === "deposito")
    .map((o) => ({ monto: Number(o.monto), activo: o.activo_id, de: o.parte_de }));
const meli = (id: string, tipo: string, fecha: string, monto: string) =>
  op({ id, tipo, fecha, monto, plataforma_id: "Cocos", activo_id: "MELI", cantidad: "1" });

describe("una compra donde nunca cargaste un depósito", () => {
  it("entra con la plata que la paga, comisión incluida", () => {
    const ctx = contexto([]);
    const f = compra(ctx, { comision: 5 });
    expect(depositos(f, ctx)).toEqual([{ monto: 205, activo: null, de: "P" }]);
    const x = calcular(f, ctx, ids());
    expect(x.errores).toEqual({});
    expect(x.resumen.find((l) => l.label === "Te queda en Cocos")?.value).toEqual({
      amount: 0n,
      currency: "ARS",
    });
  });

  it("un activo que recién entra al catálogo: cuánto vas a tener y tu costo", () => {
    const ctx: Contexto = {
      ...contexto([]),
      nuevos: new Map([
        ["nuevo:AMD", { ticker: "AMD", nombre: "AMD", clase: "cedear", precio: "100" }],
      ]),
    };
    const f = compra(ctx, { activo: "nuevo:AMD", precio: null });
    const linea = (g: FormOp, label: string) =>
      calcular(g, ctx, ids()).resumen.find((l) => l.label === label)?.value;
    expect(linea(f, "Vas a tener")).toBe("2 AMD");
    expect(linea(f, "Tu costo promedio")).toEqual({ amount: 10000n, currency: "ARS" });
    expect(linea({ ...f, cantidad: "" }, "Vas a tener")).toBeUndefined();
  });

  it("en cripto entra como USDT, y se puede cargar", () => {
    const ctx = contexto([]);
    const f = compra(ctx, { plataforma: "Lemon", activo: "BTC", cantidad: "0,5", precio: 60000 });
    expect(depositos(f, ctx)).toEqual([{ monto: 30000, activo: "USDT", de: "P" }]);
    expect(calcular(f, ctx, ids()).errores).toEqual({});
  });

  it("usa antes lo que quedó de una venta", () => {
    const ctx = contexto([
      op({
        id: "d",
        tipo: "deposito",
        fecha: "2026-05-01",
        monto: "50",
        plataforma_id: "Cocos",
        parte_de: "c",
      }),
      meli("c", "compra", "2026-05-01", "50"),
      meli("v", "venta", "2026-06-01", "80"),
    ]);
    expect(depositos(compra(ctx, { fecha: HOY }), ctx)).toEqual([
      { monto: 120, activo: null, de: "P" },
    ]);
  });

  it("una compra vieja no deja en negativo a las que siguen", () => {
    const ops = [
      op({
        id: "d",
        tipo: "deposito",
        fecha: "2026-05-01",
        monto: "50",
        plataforma_id: "Cocos",
        parte_de: "c",
      }),
      meli("c", "compra", "2026-05-01", "50"),
      meli("v", "venta", "2026-06-01", "80"),
      meli("c2", "compra", "2026-08-01", "80"),
    ];
    const ctx = contexto(ops);
    const g = grupoDe(compra(ctx, { fecha: "2026-07-01" }), ctx, ids(), null);
    const fotos = tenenciasEn(
      [...ops, ...(g ? [g.principal, ...g.partes] : [])],
      ctx.datos.plataformas,
      ["2026-05-01", "2026-06-01", "2026-07-01", "2026-08-01"],
    );
    expect(fotos.map((t) => t.get("Cocos")?.efectivo.get("ARS"))).toEqual([0n, 8000n, 8000n, 0n]);
  });

  it("al editarla, la plata que trajo se recalcula", () => {
    const o = meli("P", "compra", "2026-05-01", "50");
    const d = op({
      id: "d",
      tipo: "deposito",
      fecha: "2026-05-01",
      monto: "50",
      plataforma_id: "Cocos",
      parte_de: "P",
    });
    const suelto = op({
      id: "s",
      tipo: "deposito",
      fecha: "2026-09-01",
      monto: "10",
      plataforma_id: "Cocos",
    });
    const ctx = contexto([o, d, suelto], [o, d]);
    const f = { ...formDe({ kind: "op", op: o }, ctx), cantidad: "3" };
    expect(depositos(f, ctx, o)).toEqual([{ monto: 150, activo: null, de: "P" }]);
  });
});

describe("donde llevás la cuenta de la plata", () => {
  it("no entra nada solo: falta, como siempre", () => {
    const ctx = contexto([
      op({ id: "d", tipo: "deposito", fecha: "2026-01-05", monto: "50", plataforma_id: "Cocos" }),
      op({
        id: "t",
        tipo: "transferencia",
        fecha: "2026-01-05",
        monto: "50",
        moneda: "USD",
        plataforma_id: "Nexo",
        plataforma_destino_id: "Lemon",
        activo_id: "USDT",
        cantidad: "50",
        cantidad_destino: "50",
      }),
    ]);
    const f = compra(ctx, {});
    expect(depositos(f, ctx)).toEqual([]);
    expect(calcular(f, ctx, ids()).resumen.find((l) => l.antes)?.antes).toBe("Te faltan ");
    const c = compra(ctx, { plataforma: "Lemon", activo: "BTC", cantidad: "1", precio: 60000 });
    expect(depositos(c, ctx)).toEqual([]);
    expect(calcular(c, ctx, ids()).errores.cantidad).toBe("Tenés 50 USDT en Lemon");
  });
});

it("sin plataformas, pide elegir una y no arma nada", () => {
  const ctx = contexto([], [], []);
  const x = calcular(formDe({ kind: "nuevo" }, ctx), ctx, ids());
  expect(x.errores.plataforma).toBe("Elegí una plataforma");
  expect(x.grupo).toBeNull();
  expect(x.resumen.map((l) => l.label)).toEqual(["Pagás"]);
});
