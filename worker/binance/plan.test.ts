import { describe, expect, it } from "vitest";
import {
  type Cargada,
  conciliar,
  type Leido,
  leer,
  planear,
  saldoReal,
  textoDeDiferencia,
} from "./plan";

const VACIO: Leido = {
  trades: [],
  abiertas: new Set(),
  conversiones: [],
  depositos: [],
  retiros: [],
  rendimientos: [],
  rendimientosDesde: "2026-10-26",
};
const AHORA = new Date("2026-12-24T15:00:00Z");
const ms = (iso: string) => Date.parse(iso);
const plan = (
  leido: Partial<Leido>,
  extra: { cargadas?: Cargada[]; vistas?: string[]; precio?: string | null } = {},
) =>
  planear({
    leido: { ...VACIO, ...leido },
    ahora: AHORA,
    cargadas: extra.cargadas ?? [],
    vistas: new Set(extra.vistas ?? []),
    precio: () => (extra.precio === undefined ? "50000" : extra.precio),
  });
const trade = {
  symbol: "BTCUSDT",
  orderId: 900,
  qty: "0.01000000",
  quoteQty: "500.00000000",
  commission: "0.00001000",
  commissionAsset: "BTC",
  time: ms("2026-12-23T14:00:00Z"),
  isBuyer: true,
};
const cargada = (c: Partial<Cargada>): Cargada => ({
  tipo: "compra",
  fecha: "2026-12-23",
  ticker: "BTC",
  cantidad: "0.01",
  cantidad_destino: null,
  origen: "manual",
  origen_ref: null,
  comision: null,
  ...c,
});

describe("órdenes", () => {
  it("junta los trades de una orden: compra neta con su comisión y la venta del USDT", () => {
    const { nuevas } = plan({ trades: [trade, { ...trade, time: trade.time + 1000 }] });
    expect(nuevas).toHaveLength(1);
    expect(nuevas[0]).toMatchObject({
      tipo: "compra",
      ticker: "BTC",
      fecha: "2026-12-23",
      cantidad: "0.01998",
      monto: "999.000000",
      comision: "1.000000",
      moneda: "USDT",
      origen_ref: "900:BTC",
      parte: { tipo: "venta", ticker: "USDT", cantidad: "1000", monto: "1000.000000" },
    });
    expect(nuevas[0]?.parte?.origen_ref).toBe("900:USDT");
  });

  it("en una venta la comisión sale del USDT que entra", () => {
    const { nuevas } = plan({
      trades: [{ ...trade, isBuyer: false, commission: "0.5", commissionAsset: "USDT" }],
    });
    expect(nuevas[0]).toMatchObject({
      tipo: "venta",
      cantidad: "0.01",
      monto: "500.000000",
      comision: "0.500000",
      parte: { tipo: "compra", cantidad: "499.5", monto: "499.500000" },
    });
  });

  it("espera a que la orden termine", () => {
    expect(plan({ trades: [trade], abiertas: new Set(["900"]) }).nuevas).toEqual([]);
    expect(plan({ trades: [{ ...trade, time: AHORA.getTime() - 1000 }] }).nuevas).toEqual([]);
  });

  it("avisa una comisión en otro activo (BNB) en vez de perderla", () => {
    const r = plan({ trades: [{ ...trade, commission: "0.002", commissionAsset: "BNB" }] });
    expect(r.nuevas[0]).toMatchObject({ cantidad: "0.01", comision: null });
    expect(r.avisos[0]).toContain("0.002 BNB");
  });

  it("la fecha es la de Argentina", () => {
    const { nuevas } = plan({ trades: [{ ...trade, time: ms("2026-12-23T01:30:00Z") }] });
    expect(nuevas[0]?.fecha).toBe("2026-12-22");
  });
});

