import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { leerJson, sincronizarBinance } from "./tarea";

/** Supabase y el puente de mentira: lo que se inserta vuelve en la pasada siguiente. */
type FilaSuelta = Record<string, unknown>;
let ops: FilaSuelta[];
let sincros: FilaSuelta[];
let kv: Map<string, string>;
let respuestas: Record<string, unknown>;
let pedidos: { region: string | null; apikey: string | null }[];

const AHORA = new Date("2026-12-24T15:00:00Z");
const env = {
  SUPABASE_URL: "https://base.test",
  SUPABASE_SECRET_KEY: "sb_secret_x",
  DUENO_ID: "yo",
  PRECIOS: {
    get: async (k: string) => JSON.parse(kv.get(k) ?? "null"),
    put: async (k: string, v: string) => void kv.set(k, v),
  },
} as unknown as Env;

const TRADE = {
  symbol: "BTCUSDT",
  orderId: 900,
  qty: "0.01000000",
  quoteQty: "500.00000000",
  commission: "0.00001000",
  commissionAsset: "BTC",
  time: Date.parse("2026-12-23T14:00:00Z"),
  isBuyer: true,
};

beforeEach(() => {
  ops = [];
  sincros = [];
  pedidos = [];
  kv = new Map([
    ["vivo:cripto", JSON.stringify({ actualizado: "", datos: { bitcoin: { usd: "50000" } } })],
  ]);
  respuestas = {
    "/api/v3/openOrders": [],
    "/sapi/v1/account/apiRestrictions": { enableReading: true, enableWithdrawals: false },
    "/api/v3/account": {
      balances: [
        { asset: "BTC", free: "0.00999", locked: "0" },
        { asset: "USDT", free: "1000", locked: "0" },
      ],
    },
    "/sapi/v1/asset/get-funding-asset": [],
    "/sapi/v1/simple-earn/flexible/position": { total: 0, rows: [] },
    "/sapi/v1/simple-earn/locked/position": { total: 0, rows: [] },
    "/sapi/v1/capital/deposit/hisrec": [
      {
        id: "d1",
        amount: "1500",
        coin: "USDT",
        status: 1,
        insertTime: Date.parse("2026-12-22T15:00:00Z"),
      },
    ],
    "/sapi/v1/capital/withdraw/history": [],
    "/sapi/v1/convert/tradeFlow": { list: [], moreData: false },
    "/sapi/v1/simple-earn/flexible/history/rewardsRecord": { total: 0, rows: [] },
    "/sapi/v1/simple-earn/locked/history/rewardsRecord": { total: 0, rows: [] },
    BTCUSDT: [TRADE],
  };
  vi.stubGlobal("fetch", async (entrada: string, init?: RequestInit) => {
    const url = new URL(entrada);
    if (url.pathname === "/functions/v1/binance") {
      const h = new Headers(init?.headers);
      pedidos.push({ region: h.get("x-region"), apikey: h.get("apikey") });
      const { consultas } = JSON.parse(String(init?.body)) as {
        consultas: { ruta: string; params?: { symbol?: string } }[];
      };
      return Response.json({
        respuestas: consultas.map((c) => {
          const r = respuestas[c.params?.symbol ?? c.ruta];
          if (r === undefined)
            return { status: 400, cuerpo: '{"code":-1121,"msg":"Invalid symbol."}' };
          return r instanceof Response
            ? { status: r.status, cuerpo: "{}" }
            : { status: 200, cuerpo: JSON.stringify(r) };
        }),
      });
    }
    const tabla = url.pathname.split("/").at(-1);
    if (init?.method === "POST") {
      const filas = JSON.parse(String(init.body)) as FilaSuelta[];
      if (tabla === "sincronizaciones") {
        sincros.push(...filas);
        return new Response(null, { status: 201 });
      }
      const nuevas = filas.filter((f) => !ops.some((o) => o.origen_ref === f.origen_ref));
      // la base completa con null las columnas que no se mandaron
      const vacias = { cantidad_destino: null, tipo_cambio: null, medio_id: null, created_at: "" };
      ops.push(...nuevas.map((f) => ({ ...vacias, ...f })));
      return Response.json(nuevas);
    }
    if (tabla === "plataformas")
      return Response.json([
        { id: "bin", nombre: "Binance" },
        { id: "nex", nombre: "Nexo" },
      ]);
    if (tabla === "activos")
      return Response.json([
        { id: "btc", ticker: "BTC", ids_proveedor: { coingecko: "bitcoin" } },
        { id: "usdt", ticker: "USDT", ids_proveedor: { coingecko: "tether" } },
      ]);
    if (tabla === "operaciones") return Response.json(ops);
    return Response.json([]);
  });
});
afterEach(() => vi.unstubAllGlobals());

