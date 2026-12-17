import { afterEach, describe, expect, it, vi } from "vitest";
import {
  leerBinance,
  leerCoinGecko,
  leerData912,
  leerDolarApi,
  leerDolaresArgentinaDatos,
  leerFci,
  leerKraken,
  traerCripto,
} from "./proveedores";
import { precioDeCierre } from "./tareas";
import { aDecimal, correrComa, fechaAR, sumarDias } from "./util";

// Muestras recortadas de respuestas reales (16/12/2026).
const DOLARAPI = [
  {
    moneda: "USD",
    casa: "oficial",
    nombre: "Oficial",
    compra: 1595,
    venta: 1645,
    fechaActualizacion: "2026-12-16T18:05:00.000Z",
  },
  {
    moneda: "USD",
    casa: "bolsa",
    nombre: "Bolsa",
    compra: 1648.5,
    venta: 1653.6,
    fechaActualizacion: "2026-12-16T21:05:00.000Z",
  },
  {
    moneda: "USD",
    casa: "contadoconliqui",
    nombre: "CCL",
    compra: 1743.8,
    venta: 1746.3,
    fechaActualizacion: "2026-12-16T21:05:00.000Z",
  },
  { moneda: "USD", casa: "mayorista", nombre: "Mayorista", compra: 1440, venta: 1449 },
  { moneda: "USD", casa: "blue", compra: null, venta: 1700 },
];

describe("aDecimal", () => {
  it("deja los decimales como vienen", () => {
    expect(aDecimal(1653.6)).toBe("1653.6");
    expect(aDecimal(44418)).toBe("44418");
    expect(aDecimal(-0.39)).toBe("-0.39");
  });
  it("no usa notación exponencial", () => {
    expect(aDecimal(1e-7)).toBe("0.0000001");
    expect(aDecimal(0.00000123)).toBe("0.00000123");
  });
  it("rechaza lo que no es un número", () => {
    expect(() => aDecimal(Number.NaN)).toThrow();
  });
});

describe("correrComa", () => {
  it("divide por mil sin float", () => {
    expect(correrComa("10829.09", 3)).toBe("10.82909");
    expect(correrComa("5", 3)).toBe("0.005");
    expect(correrComa("1878519.917", 3)).toBe("1878.519917");
    expect(correrComa("1000", 3)).toBe("1");
  });
});

describe("fechas", () => {
  it("toma el día de Argentina, no el de UTC", () => {
    // 23:30 UTC del 16 son las 20:30 del 16 en Argentina; 02:00 UTC del 17 son las 23:00 del 16.
    expect(fechaAR(new Date("2026-12-16T23:30:00Z"))).toBe("2026-12-16");
    expect(fechaAR(new Date("2026-12-17T02:00:00Z"))).toBe("2026-12-16");
  });
  it("corre días cruzando meses y años", () => {
    expect(sumarDias("2027-01-01", -1)).toBe("2026-12-31");
    expect(sumarDias("2028-02-28", 1)).toBe("2028-02-29");
  });
});

describe("DolarApi", () => {
  it("mapea las casas a nuestros tipos e ignora las que no guardamos o vienen rotas", () => {
    const d = leerDolarApi(DOLARAPI);
    expect(d.mep).toEqual({ compra: "1648.5", venta: "1653.6", fecha: "2026-12-16T21:05:00.000Z" });
    expect(d.ccl?.venta).toBe("1746.3");
    expect(d.oficial?.venta).toBe("1645");
    expect(d.blue).toBeUndefined();
    expect(Object.keys(d)).not.toContain("mayorista");
  });
  it("falla si no viene nada útil", () => {
    expect(() => leerDolarApi([])).toThrow();
    expect(() => leerDolarApi({ error: "x" })).toThrow();
  });
});

describe("ArgentinaDatos dólar", () => {
  it("lee una fila o una lista", () => {
    const fila = { casa: "bolsa", compra: 1649.2, venta: 1672.6, fecha: "2026-12-16" };
    expect(leerDolaresArgentinaDatos(fila)).toEqual([
      { tipo: "mep", fecha: "2026-12-16", compra: "1649.2", venta: "1672.6" },
    ]);
    expect(
      leerDolaresArgentinaDatos([fila, { casa: "blue", compra: 4, venta: 0, fecha: "2011-01-03" }]),
    ).toHaveLength(1);
  });
});