describe("lo que ya está", () => {
  it("no repite lo importado del PDF y muestra si la comisión era otra", () => {
    const r = plan(
      { trades: [trade] },
      {
        cargadas: [
          cargada({
            origen: "binance",
            origen_ref: "900:BTC",
            cantidad: "0.00998",
            comision: "0.5",
          }),
        ],
      },
    );
    expect(r.nuevas).toEqual([]);
    expect(r.diferencias).toHaveLength(1);
  });

  it("reconoce lo cargado a mano, y cada una tapa una sola", () => {
    const otra = { ...trade, orderId: 901 };
    const r = plan({ trades: [trade, otra] }, { cargadas: [cargada({ fecha: "2026-12-22" })] });
    expect(r.nuevas.map((n) => n.origen_ref)).toEqual(["901:BTC"]);
  });

  it("no confunde otra cantidad, otro día ni una venta", () => {
    for (const c of [{ cantidad: "0.0102" }, { fecha: "2026-12-20" }, { tipo: "venta" }])
      expect(plan({ trades: [trade] }, { cargadas: [cargada(c)] }).nuevas).toHaveLength(1);
  });

  it("lo que ya se decidió no vuelve aunque lo borres", () => {
    expect(plan({ trades: [trade] }, { vistas: ["900:BTC"] }).nuevas).toEqual([]);
  });

  it("nada de antes de noviembre de 2026", () => {
    const vieja = { ...trade, time: ms("2026-10-31T15:00:00Z") };
    expect(plan({ trades: [vieja] }).nuevas).toEqual([]);
  });
});

describe("conversiones, depósitos, retiros y Earn", () => {
  const conv = {
    orderId: "940708407462087200",
    orderStatus: "SUCCESS",
    fromAsset: "USDT",
    fromAmount: "100",
    toAsset: "BTC",
    toAmount: "0.002",
    createTime: ms("2026-12-20T15:00:00Z"),
  };

  it("una conversión es una compra o una venta sin comisión", () => {
    const vuelta = {
      ...conv,
      orderId: "2",
      fromAsset: "BTC",
      fromAmount: "0.001",
      toAsset: "USDT",
      toAmount: "51",
    };
    const { nuevas } = plan({ conversiones: [conv, vuelta, { ...conv, orderStatus: "FAIL" }] });
    expect(nuevas.map((n) => [n.tipo, n.cantidad, n.monto, n.comision, n.origen_ref])).toEqual([
      ["compra", "0.002", "100.000000", null, "conv:940708407462087200:BTC"],
      ["venta", "0.001", "51.000000", null, "conv:2:BTC"],
    ]);
  });

  it("de cripto a cripto no inventa el valor: avisa", () => {
    const r = plan({ conversiones: [{ ...conv, fromAsset: "ETH" }] });
    expect(r.nuevas).toEqual([]);
    expect(r.avisos[0]).toContain("ETH");
  });

  const dep = {
    id: "d1",
    amount: "1500",
    coin: "USDT",
    status: 1,
    insertTime: ms("2026-12-20T15:00:00Z"),
  };

  it("un depósito de USDT es un pase desde Nexo, salvo que ya esté", () => {
    expect(plan({ depositos: [dep] }).nuevas[0]).toMatchObject({
      tipo: "transferencia",
      cantidad: "1500",
      monto: "1500.00",
      moneda: "USD",
      origen_ref: "dep:d1",
    });
    const nexo = cargada({
      tipo: "transferencia",
      ticker: "USDT",
      fecha: "2026-12-20",
      cantidad: "1500.008653",
      cantidad_destino: "1500",
      origen: "nexo",
    });
    expect(plan({ depositos: [dep] }, { cargadas: [nexo] }).nuevas).toEqual([]);
    expect(plan({ depositos: [{ ...dep, status: 0 }] }).nuevas).toEqual([]);
  });

  it("otro depósito o un retiro solo se avisan", () => {
    const r = plan({
      depositos: [{ ...dep, coin: "BTC", amount: "0.1" }],
      retiros: [
        {
          id: "r",
          amount: "0.05",
          transactionFee: "0.0001",
          coin: "BTC",
          status: 6,
          applyTime: "2026-12-21 11:12:02",
        },
      ],
    });
    expect(r.nuevas).toEqual([]);
    expect(r.avisos).toHaveLength(2);
    expect(r.avisos[1]).toContain("0.0501 BTC");
  });

  it("un retiro que ya cargaste a mano deja de avisarse", () => {
    const retiros = [
      {
        id: "r",
        amount: "0.05",
        transactionFee: "0.0001",
        coin: "BTC",
        status: 6,
        applyTime: "2026-12-21 11:12:02",
      },
    ];
    const cargadas = [cargada({ tipo: "retiro", fecha: "2026-12-21", cantidad: "0.0501" })];
    expect(plan({ retiros }, { cargadas }).avisos).toEqual([]);
  });

  it("los rendimientos van juntos por mes cerrado, con el precio de cada día", () => {
    const r = (iso: string, rewards: string, asset = "BTC") => ({ asset, rewards, time: ms(iso) });
    const rendimientos = [
      r("2026-11-05T10:00:00Z", "0.0000001"),
      r("2026-11-30T20:00:00Z", "0.0000003"),
      r("2026-11-30T20:00:00Z", "0.00001", "USDC"),
      r("2026-12-02T10:00:00Z", "0.0000001"),
    ];
    const deNoviembre = {
      tipo: "interes",
      fecha: "2026-11-30",
      ticker: "BTC",
      cantidad: "0.0000004",
      monto: "0.02",
      moneda: "USD",
      origen_ref: "earn:2026-11:BTC",
    };
    const precio = (t: string) => (t === "BTC" ? "50000" : "1");
    const con = (extra: Partial<Leido>, ahora = AHORA) =>
      planear({
        leido: { ...VACIO, rendimientos, ...extra },
        ahora,
        cargadas: [],
        vistas: new Set(),
        precio,
      }).nuevas;
    expect(con({})).toEqual([expect.objectContaining(deNoviembre)]);
    // el día 1 espera; un mes leído a medias no se carga
    expect(con({}, new Date("2026-12-01T15:00:00Z"))).toEqual([]);
    expect(con({ rendimientosDesde: "2026-11-02" })).toEqual([]);
    expect(con({ rendimientosDesde: null })).toEqual([]);
  });
});

