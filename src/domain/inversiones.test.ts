import { describe, expect, it } from "vitest";
import { tablaDeCambio } from "./cambio";
import {
  cantidad,
  costoPromedio,
  formatCantidad,
  libroDeInversiones,
  type Operacion,
  resultadoDeActivo,
  resultadoTotal,
  valorar,
} from "./inversiones";
import { money, toDecimalString } from "./money";

const s = toDecimalString;
const ars = (v: string | number) => money(v, "ARS");
const usd = (v: string | number) => money(v, "USD");

describe("tipo de cambio por fecha", () => {
  const tabla = tablaDeCambio([
    { fecha: "2026-12-11", de: "USD", a: "ARS", tasa: "1475" },
    { fecha: "2026-12-14", de: "USD", a: "ARS", tasa: "1490.5" },
    { fecha: "2026-12-14", de: "BTC", a: "USD", tasa: "98000" },
  ]);

  it("usa la cotización del día o la última anterior", () => {
    expect(s(tabla.convertir(usd(100), "ARS", "2026-12-11"))).toBe("147500.00");
    // fin de semana: toma la del viernes
    expect(s(tabla.convertir(usd(100), "ARS", "2026-12-13"))).toBe("147500.00");
    expect(s(tabla.convertir(usd(100), "ARS", "2026-12-16"))).toBe("149050.00");
    expect(() => tabla.convertir(usd(100), "ARS", "2026-12-10")).toThrow(RangeError);
    expect(tabla.buscar("USD", "ARS", "2026-12-10")).toBeNull();
  });

  it("usa el par inverso y cruza por USD", () => {
    expect(s(tabla.convertir(ars(147500), "USD", "2026-12-12"))).toBe("100.00");
    expect(s(tabla.convertir(money("0.01", "BTC"), "ARS", "2026-12-14"))).toBe("1460690.00");
    expect(() => tabla.convertir(money(1, "NEXO"), "ARS", "2026-12-14")).toThrow(RangeError);
    expect(tabla.convertir(ars(5), "ARS", "2000-01-01")).toEqual(ars(5));
  });

  it("si hay dos del mismo día, gana la última cargada", () => {
    const t = tablaDeCambio([
      { fecha: "2026-12-14", de: "USD", a: "ARS", tasa: "1490" },
      { fecha: "2026-12-14", de: "USD", a: "ARS", tasa: "1495" },
    ]);
    expect(s(t.convertir(usd(1), "ARS", "2026-12-14"))).toBe("1495.00");
  });
});