describe("Data912", () => {
  it("usa el último operado y, sin operaciones, la punta compradora", () => {
    const p = leerData912([
      { symbol: "META", px_bid: 49340, px_ask: 49420, c: 49380, pct_change: 2.15 },
      { symbol: "XYZ", px_bid: 1200, px_ask: 1250, c: 0, pct_change: 0 },
      { symbol: "NADA", px_bid: 0, px_ask: 0, c: 0 },
    ]);
    expect(p.META).toEqual({ p: "49380", var: 2.15 });
    expect(p.XYZ?.p).toBe("1200");
    expect(p.NADA).toBeUndefined();
  });
});

describe("CoinGecko", () => {
  it("lee usd, ars y la variación", () => {
    const c = leerCoinGecko({
      bitcoin: { usd: 44418, usd_24h_change: -0.39, ars: 71907246 },
      tether: { usd: 0.998994, ars: 1617.25 },
      roto: { ars: 3 },
    });
    expect(c.bitcoin).toEqual({ usd: "44418", ars: "71907246", var: -0.39 });
    expect(c.tether?.usd).toBe("0.998994");
    expect(c.roto).toBeUndefined();
  });
});

describe("FCI", () => {
  it("indexa por nombre del fondo", () => {
    const f = leerFci([
      { fondo: "Balanz Performance III - Clase A", fecha: "2026-12-15", vcp: 10829.09 },
      { fondo: "Sin valor", fecha: "2026-12-15", vcp: null },
    ]);
    expect(f["Balanz Performance III - Clase A"]).toEqual({ vcp: "10829.09", fecha: "2026-12-15" });
    expect(f["Sin valor"]).toBeUndefined();
  });
});

describe("precioDeCierre", () => {
  const fuentes = {
    cedears: { META: { p: "49380" }, "BRK-B": { p: "1" }, BRKB: { p: "44080" } },
    acciones: { YPFD: { p: "52000" } },
    fci: { "Balanz Performance III - Clase A": { vcp: "10829.09", fecha: "2026-12-15" } },
    cripto: { bitcoin: { usd: "44418", ars: null, var: null } },
  };

  it("CEDEAR y acción por ticker, con alias de Data912 si lo tiene", () => {
    expect(precioDeCierre({ ticker: "META", clase: "cedear", ids_proveedor: {} }, fuentes)).toEqual(
      { precio: "49380", fuente: "data912" },
    );
    expect(
      precioDeCierre(
        { ticker: "BRK-B", clase: "cedear", ids_proveedor: { data912: "BRKB" } },
        fuentes,
      )?.precio,
    ).toBe("44080");
    expect(
      precioDeCierre({ ticker: "YPFD", clase: "accion", ids_proveedor: {} }, fuentes)?.precio,
    ).toBe("52000");
  });

  it("FCI: el valor de 1 cuotaparte, con la fecha del fondo (PER3A como en Balanz)", () => {
    const a = {
      ticker: "PER3A",
      clase: "fci",
      ids_proveedor: { argentinadatos: "Balanz Performance III - Clase A" },
    };
    expect(precioDeCierre(a, fuentes)).toEqual({
      precio: "10.82909",
      fuente: "argentinadatos",
      fecha: "2026-12-15",
    });
  });

  it("cripto por id de CoinGecko, en dólares", () => {
    expect(
      precioDeCierre(
        { ticker: "BTC", clase: "cripto", ids_proveedor: { coingecko: "bitcoin" } },
        fuentes,
      )?.precio,
    ).toBe("44418");
  });

  it("null si la fuente no lo tiene o falta el id", () => {
    expect(
      precioDeCierre({ ticker: "NOPE", clase: "cedear", ids_proveedor: {} }, fuentes),
    ).toBeNull();
    expect(
      precioDeCierre({ ticker: "PER3A", clase: "fci", ids_proveedor: {} }, fuentes),
    ).toBeNull();
    expect(
      precioDeCierre({ ticker: "AL30", clase: "bono", ids_proveedor: {} }, fuentes),
    ).toBeNull();
  });
});

