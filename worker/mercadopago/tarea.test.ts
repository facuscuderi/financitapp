import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { mercadoPago } from "./tarea";

/** Supabase y Mercado Pago de mentira: guardan lo que se inserta y lo devuelven en la pasada siguiente. */
type FilaSuelta = Record<string, unknown>;
let tablas: Record<string, FilaSuelta[]>;
let archivos: string[];
let pedidos: number;
let kv: Map<string, string>;

const PAGO = {
  id: 1,
  date_created: "2026-12-22T10:00:00.000-04:00",
  status: "approved",
  operation_type: "money_transfer",
  payment_type_id: "account_money",
  description: "Varios",
  transaction_amount: 4400,
  currency_id: "ARS",
  payer_id: 100,
  collector: { id: 200 },
};
const CSV =
  "DATE;SOURCE_ID;DESCRIPTION;NET_DEBIT_AMOUNT;PAYOUT_BANK_ACCOUNT_NUMBER;BALANCE_AMOUNT\n" +
  "2026-12-22T11:00:00.000-03:00;7;payout;90000.00;0001;5000.25";

const env = {
  SUPABASE_URL: "https://base.test",
  SUPABASE_SECRET_KEY: "sb_secret_x",
  MP_ACCESS_TOKEN: "x",
  DUENO_ID: "yo",
  PRECIOS: {
    get: async (k: string) => JSON.parse(kv.get(k) ?? "null"),
    put: async (k: string, v: string) => void kv.set(k, v),
  },
} as unknown as Env;

beforeEach(() => {
  kv = new Map();
  archivos = ["viejo.csv"];
  pedidos = 0;
  tablas = {
    cuentas: [{ id: "mp" }],
    mp_reglas: [
      { clave: "cuenta:0001", nombre: null, fijo_id: "seg", actualiza_monto: true, ignorar: false },
    ],
    fijos: [
      {
        id: "seg",
        descripcion: "Seguro",
        moneda: "ARS",
        desde: "2026-01",
        hasta: null,
        meses: null,
      },
    ],
    fijo_montos: [{ fijo_id: "seg", mes: "2026-10", monto: "83015.98", solo_ese_mes: false }],
  };
  vi.stubGlobal("fetch", async (entrada: string, init?: RequestInit) => {
    const url = new URL(entrada);
    if (url.host === "api.mercadopago.com") {
      if (url.pathname === "/users/me") return Response.json({ id: 100 });
      if (url.pathname === "/users/200") return Response.json({ nickname: "JUAN.PEREZ" });
      if (url.pathname === "/v1/payments/search")
        return Response.json({ paging: { total: 1 }, results: [PAGO] });
      if (init?.method === "POST") {
        pedidos += 1;
        return Response.json({ id: 1 }, { status: 202 });
      }
      if (url.pathname.endsWith("/search"))
        return Response.json({
          results: archivos.map((file_name) => ({
            file_name,
            begin_date:
              file_name === "a-mano.csv" ? "2026-12-01T03:00:00Z" : "2026-12-15T03:00:00Z",
          })),
        });
      return new Response(CSV, { headers: { "content-type": "text/csv" } });
    }
    const tabla = url.pathname.split("/").at(-1) ?? "";
    tablas[tabla] ??= [];
    const filas = tablas[tabla];
    if (init?.method !== "POST") return Response.json(filas);
    const nuevas = JSON.parse(String(init.body)) as FilaSuelta[];
    filas.push(...nuevas);
    return Response.json(nuevas, { status: 201 });
  });
});
afterEach(() => vi.unstubAllGlobals());

it("un pago entra una sola vez, y no vuelve si lo descartaste", async () => {
  await mercadoPago(env, new Date("2026-12-22T15:00:00Z"));
  expect(tablas.movimientos).toMatchObject([
    { descripcion: "Transferencia a Juan Perez", monto: "4400.00", origen_ref: "pago:1" },
  ]);
  tablas.movimientos = [];
  await mercadoPago(env, new Date("2026-12-22T15:10:00Z"));
  expect(tablas.movimientos).toEqual([]);
  expect(tablas.pagos_mp).toHaveLength(1);
});

it("con otro nombre, el próximo pago a la misma cuenta ya lo trae", async () => {
  tablas.pagos_mp = [{ id: "pago:0", clave: "usuario:200", resultado: "a_confirmar" }];
  tablas.movimientos = [
    {
      origen_ref: "pago:0",
      descripcion: "Verdulería",
      monto: "1",
      moneda: "ARS",
      fecha: "2026-12-01",
    },
  ];
  await mercadoPago(env, new Date("2026-12-22T15:00:00Z"));
  expect(tablas.movimientos.at(-1)).toMatchObject({ descripcion: "Verdulería", monto: "4400.00" });
});

it("pide el reporte una vez, lo lee cuando está y actualiza el fijo", async () => {
  await mercadoPago(env, new Date("2026-12-22T15:00:00Z"));
  await mercadoPago(env, new Date("2026-12-22T15:10:00Z"));
  expect(pedidos).toBe(1);
  expect(tablas.fijo_montos).toHaveLength(1);

  // uno que pediste vos en Mercado Pago, de otras fechas
  archivos = ["a-mano.csv", "viejo.csv"];
  await mercadoPago(env, new Date("2026-12-22T15:15:00Z"));
  expect(tablas.saldos ?? []).toEqual([]);

  archivos = ["a-mano.csv", "nuevo.csv", "viejo.csv"];
  await mercadoPago(env, new Date("2026-12-22T15:20:00Z"));
  expect(tablas.fijo_montos?.at(-1)).toMatchObject({
    fijo_id: "seg",
    mes: "2026-12",
    monto: "90000.00",
  });
  expect(tablas.pagos_mp).toHaveLength(2);
  expect(tablas.saldos).toEqual([
    { owner_id: "yo", cuenta_id: "mp", fecha: "2026-12-22", monto: "5000.25" },
  ]);

  // el siguiente, a las 15 de Argentina
  await mercadoPago(env, new Date("2026-12-22T17:54:00Z"));
  expect(pedidos).toBe(1);
  await mercadoPago(env, new Date("2026-12-22T18:04:00Z"));
  expect(pedidos).toBe(2);
});

it("sin token avisa y no hace nada", async () => {
  const r = await mercadoPago({ ...env, MP_ACCESS_TOKEN: undefined } as Env);
  expect(r.fallas).toHaveLength(1);
});
