import { describe, expect, it, vi } from "vitest";
import { intradia } from "./intradia";
import { leerDefiLlamaIntradia, leerYahooIntradia } from "./proveedores";

// Muestras recortadas de respuestas reales (22/12/2026).
const YAHOO = {
  spark: {
    result: [
      {
        symbol: "BRKB.BA",
        response: [
          {
            meta: { currency: "ARS", regularMarketTime: 1797973139 },
            timestamp: [1797966000, 1797967800, 1797969600, 1797973139],
            indicators: { quote: [{ close: [46420, null, 46400.5, 46420] }] },
          },
        ],
      },
      { symbol: "GLD", response: [{ meta: { currency: "USD" }, timestamp: [1], indicators: {} }] },
    ],
  },
};

describe("leer", () => {
  it("Yahoo: el cierre de cada vela, media hora después de que empieza y nunca después del último", () => {
    expect(leerYahooIntradia(YAHOO)).toEqual({
      BRKB: [
        [1797967800000, "46420"],
        [1797971400000, "46400.5"],
        [1797973139000, "46420"],
      ],
    });
    expect(() => leerYahooIntradia({})).toThrow();
  });

  it("DefiLlama: en ms y sin precios rotos", () => {
    const json = {
      coins: {
        "coingecko:nexo": {
          prices: [
            { timestamp: 1797976755, price: 0.52322382 },
            { timestamp: 1797976800, price: 0 },
          ],
        },
      },
    };
    expect(leerDefiLlamaIntradia(json)).toEqual({ nexo: [[1797976755000, "0.52322382"]] });
    expect(() => leerDefiLlamaIntradia(null)).toThrow();
  });
});

describe("intradia", () => {
  const clave = /^[A-Za-z0-9-]+$/;
  const caida = { clave, traer: () => Promise.reject(new Error("503")) };

  it("una fuente caída no frena a la otra, y lo raro de la URL no se pide", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const traer = vi.fn(async () => ({ bitcoin: [[1, "2"]] as [number, string][] }));
    const fuentes = { cedears: caida, acciones: caida, cripto: { clave, traer } };
    const params = new URLSearchParams({ cedears: "META", cripto: "bitcoin,a/../b" });
    const r = await intradia(params, fuentes, 1000);
    expect(r).toEqual({ series: { cripto: { bitcoin: [[1, "2"]] } }, fallas: ["cedears"] });
    expect(traer).toHaveBeenCalledWith(["bitcoin"], expect.anything());
    // 5 minutos de memoria
    await intradia(params, fuentes, 60_000);
    expect(traer).toHaveBeenCalledTimes(1);
    await intradia(params, fuentes, 400_000);
    expect(traer).toHaveBeenCalledTimes(2);
  });
});