describe("Binance (respaldo de cripto)", () => {
  const RESPUESTA = [
    { symbol: "BTCUSDT", openPrice: "44528.31", lastPrice: "44521.88" },
    { symbol: "USDCUSDT", openPrice: "1.00128", lastPrice: "1.00115" },
    { symbol: "NEXOUSDT", openPrice: "0.511", lastPrice: "0.516" },
  ];

  it("pasa de USDT a dólares con USDC y calcula la variación", () => {
    const c = leerBinance(RESPUESTA, { bitcoin: "BTCUSDT", nexo: "NEXOUSDT" });
    expect(c.bitcoin?.usd).toBe("44470.73865055");
    expect(c.tether?.usd).toBe("0.99885132");
    expect(c.nexo?.var).toBeCloseTo(0.978, 2);
    expect(c.bitcoin?.ars).toBeNull();
  });

  it("falla sin USDC para convertir", () => {
    expect(() => leerBinance([RESPUESTA[0]], { bitcoin: "BTCUSDT" })).toThrow(/USDCUSDT/);
  });

  describe("traerCripto", () => {
    afterEach(() => vi.unstubAllGlobals());

    const KRAKEN = {
      error: [],
      result: {
        XXBTZUSD: { c: ["45746.6", "0.1"], o: "43980.9" },
        USDTZUSD: { c: ["0.99885", "10"], o: "0.99871" },
        NEXOUSD: { c: ["0.5261", "15"], o: "0.5201" },
      },
    };
    const bloqueado = (status: number) => new Response("no", { status });

    /** Arma un fetch falso que responde según el host. */
    const red = (r: { gecko: () => Response; kraken: () => Response; binance?: () => Response }) =>
      vi.fn(async (url: string) => {
        if (url.includes("coingecko")) return r.gecko();
        if (url.includes("kraken")) return r.kraken();
        return (r.binance ?? (() => Response.json(RESPUESTA)))();
      });

    it("si CoinGecko frena el pedido, usa Kraken", async () => {
      const fetch = red({ gecko: () => bloqueado(429), kraken: () => Response.json(KRAKEN) });
      vi.stubGlobal("fetch", fetch);
      const c = await traerCripto(["bitcoin", "nexo", "tether"]);
      expect(c.bitcoin?.usd).toBe("45746.6");
      expect(c.tether?.usd).toBe("0.99885");
      expect(c.nexo?.usd).toBe("0.5261");
      expect(fetch).toHaveBeenCalledTimes(2);
    });

    it("si CoinGecko y Kraken fallan, usa Binance", async () => {
      const fetch = red({ gecko: () => bloqueado(429), kraken: () => bloqueado(403) });
      vi.stubGlobal("fetch", fetch);
      const c = await traerCripto(["bitcoin", "nexo", "tether"]);
      expect(Object.keys(c).sort()).toEqual(["bitcoin", "nexo", "tether"]);
      expect(fetch).toHaveBeenCalledTimes(3);
    });

    it("si CoinGecko trae todo, no llama a nadie más", async () => {
      const fetch = red({
        gecko: () =>
          Response.json({ bitcoin: { usd: 44418 }, tether: { usd: 1 }, nexo: { usd: 0.51 } }),
        kraken: () => Response.json(KRAKEN),
      });
      vi.stubGlobal("fetch", fetch);
      const c = await traerCripto(["bitcoin", "nexo", "tether"]);
      expect(c.bitcoin?.usd).toBe("44418");
      expect(fetch).toHaveBeenCalledTimes(1);
    });

    it("completa con el respaldo solo lo que faltó", async () => {
      const fetch = red({
        gecko: () => Response.json({ bitcoin: { usd: 44418 } }),
        kraken: () => Response.json(KRAKEN),
      });
      vi.stubGlobal("fetch", fetch);
      const c = await traerCripto(["bitcoin", "nexo"]);
      expect(c.bitcoin?.usd).toBe("44418");
      expect(c.nexo?.usd).toBe("0.5261");
      expect(String(fetch.mock.calls[1]?.[0])).toContain("pair=NEXOUSD");
    });

    it("si fallan todas, el error dice qué pasó con cada una", async () => {
      vi.stubGlobal(
        "fetch",
        red({
          gecko: () => bloqueado(429),
          kraken: () => bloqueado(403),
          binance: () => bloqueado(403),
        }),
      );
      await expect(traerCripto(["bitcoin"])).rejects.toThrow(
        /CoinGecko.*429.*Kraken.*403.*Binance.*403/,
      );
    });
  });
});

describe("Kraken", () => {
  it("lleva los nombres largos al par pedido y calcula la variación del día", () => {
    const c = leerKraken(
      {
        error: [],
        result: {
          XXBTZUSD: { c: ["45746.6", "0.1"], o: "43980.9" },
          NEXOUSD: { c: ["0.5261", "15"], o: "0.5201" },
        },
      },
      { bitcoin: "XBTUSD", nexo: "NEXOUSD", tether: "USDTUSD" },
    );
    expect(c.bitcoin?.usd).toBe("45746.6");
    expect(c.bitcoin?.var).toBeCloseTo(4.015, 2);
    expect(c.nexo?.usd).toBe("0.5261");
    expect(c.tether).toBeUndefined();
  });

  it("falla con el error de Kraken", () => {
    expect(() => leerKraken({ error: ["EQuery:Unknown asset pair"], result: {} }, {})).toThrow(
      /Unknown asset pair/,
    );
  });
});