describe("lotes FIFO", () => {
  const compra = (fecha: string, q: string, monto: number, comision?: number): Operacion => ({
    tipo: "compra",
    fecha,
    activo: "META",
    cantidad: q,
    monto: ars(monto),
    comision: comision === undefined ? undefined : ars(comision),
  });
  const venta = (fecha: string, q: string, monto: number, comision?: number): Operacion => ({
    tipo: "venta",
    fecha,
    activo: "META",
    cantidad: q,
    monto: ars(monto),
    comision: comision === undefined ? undefined : ars(comision),
  });

  it("la venta sale de la compra más vieja", () => {
    const ops = [
      compra("2026-03-10", "10", 300000, 1500),
      compra("2026-06-02", "10", 400000, 2000),
      venta("2026-09-15", "15", 675000, 3375),
    ];
    const libro = libroDeInversiones(ops, { moneda: "ARS" }).get("META");
    if (!libro) throw new Error("sin libro");
    const [v] = libro.ventas;
    // 10 del lote de marzo (301.500) + 5 del de junio (201.000)
    expect(v && s(v.costo)).toBe("502500.00");
    expect(v && s(v.ingreso)).toBe("671625.00");
    expect(v && s(v.resultado)).toBe("169125.00");
    expect(v?.consumos.map((c) => [c.fechaLote, formatCantidad(c.cantidad)])).toEqual([
      ["2026-03-10", "10"],
      ["2026-06-02", "5"],
    ]);
    expect(libro.lotes).toHaveLength(1);
    expect(formatCantidad(libro.cantidad)).toBe("5");
    expect(s(libro.costo)).toBe("201000.00");
    expect(costoPromedio(libro) && s(costoPromedio(libro) ?? ars(0))).toBe("40200.00");
  });

  it("vender todo no deja centavos colgados", () => {
    const ops = [
      compra("2026-01-05", "3", 100000),
      venta("2026-02-01", "1", 40000),
      venta("2026-03-01", "1", 40000),
      venta("2026-04-01", "1", 40000),
    ];
    const libro = libroDeInversiones(ops, { moneda: "ARS" }).get("META");
    const costos = libro?.ventas.map((v) => v.costo.amount) ?? [];
    expect(costos.reduce((a, b) => a + b, 0n)).toBe(10000000n);
    expect(libro?.cantidad).toBe(0n);
    expect(libro && s(libro.costo)).toBe("0.00");
  });

  it("no deja vender lo que no tenés", () => {
    const ops = [compra("2026-01-05", "2", 1000), venta("2026-01-06", "3", 1500)];
    expect(() => libroDeInversiones(ops, { moneda: "ARS" })).toThrow(/solo había 2/);
    // vender antes de comprar tampoco, aunque vengan desordenadas
    const desordenadas = [venta("2026-01-04", "1", 500), compra("2026-01-05", "2", 1000)];
    expect(() => libroDeInversiones(desordenadas, { moneda: "ARS" })).toThrow(RangeError);
  });

  it("cambio de ratio: las unidades nuevas se reparten entre los lotes y el costo no cambia", () => {
    // SPY en Balanz: 5 + 8 CEDEARs, el ratio se triplica (llegan 26) y después vendés 15
    const ops: Operacion[] = [
      { ...compra("2025-04-16", "5", 150000), activo: "SPY" },
      { ...compra("2025-05-09", "8", 260000), activo: "SPY" },
      { tipo: "cambio_ratio", fecha: "2026-06-01", activo: "SPY", cantidad: "26" },
      { ...venta("2026-07-01", "15", 300000), activo: "SPY" },
    ];
    const libro = libroDeInversiones(ops, { moneda: "ARS" }).get("SPY");
    if (!libro) throw new Error("sin libro");
    // los 15 de la primera compra se van enteros, con su costo
    expect(libro.ventas[0] && s(libro.ventas[0].costo)).toBe("150000.00");
    expect(libro.lotes.map((l) => formatCantidad(l.cantidad))).toEqual(["24"]);
    expect(libro.lotes[0] && formatCantidad(libro.lotes[0].cantidadInicial)).toBe("24");
    expect(s(libro.costo)).toBe("260000.00");
  });

  it("cambio de ratio: el redondeo no pierde unidades y pide que tengas algo", () => {
    const ops: Operacion[] = [
      { ...compra("2026-01-01", "1", 100), activo: "X" },
      { ...compra("2026-01-02", "1", 100), activo: "X" },
      { ...compra("2026-01-03", "1", 100), activo: "X" },
      { tipo: "cambio_ratio", fecha: "2026-02-01", activo: "X", cantidad: "1" },
    ];
    const libro = libroDeInversiones(ops, { moneda: "ARS" }).get("X");
    expect(libro && formatCantidad(libro.cantidad)).toBe("4");
    expect(libro && s(libro.costo)).toBe("300.00");
    expect(() =>
      libroDeInversiones(
        [{ tipo: "cambio_ratio", fecha: "2026-02-01", activo: "X", cantidad: "1" }],
        { moneda: "ARS" },
      ),
    ).toThrow(RangeError);
  });

  it("cantidades con decimales (cripto, cuotapartes)", () => {
    expect(formatCantidad(cantidad("0.00012345"))).toBe("0.00012345");
    expect(formatCantidad(cantidad(15))).toBe("15");
    expect(() => cantidad(0.5)).toThrow(RangeError);
    const btc: Operacion[] = [
      { tipo: "compra", fecha: "2026-02-01", activo: "BTC", cantidad: "0.01", monto: usd(950) },
      { tipo: "compra", fecha: "2026-05-01", activo: "BTC", cantidad: "0.005", monto: usd(520) },
      { tipo: "venta", fecha: "2026-11-20", activo: "BTC", cantidad: "0.0125", monto: usd(1225) },
    ];
    const libro = libroDeInversiones(btc, { moneda: "USD" }).get("BTC");
    expect(libro?.ventas[0] && s(libro.ventas[0].costo)).toBe("1210.00");
    expect(libro && formatCantidad(libro.cantidad)).toBe("0.0025");
    expect(libro && s(libro.costo)).toBe("260.00");
  });
});

