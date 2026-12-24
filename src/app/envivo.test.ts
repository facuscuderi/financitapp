import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { escucharBinance, paresDe, type Ticker, vivoDe } from "./envivo";
import type { ActivoF } from "./inversiones";

const activo = (id: string, ticker: string, clase: string, coingecko: string) =>
  ({ id, ticker, clase, nombre: ticker, ids_proveedor: { coingecko } }) as unknown as ActivoF;

it("solo las cripto conocidas tienen par: ni el USDT ni un ticker repetido de otra moneda", () => {
  const pares = paresDe([
    activo("1", "BTC", "cripto", "bitcoin"),
    activo("2", "NEXO", "cripto", "nexo"),
    activo("3", "USDT", "stable", "tether"),
    activo("4", "SOL", "cripto", "otra-sol"),
    activo("5", "GLD", "cedear", ""),
  ]);
  expect([...pares]).toEqual([
    ["BTCUSDT", "1"],
    ["NEXOUSDT", "2"],
  ]);
});

it("pasa de USDT a dólares y saca la variación de 24 horas", () => {
  expect(vivoDe({ s: "BTCUSDT", c: "50000.00", o: "40000.00" }, "0.999")).toEqual({
    precio: "49950.0000000000",
    moneda: "USD",
    variacion: 25,
  });
  expect(vivoDe({ s: "NEXOUSDT", c: "0.52000000", o: "0.65" }, "1").variacion).toBe(-20);
});

describe("la conexión", () => {
  let abiertas: Falsa[];
  class Falsa {
    onmessage: ((e: { data: string }) => void) | null = null;
    onclose: (() => void) | null = null;
    cerrada = false;
    constructor(readonly url: string) {
      abiertas.push(this);
    }
    close() {
      this.cerrada = true;
    }
    llega(t: Ticker) {
      this.onmessage?.({ data: JSON.stringify({ data: t }) });
    }
  }
  const btc = (c: string): Ticker => ({ s: "BTCUSDT", c, o: "1" });
  const nexo = (c: string): Ticker => ({ s: "NEXOUSDT", c, o: "1" });
  const doc = { hidden: false, addEventListener: vi.fn(), removeEventListener: vi.fn() };
  const ultima = () => abiertas.at(-1) as Falsa;

  beforeEach(() => {
    abiertas = [];
    doc.hidden = false;
    vi.useFakeTimers();
    vi.stubGlobal("WebSocket", Falsa);
    vi.stubGlobal("document", doc);
    vi.stubGlobal("fetch", async () => new Response(null, { status: 500 }));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("avisa como mucho cada 3 segundos, y solo si cambió algo que tenés", () => {
    const avisar = vi.fn();
    const cortar = escucharBinance(["NEXOUSDT"], avisar);
    expect(ultima().url).toContain("btcusdt@miniTicker/nexousdt@miniTicker");
    ultima().llega(nexo("0.5"));
    vi.advanceTimersByTime(500);
    expect(avisar).toHaveBeenCalledTimes(1);
    ultima().llega(nexo("0.6"));
    vi.advanceTimersByTime(1_000);
    expect(avisar).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(2_000);
    expect(avisar.mock.lastCall?.[0].get("NEXOUSDT").c).toBe("0.6");
    // el BTC es solo el pulso: no lo tenés
    ultima().llega(btc("50000"));
    vi.advanceTimersByTime(5_000);
    expect(avisar).toHaveBeenCalledTimes(2);
    cortar();
    expect(ultima().cerrada).toBe(true);
  });

  it("al conectar pide el último precio de todas, sin pisar uno más nuevo", async () => {
    vi.stubGlobal("fetch", async () =>
      Response.json([
        { symbol: "BTCUSDT", lastPrice: "49000", openPrice: "1" },
        { symbol: "NEXOUSDT", lastPrice: "0.52", openPrice: "1" },
      ]),
    );
    const avisar = vi.fn();
    const cortar = escucharBinance(["BTCUSDT", "NEXOUSDT"], avisar);
    ultima().llega(btc("50000"));
    await vi.advanceTimersByTimeAsync(500);
    const precios = avisar.mock.lastCall?.[0];
    expect(precios.get("BTCUSDT").c).toBe("50000");
    expect(precios.get("NEXOUSDT").c).toBe("0.52");
    cortar();
  });

  it("si la conexión se muere, reconecta; si no vuelve, avisa que no hay", () => {
    const avisar = vi.fn();
    const cortar = escucharBinance(["BTCUSDT"], avisar);
    ultima().llega(btc("50000"));
    vi.advanceTimersByTime(23_000);
    expect(abiertas).toHaveLength(2);
    expect(abiertas[0]?.cerrada).toBe(true);
    ultima().onclose?.();
    vi.advanceTimersByTime(120_000);
    expect(avisar.mock.lastCall).toEqual([null]);
    // entre un intento y otro no hay conexión: espera a la próxima
    for (let i = 0; i < 200 && ultima().cerrada; i++) vi.advanceTimersByTime(500);
    ultima().llega(btc("51000"));
    vi.advanceTimersByTime(3_000);
    expect(avisar.mock.lastCall?.[0].get("BTCUSDT").c).toBe("51000");
    cortar();
  });

  it("con la pestaña escondida no queda conectado", () => {
    const cortar = escucharBinance(["BTCUSDT"], vi.fn());
    doc.hidden = true;
    vi.advanceTimersByTime(500);
    expect(ultima().cerrada).toBe(true);
    vi.advanceTimersByTime(60_000);
    expect(abiertas).toHaveLength(1);
    doc.hidden = false;
    vi.advanceTimersByTime(500);
    expect(abiertas).toHaveLength(2);
    cortar();
  });
});