it("carga la compra con su USDT, el saldo cierra y la segunda corrida no duplica", async () => {
  const r = await sincronizarBinance(env, AHORA);
  expect(r.ok[0]).toContain("3 operaciones nuevas");
  const compra = ops.find((o) => o.origen_ref === "900:BTC");
  expect(compra).toMatchObject({ owner_id: "yo", plataforma_id: "bin", activo_id: "btc" });
  expect(ops.find((o) => o.origen_ref === "900:USDT")).toMatchObject({
    activo_id: "usdt",
    parte_de: compra?.id,
  });
  expect(ops.find((o) => o.origen_ref === "dep:d1")).toMatchObject({
    plataforma_id: "nex",
    plataforma_destino_id: "bin",
  });
  expect(sincros.at(-1)).toMatchObject({ avisos: [], al_dia_at: AHORA.toISOString() });
  expect(pedidos[0]).toEqual({ region: "sa-east-1", apikey: "sb_secret_x" });

  const antes = ops.length;
  const segunda = await sincronizarBinance(env, AHORA);
  expect(segunda.fallas).toEqual([]);
  expect(segunda.ok[0]).toContain("0 operaciones nuevas");
  expect(ops).toHaveLength(antes);
});

it("si el saldo no cierra avisa y no carga nada para taparlo", async () => {
  respuestas["/api/v3/account"] = { balances: [{ asset: "BTC", free: "0.02", locked: "0" }] };
  await sincronizarBinance(env, AHORA);
  expect(ops).toHaveLength(3);
  expect(sincros.at(-1)?.avisos).toEqual([
    "BTC: en Binance hay 0.02 y acá 0.00999.",
    "USDT: en Binance hay 0 y acá 1000.",
  ]);
});

it("sin el saldo de una billetera no compara, y no queda al día", async () => {
  respuestas["/sapi/v1/asset/get-funding-asset"] = new Response(null, { status: 403 });
  const r = await sincronizarBinance(env, AHORA);
  expect(r.fallas).toEqual(["saldo de fondos: HTTP 403"]);
  expect(sincros.at(-1)).not.toHaveProperty("al_dia_at");
});

it("avisa si la key puede más que leer", async () => {
  respuestas["/sapi/v1/account/apiRestrictions"] = { enableWithdrawals: true };
  await sincronizarBinance(env, AHORA);
  expect(String(sincros.at(-1)?.avisos)).toContain("enableWithdrawals");
});

it("lee todas las páginas de rendimientos y los carga juntos por mes", async () => {
  const fila = { asset: "BTC", rewards: "0.0000001", time: Date.parse("2026-11-20T15:00:00Z") };
  respuestas["/sapi/v1/simple-earn/flexible/history/rewardsRecord"] = {
    total: 150,
    rows: [fila],
  };
  await sincronizarBinance(env, AHORA);
  // dos tramos de dos páginas
  expect(ops.find((o) => o.origen_ref === "earn:2026-11:BTC")).toMatchObject({
    cantidad: "0.0000004",
    monto: "0.02",
  });
  // cargado el mes, no se vuelven a leer hasta que cierre otro
  respuestas["/sapi/v1/simple-earn/flexible/history/rewardsRecord"] = new Response(null, {
    status: 500,
  });
  expect((await sincronizarBinance(env, AHORA)).fallas).toEqual([]);
  const enEnero = await sincronizarBinance(env, new Date("2027-01-02T15:00:00Z"));
  expect(enEnero.fallas).toEqual(["rendimientos: HTTP 500"]);
});

it("los ids largos de Binance no pierden cifras", () => {
  expect(leerJson('{"orderId":940708407462087200,"x":[1,12345678901234567]}')).toEqual({
    orderId: "940708407462087200",
    x: [1, "12345678901234567"],
  });
});
