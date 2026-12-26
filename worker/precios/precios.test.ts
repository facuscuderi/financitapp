import { afterEach, describe, expect, it, vi } from "vitest";
import { criptoAlMomento } from "./cripto";
import {
  conCierreOficial,
  conMepCreible,
  leerCoinGecko,
  leerData912,
  leerDefiLlama,
  leerDolarApi,
  leerDolaresArgentinaDatos,
  leerFci,
  leerKraken,
  leerYahoo,
  mepCreible,
  traerCripto,
} from "./proveedores";
import { cierreDiario, precioDeCierre, refrescarVivo } from "./tareas";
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

describe("MEP que no es creíble", () => {
  const dolar = (compra: string, venta: string) => ({ compra, venta, fecha: "2026-12-24" });
  const malo = dolar("1597", "1928.8");
  const bueno = dolar("1655.9", "1663.1");
  const ccl = dolar("1748.8", "1751.3");

  afterEach(() => vi.unstubAllGlobals());

  it("pasa la brecha de un día movido y descarta la del 24/12/2026, para cualquier lado", () => {
    expect(mepCreible(bueno)).toBe(true);
    expect(mepCreible(dolar("817.87", "850.8"))).toBe(true);
    expect(mepCreible(malo)).toBe(false);
    expect(mepCreible(dolar("1928.8", "1597"))).toBe(false);
    expect(mepCreible(dolar("0", "1663.1"))).toBe(false);
  });

  it("queda el último bueno y lo demás se actualiza; sin uno bueno, va sin MEP", () => {
    expect(conMepCreible({ mep: bueno, ccl }, { mep: malo })).toEqual({ mep: bueno, ccl });
    expect(conMepCreible({ mep: malo, ccl }, { mep: bueno })).toEqual({ mep: bueno, ccl });
    expect(conMepCreible({ mep: malo, ccl }, { mep: malo })).toEqual({ ccl });
    expect(conMepCreible({ mep: malo, ccl }, null)).toEqual({ ccl });
  });

  it("el cron en vivo no lo deja en el cache y lo anota", async () => {
    const guardado = new Map<string, string>();
    const kv = {
      get: async (k: string) => JSON.parse(guardado.get(k) ?? "null"),
      put: async (k: string, v: string) => void guardado.set(k, v),
    };
    guardado.set("vivo:dolar", JSON.stringify({ actualizado: "x", datos: { mep: bueno } }));
    vi.stubGlobal("fetch", async (url: string) =>
      String(url).startsWith("https://dolarapi.com")
        ? Response.json([{ casa: "bolsa", compra: 1597, venta: 1928.8 }])
        : new Response(null, { status: 500 }),
    );
    const r = await refrescarVivo({ PRECIOS: kv } as unknown as Env);
    expect(JSON.parse(guardado.get("vivo:dolar") ?? "").datos.mep).toEqual(bueno);
    expect(r.ok).toContain("dolar");
    expect(r.avisos).toContain("mep descartado: 1597 / 1928.8");
    expect(r.fallas.join()).not.toContain("mep");
  });

  it("el cierre diario no lo guarda en la base, y las otras cotizaciones sí", async () => {
    const filas: { tipo: string; tasa: string }[] = [];
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      const u = String(url);
      if (u.endsWith("/bolsa/2026/12/24"))
        return Response.json({ casa: "bolsa", compra: 1597, venta: 1928.8, fecha: "2026-12-24" });
      if (u.endsWith("/blue/2026/12/24"))
        return Response.json({ casa: "blue", compra: 1685, venta: 1705, fecha: "2026-12-24" });
      if (u.includes("argentinadatos")) return new Response(null, { status: 404 });
      if (u.includes("/rest/v1/cotizaciones")) filas.push(...JSON.parse(String(init?.body)));
      return u.includes("/rest/v1/") ? Response.json([]) : new Response(null, { status: 500 });
    });
    const env = {
      SUPABASE_URL: "https://base.test",
      SUPABASE_SECRET_KEY: "sb_secret_de_prueba",
      PRECIOS: { get: async () => null, put: async () => undefined },
    } as unknown as Env;
    const r = await cierreDiario(env, new Date("2026-12-25T23:00:00Z"));
    expect(filas.map((f) => [f.tipo, f.tasa])).toEqual([["blue", "1705"]]);
    expect(r.avisos).toContain("mep descartado (2026-12-24): 1597 / 1928.8");
    expect(r.fallas.join()).not.toContain("mep");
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

describe("Cierre oficial de BYMA (Yahoo)", () => {
  // 21/12/2026: Balanz mostraba $ 30.060 y + 600; Data912, $ 30.120
  const cierre = 1797886785;
  const byma = leerYahoo({
    spark: {
      result: [
        {
          symbol: "AAPL.BA",
          response: [
            {
              meta: {
                currency: "ARS",
                regularMarketPrice: 30060,
                chartPreviousClose: 29460,
                regularMarketTime: cierre,
              },
            },
          ],
        },
        { symbol: "ROTO.BA", response: [] },
      ],
    },
  });
  const vivos = { AAPL: { p: "30120", var: 2.24 }, KO: { p: "100", var: 1 } };

  it("con la rueda cerrada pisa al último operado", () => {
    const r = conCierreOficial(vivos, byma, new Date((cierre + 3600) * 1000));
    expect(r.AAPL).toMatchObject({ p: "30060", prev: "29460" });
    expect(r.AAPL?.var).toBeCloseTo(2.04, 2);
    expect(r.KO).toEqual(vivos.KO);
  });

  it("con la rueda abierta, o sin Yahoo, queda el último operado", () => {
    expect(conCierreOficial(vivos, byma, new Date((cierre + 1200) * 1000))).toBe(vivos);
    expect(conCierreOficial(vivos, {}, new Date((cierre + 3600) * 1000))).toBe(vivos);
  });
});

describe("criptoAlMomento", () => {
  const t = Date.parse("2026-12-22T02:00:00Z");
  const de = (usd: string) => ({ bitcoin: { usd, ars: null, var: null } });
  const guardado = { actualizado: "2026-12-22T01:45:00.000Z", datos: de("44787") };

  it("trae las criptos si pasó más de un minuto y las recuerda; si falla, van las guardadas", async () => {
    const traer = vi.fn(async () => de("45019"));
    expect(await criptoAlMomento(null, traer, t)).toBeNull();
    const nuevo = await criptoAlMomento(guardado, traer, t);
    expect(nuevo?.datos.bitcoin?.usd).toBe("45019");
    expect(nuevo?.actualizado).toBe("2026-12-22T02:00:00.000Z");
    // dentro del minuto no vuelve a llamar
    expect(await criptoAlMomento(guardado, traer, t + 30_000)).toBe(nuevo);
    expect(traer).toHaveBeenCalledTimes(1);

    const roto = vi.fn(async () => Promise.reject(new Error("429")));
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await criptoAlMomento(guardado, roto, t + 90_000)).toBe(nuevo);
    // y no insiste enseguida
    expect(await criptoAlMomento(guardado, roto, t + 95_000)).toBe(nuevo);
    expect(roto).toHaveBeenCalledTimes(1);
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

describe("respaldo de cripto", () => {
  const LLAMA = {
    coins: {
      "coingecko:bitcoin": { price: 45646.04661, symbol: "BTC" },
      "coingecko:tether": { price: 0.99883, symbol: "USDT" },
      "coingecko:nexo": { price: 0.5285958931393194, symbol: "NEXO" },
    },
  };
  const LLAMA_PCT = { coins: { "coingecko:bitcoin": 3.347, "coingecko:nexo": 4.873 } };

  it("DefiLlama: lee por id de CoinGecko, con la variación si vino", () => {
    const c = leerDefiLlama(LLAMA, LLAMA_PCT, ["bitcoin", "tether", "nexo", "ethereum"]);
    expect(c.bitcoin).toEqual({ usd: "45646.04661", ars: null, var: 3.347 });
    expect(c.tether?.var).toBeNull();
    expect(c.nexo?.usd).toBe("0.528595893139");
    expect(c.ethereum).toBeUndefined();
  });

  it("DefiLlama: sin la variación, el precio igual sirve", () => {
    expect(leerDefiLlama(LLAMA, null, ["bitcoin"]).bitcoin?.usd).toBe("45646.04661");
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
    const red = (r: { gecko: () => Response; llama: () => Response; kraken?: () => Response }) =>
      vi.fn(async (url: string) => {
        if (url.includes("coingecko.com")) return r.gecko();
        if (url.includes("llama.fi/percentage")) return Response.json(LLAMA_PCT);
        if (url.includes("llama.fi")) return r.llama();
        return (r.kraken ?? (() => Response.json(KRAKEN)))();
      });

    it("si CoinGecko frena el pedido, usa DefiLlama", async () => {
      const fetch = red({ gecko: () => bloqueado(429), llama: () => Response.json(LLAMA) });
      vi.stubGlobal("fetch", fetch);
      const c = await traerCripto(["bitcoin", "nexo", "tether"]);
      expect(c.bitcoin?.usd).toBe("45646.04661");
      expect(c.tether?.usd).toBe("0.99883");
      expect(fetch.mock.calls.some(([u]) => String(u).includes("kraken"))).toBe(false);
    });

    it("si CoinGecko y DefiLlama fallan, usa Kraken", async () => {
      vi.stubGlobal("fetch", red({ gecko: () => bloqueado(429), llama: () => bloqueado(500) }));
      const c = await traerCripto(["bitcoin", "nexo", "tether"]);
      expect(c.bitcoin?.usd).toBe("45746.6");
      expect(c.nexo?.usd).toBe("0.5261");
    });

    it("si CoinGecko trae todo, no llama a nadie más", async () => {
      const fetch = red({
        gecko: () =>
          Response.json({ bitcoin: { usd: 44418 }, tether: { usd: 1 }, nexo: { usd: 0.51 } }),
        llama: () => Response.json(LLAMA),
      });
      vi.stubGlobal("fetch", fetch);
      const c = await traerCripto(["bitcoin", "nexo", "tether"]);
      expect(c.bitcoin?.usd).toBe("44418");
      expect(fetch).toHaveBeenCalledTimes(1);
    });

    it("completa con el respaldo solo lo que faltó", async () => {
      const fetch = red({
        gecko: () => Response.json({ bitcoin: { usd: 44418 } }),
        llama: () => Response.json(LLAMA),
      });
      vi.stubGlobal("fetch", fetch);
      const c = await traerCripto(["bitcoin", "nexo"]);
      expect(c.bitcoin?.usd).toBe("44418");
      expect(c.nexo?.usd).toBe("0.528595893139");
      expect(String(fetch.mock.calls[1]?.[0])).toMatch(/current\/coingecko:nexo$/);
    });

    it("si fallan todas, el error dice qué pasó con cada una", async () => {
      vi.stubGlobal(
        "fetch",
        red({
          gecko: () => bloqueado(429),
          llama: () => bloqueado(500),
          kraken: () => bloqueado(526),
        }),
      );
      await expect(traerCripto(["bitcoin"])).rejects.toThrow(
        /CoinGecko.*429.*DefiLlama.*500.*Kraken.*526/,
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