describe("P&L", () => {
  it("realizado + no realizado + dividendos + intereses − comisiones sueltas", () => {
    const ops: Operacion[] = [
      { tipo: "compra", fecha: "2026-01-10", activo: "KO", cantidad: "20", monto: ars(400000) },
      { tipo: "venta", fecha: "2026-06-10", activo: "KO", cantidad: "5", monto: ars(125000) },
      { tipo: "dividendo", fecha: "2026-07-01", activo: "KO", monto: ars(3200) },
      { tipo: "comision", fecha: "2026-07-01", activo: "KO", monto: ars(150) },
    ];
    const libro = libroDeInversiones(ops, { moneda: "ARS" }).get("KO");
    if (!libro) throw new Error("sin libro");
    const r = resultadoDeActivo(
      libro,
      { moneda: "ARS", porUnidad: "26500" },
      { fecha: "2026-12-16" },
    );
    expect(s(r.costo)).toBe("300000.00");
    expect(s(r.valor)).toBe("397500.00");
    expect(s(r.noRealizado)).toBe("97500.00");
    expect(s(r.realizado)).toBe("25000.00");
    expect(s(r.dividendos)).toBe("3200.00");
    expect(s(r.comisiones)).toBe("-150.00");
    expect(s(r.total)).toBe("125550.00");

    // período desde julio: la venta de junio queda afuera
    const desdeJulio = resultadoDeActivo(
      libro,
      { moneda: "ARS", porUnidad: "26500" },
      { fecha: "2026-12-16", desde: "2026-07-01" },
    );
    expect(s(desdeJulio.realizado)).toBe("0.00");
    expect(s(desdeJulio.total)).toBe("100550.00");
  });

  it("el mismo historial en USD, con el MEP de cada fecha", () => {
    const mep = tablaDeCambio([
      { fecha: "2026-01-10", de: "USD", a: "ARS", tasa: "1250" },
      { fecha: "2026-06-10", de: "USD", a: "ARS", tasa: "1400" },
      { fecha: "2026-12-16", de: "USD", a: "ARS", tasa: "1500" },
    ]);
    const ops: Operacion[] = [
      { tipo: "compra", fecha: "2026-01-10", activo: "META", cantidad: "10", monto: ars(500000) },
      { tipo: "venta", fecha: "2026-06-10", activo: "META", cantidad: "5", monto: ars(280000) },
    ];
    const enUsd = libroDeInversiones(ops, { moneda: "USD", cambio: mep }).get("META");
    if (!enUsd) throw new Error("sin libro");
    // compra 400 USD; la venta cobra 200 USD por 200 de costo: en dólares no ganaste nada
    expect(enUsd.ventas[0] && s(enUsd.ventas[0].resultado)).toBe("0.00");
    const r = resultadoDeActivo(
      enUsd,
      { moneda: "ARS", porUnidad: "60000" },
      { fecha: "2026-12-16", cambio: mep },
    );
    expect(s(r.valor)).toBe("200.00");
    expect(s(r.noRealizado)).toBe("0.00");

    const enArs = libroDeInversiones(ops, { moneda: "ARS" }).get("META");
    expect(enArs?.ventas[0] && s(enArs.ventas[0].resultado)).toBe("30000.00");
    expect(() => libroDeInversiones(ops, { moneda: "USD" })).toThrow(TypeError);
  });

  it("intereses de Nexo en especie: suman al resultado y abren un lote", () => {
    const ops: Operacion[] = [
      { tipo: "compra", fecha: "2026-11-01", activo: "USDT", cantidad: "1000", monto: usd(1000) },
      {
        tipo: "interes",
        fecha: "2026-11-02",
        activo: "USDT",
        monto: usd("0.33"),
        cantidad: "0.328767",
      },
    ];
    const libro = libroDeInversiones(ops, { moneda: "USD" }).get("USDT");
    if (!libro) throw new Error("sin libro");
    expect(libro.lotes.map((l) => l.origen)).toEqual(["compra", "interes"]);
    expect(formatCantidad(libro.cantidad)).toBe("1000.328767");
    const r = resultadoDeActivo(libro, { moneda: "USD", porUnidad: "1" }, { fecha: "2026-12-16" });
    expect(s(r.intereses)).toBe("0.33");
    expect(s(r.noRealizado)).toBe("0.00");
    expect(s(r.total)).toBe("0.33");
  });

  it("suma los activos y pide precio si todavía tenés", () => {
    const ops: Operacion[] = [
      { tipo: "compra", fecha: "2026-03-01", activo: "NEXO", cantidad: "500", monto: usd(600) },
      { tipo: "compra", fecha: "2026-03-01", activo: "BTC", cantidad: "0.01", monto: usd(900) },
    ];
    const libros = libroDeInversiones(ops, { moneda: "USD" });
    const nexo = libros.get("NEXO");
    const btc = libros.get("BTC");
    if (!nexo || !btc) throw new Error("sin libros");
    expect(() => resultadoDeActivo(nexo, null, { fecha: "2026-12-16" })).toThrow(RangeError);
    // un precio con más decimales que la moneda: 1,2345 USD por NEXO
    expect(s(valorar(nexo.cantidad, { moneda: "USD", porUnidad: "1.2345" }))).toBe("617.25");
    const total = resultadoTotal(
      [
        resultadoDeActivo(nexo, { moneda: "USD", porUnidad: "1.2345" }, { fecha: "2026-12-16" }),
        resultadoDeActivo(btc, { moneda: "USD", porUnidad: "98000" }, { fecha: "2026-12-16" }),
      ],
      "USD",
    );
    expect(s(total.valor)).toBe("1597.25");
    expect(s(total.noRealizado)).toBe("97.25");
    expect(s(total.total)).toBe("97.25");
  });
});