describe("saldo", () => {
  it("suma las billeteras y no cuenta dos veces lo del flexible", () => {
    const s = saldoReal({
      cuenta: {
        balances: [
          { asset: "BTC", free: "0.01", locked: "0.02" },
          { asset: "LDBTC", free: "0.05", locked: "0" },
          { asset: "LDO", free: "3", locked: "0" },
        ],
      },
      fondos: [{ asset: "USDT", free: "1", locked: "0", freeze: "0.5" }],
      flexible: { rows: [{ asset: "BTC", totalAmount: "0.05" }] },
      fijo: { rows: [{ asset: "BTC", amount: "0.1" }] },
    });
    expect(Object.fromEntries(s)).toEqual({
      BTC: leer("0.18"),
      LDO: leer("3"),
      USDT: leer("1.5"),
    });
  });

  it("menos de un dólar cierra; más, avisa", () => {
    const px = () => "50000";
    const app = new Map([["BTC", leer("0.09548484")]]);
    expect(conciliar(new Map([["BTC", leer("0.09549006")]]), app, px)).toEqual([]);
    const dif = conciliar(new Map([["BTC", leer("0.1")]]), app, px);
    expect(dif.map(textoDeDiferencia)).toEqual(["BTC: en Binance hay 0.1 y acá 0.09548484."]);
  });

  it("lo que ya había de antes no se avisa; si se suma algo, sí", () => {
    const sinPrecio = () => null;
    expect(conciliar(new Map([["BNB", leer("0.00417301")]]), new Map(), sinPrecio)).toEqual([]);
    expect(conciliar(new Map([["BNB", leer("0.5")]]), new Map(), sinPrecio)).toHaveLength(1);
  });

  it("lo que falta de un lado también cuenta", () => {
    expect(conciliar(new Map(), new Map([["USDT", leer("20")]]), () => "1")).toHaveLength(1);
  });
});
