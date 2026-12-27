import { describe, expect, it } from "vitest";
import type { Fila } from "../../src/data/tablas";
import {
  type Contexto,
  decidir,
  leerPago,
  leerReporte,
  leerSaldo,
  limpiarApodo,
  limpiarNombre,
  mesDelPago,
  movimientoDe,
  nombreAprendido,
  type PagoApi,
  queCambio,
  type Regla,
  type Salida,
} from "./pagos";

const YO = "100";
const pago = (extra: Partial<PagoApi> = {}): PagoApi => ({
  id: 1,
  date_created: "2026-12-21T23:30:00.000-04:00",
  status: "approved",
  operation_type: "regular_payment",
  payment_type_id: "account_money",
  payment_method_id: "account_money",
  description: "Edenor",
  installments: 1,
  transaction_amount: 75342.34,
  currency_id: "ARS",
  payer_id: 100,
  collector: { id: 200 },
  transaction_details: { total_paid_amount: 75342.34 },
  ...extra,
});

const fijo = (id: string, descripcion: string, extra: Partial<Fila<"fijos">> = {}) =>
  ({
    id,
    descripcion,
    tipo: "gasto",
    moneda: "ARS",
    desde: "2026-01",
    hasta: null,
    meses: null,
    ...extra,
  }) as Fila<"fijos">;
const monto = (fijo_id: string, mes: string, m: string, solo = false) =>
  ({
    id: `${fijo_id}-${mes}-${solo}`,
    fijo_id,
    mes,
    monto: m,
    solo_ese_mes: solo,
  }) as Fila<"fijo_montos">;
const regla = (clave: string, fijo_id: string | null, extra: Partial<Regla> = {}): Regla => ({
  clave,
  fijo_id,
  nombre: null,
  actualiza_monto: true,
  ignorar: false,
  ...extra,
});
const salida = (extra: Partial<Salida> = {}): Salida => ({
  id: "pago:1",
  fecha: "2026-12-21",
  hora: "10:00",
  monto: "80000.00",
  moneda: "ARS",
  claves: ["nombre:edenor", "usuario:200"],
  nombre: "Edenor",
  medio: "Mercado Pago",
  cuotas: 1,
  ...extra,
});
const ctx = (extra: Partial<Contexto> = {}): Contexto => ({
  reglas: [regla("nombre:edenor", "luz")],
  fijos: [fijo("luz", "Luz"), fijo("auto", "Seguro auto"), fijo("inc", "Seguro incendio")],
  montos: [
    monto("luz", "2026-12", "75342.34000000"),
    monto("auto", "2026-10", "83015.98000000"),
    monto("inc", "2026-09", "9467.13000000"),
  ],
  cargados: [],
  fijosPagos: new Set(),
  medios: [
    {
      id: "visa",
      nombre: "Visa Santander",
      tipo: "credito",
      banco: "Santander",
      dia_cierre: 28,
      dia_vencimiento: 8,
    } as Fila<"medios_de_pago">,
  ],
  cierres: [
    { medio_id: "visa", mes: "2026-12", cierre: "2026-12-30", vencimiento: "2027-01-08" },
  ] as unknown as Contexto["cierres"],
  ...extra,
});

describe("leerPago", () => {
  it("pasa la hora a la de Argentina, aunque cambie el día", () => {
    expect(leerPago(pago(), YO)).toMatchObject({
      id: "pago:1",
      fecha: "2026-12-22",
      hora: "00:30",
      monto: "75342.34",
      claves: ["nombre:edenor", "usuario:200"],
    });
  });

  it.each([
    ["sin aprobar", { status: "cancelled" }],
    ["autorizado, si no es de la tarjeta de Mercado Pago", { status: "authorized" }],
    ["plata que ingresás a la cuenta", { operation_type: "account_fund" }],
    ["plata que te mandan", { payer_id: 300, collector: { id: 100 } }],
    [
      "el resumen de la tarjeta",
      { point_of_interaction: { business_info: { unit: "credits", sub_unit: "collections" } } },
    ],
  ])("no es un gasto: %s", (_, extra) => {
    expect(leerPago(pago(extra), YO)).toBeNull();
  });

  it("una compra con la tarjeta de Mercado Pago entra aunque el comercio no la haya cobrado", () => {
    const tarjeta = { point_of_interaction: { business_info: { unit: "cards" } } };
    expect(leerPago(pago({ ...tarjeta, status: "authorized" }), YO)).toMatchObject({
      id: "pago:1",
      medio: "Mercado Pago",
      sinCobrar: true,
    });
    expect(leerPago(pago(tarjeta), YO)).not.toHaveProperty("sinCobrar");
  });

  it("una transferencia no tiene nombre: queda la cuenta de quien la recibe", () => {
    const s = leerPago(pago({ operation_type: "money_transfer", description: "Varios" }), YO);
    expect(s).toMatchObject({ nombre: null, claves: ["usuario:200"] });
  });

  it("una compra con tarjeta trae su red, sus cuotas y lo que pagás con el interés", () => {
    const s = leerPago(
      pago({
        payment_type_id: "credit_card",
        payment_method_id: "master",
        description: null,
        statement_descriptor: "MERPAGO*CAFETERIA",
        installments: 3,
        transaction_amount: 100,
        transaction_details: { total_paid_amount: 120.5 },
      }),
      YO,
    );
    expect(s).toMatchObject({ nombre: "Cafeteria", medio: "master", cuotas: 3, monto: "120.50" });
  });
});

it("queCambio: lo anulado y lo cobrado por otro importe, solo de lo ya leído", () => {
  const anotados = [
    { id: "pago:1", monto: "800.00000000" },
    { id: "pago:2", monto: "16048.50000000" },
    { id: "pago:3", monto: "40.00000000" },
  ];
  const salidas = [
    salida({ id: "pago:1", monto: "800.00" }),
    salida({ id: "pago:2", monto: "15000.00" }),
    salida({ id: "pago:9", monto: "1.00" }),
  ];
  expect(queCambio(anotados, salidas, ["pago:3", "pago:8"])).toEqual({
    anulados: ["pago:3"],
    importes: [{ id: "pago:2", antes: "16048.50000000", monto: "15000.00" }],
  });
});

describe("nombres", () => {
  it.each([
    ["Producto de Heladeria Smo", "Heladeria Smo"],
    ["Dlo*pedidosya compra", "Pedidosya compra"],
    ["Order_4866", null],
    ["  ", null],
  ])("limpiarNombre(%s)", (a, b) => expect(limpiarNombre(a)).toBe(b));

  it.each([
    ["JUAN.PEREZ", "Juan Perez"],
    ["PEREZJUAN20230414143434", "Perezjuan"],
    ["BYIV2144", "BYIV2144"],
  ])("limpiarApodo(%s)", (a, b) => expect(limpiarApodo(a)).toBe(b));

  it("aprende el nombre sin las cuotas de esa compra", () => {
    expect(nombreAprendido("Café (2 cuotas)")).toBe("Café");
  });
});

it("leerReporte: solo las transferencias a otros bancos, con su cuenta", () => {
  const csv = [
    "\uFEFFDATE;SOURCE_ID;DESCRIPTION;NET_CREDIT_AMOUNT;NET_DEBIT_AMOUNT;PAYOUT_BANK_ACCOUNT_NUMBER",
    "2026-12-21T11:29:52.000-03:00;9;reserve_for_payout;0.00;15700.00;",
    "2026-12-21T11:29:54.000-03:00;9;payout;0.00;15700.00;0000001",
    "2026-12-21T12:00:00.000-03:00;10;payment;0.00;500.00;",
    "2026-12-21T12:10:00.000-03:00;11;payout;300.00;0.00;0000001",
  ].join("\r\n");
  expect(leerReporte(csv)).toMatchObject([
    { id: "salida:9", fecha: "2026-12-21", monto: "15700.00", claves: ["cuenta:0000001"] },
  ]);
});

it("leerSaldo: el del último movimiento, no la fila del total", () => {
  const csv = [
    "DATE;DESCRIPTION;NET_CREDIT_AMOUNT;NET_DEBIT_AMOUNT;BALANCE_AMOUNT",
    "2026-12-20T00:00:00.000-03:00;;1000.00;0.00;1000.00",
    "2026-12-21T01:32:00.000-03:00;asset_management;1.50;0.00;1001.50",
    ";total;1001.50;0.00;0.00",
  ].join("\n");
  expect(leerSaldo(csv)).toBe("1001.50");
  expect(leerSaldo("DATE;DESCRIPTION\n2026-12-20T00:00:00.000-03:00;payout")).toBeNull();
});

describe("mesDelPago", () => {
  it.each([
    ["2026-11-30", "2026-12"],
    ["2026-12-25", "2027-01"],
    ["2026-12-24", "2026-12"],
    ["2026-12-01", "2026-12"],
  ])("%s es de %s", (f, m) => expect(mesDelPago(f)).toBe(m));
});

describe("decidir", () => {
  it("un fijo toma el importe de su pago", () => {
    expect(decidir(salida(), ctx())).toMatchObject({
      que: "fijo",
      mes: "2026-12",
      monto: { monto: "80000.00", solo_ese_mes: false },
    });
  });

  it("si el importe ya está bien, no toca nada", () => {
    expect(decidir(salida({ monto: "75342.34" }), ctx())).toMatchObject({
      que: "fijo",
      monto: null,
    });
  });

  it("un «solo ese mes» se corrige en su fila, que es la que rige", () => {
    const montos = [monto("luz", "2026-10", "70000"), monto("luz", "2026-12", "75000", true)];
    expect(decidir(salida(), ctx({ montos }))).toMatchObject({ monto: { solo_ese_mes: true } });
  });

  it("Terapia no se toca: el fijo es el neto del reintegro", () => {
    const reglas = [regla("nombre:edenor", "luz", { actualiza_monto: false })];
    expect(decidir(salida({ monto: "999999.00" }), ctx({ reglas }))).toMatchObject({
      que: "fijo",
      monto: null,
    });
  });

  it("dos seguros a la misma cuenta: cada pago va al del importe más parecido", () => {
    const reglas = [regla("cuenta:1", "auto"), regla("cuenta:1", "inc")];
    const a = decidir(salida({ claves: ["cuenta:1"], monto: "85000.00" }), ctx({ reglas }));
    const b = decidir(salida({ claves: ["cuenta:1"], monto: "9900.00" }), ctx({ reglas }));
    expect([a, b]).toMatchObject([{ fijo: { id: "auto" } }, { fijo: { id: "inc" } }]);
  });

  it("un segundo pago del mes o un importe muy distinto los mirás vos", () => {
    const otro = decidir(salida(), ctx({ fijosPagos: new Set(["luz|2026-12"]) }));
    const raro = decidir(salida({ monto: "200000.00" }), ctx());
    expect([otro, raro]).toMatchObject([
      { que: "a_confirmar", nota: "Otro pago de Luz este mes" },
      { que: "a_confirmar", nota: "Parece Luz, con un importe muy distinto" },
    ]);
  });

  describe("un fijo que suma los pagos del mes", () => {
    const peaje = {
      reglas: [regla("nombre:ausol", "peaje"), regla("nombre:aubasa", "peaje")],
      fijos: [fijo("peaje", "Peaje", { suma_pagos: true })],
      montos: [monto("peaje", "2027-01", "27808.44")],
    };
    const cobro = (extra: Partial<Salida> = {}) =>
      salida({ claves: ["nombre:ausol"], monto: "3100.00", medio: "visa santander", ...extra });

    it("suma siempre, aunque ya haya otro ese mes o el importe sea muy distinto", () => {
      const fijosPagos = new Set(["peaje|2027-01"]);
      expect(decidir(cobro(), ctx({ ...peaje, fijosPagos }))).toMatchObject({
        que: "fijo",
        mes: "2027-01",
        suma: true,
        monto: null,
      });
    });

    it("va al mes en que vence la tarjeta, no al del día", () => {
      const mes = (fecha: string, medio?: string) => {
        const d = decidir(cobro({ fecha, ...(medio && { medio }) }), ctx(peaje));
        return d.que === "fijo" && d.mes;
      };
      expect([mes("2026-12-10"), mes("2026-12-28"), mes("2026-12-31")]).toEqual([
        "2027-01",
        "2027-01",
        "2027-02",
      ]);
      // sin tarjeta de crédito, el del día
      expect(mes("2026-12-28", "Mercado Pago")).toBe("2026-12");
    });

    it("si el mismo pago ya llegó por el otro lado o lo cargaste, no se suma de nuevo", () => {
      const cargados = [{ id: "x", fecha: "2026-12-20", monto: "3100", moneda: "ARS" }];
      expect(decidir(cobro(), ctx({ ...peaje, cargados }))).toEqual({ que: "repetido", de: "x" });
    });

    it("si la regla no toca el importe, tampoco suma", () => {
      const reglas = [regla("nombre:ausol", "peaje", { actualiza_monto: false })];
      expect(decidir(cobro(), ctx({ ...peaje, reglas }))).toMatchObject({
        que: "fijo",
        suma: false,
        monto: null,
      });
    });
  });

  it("un fijo que ya no está vigente no recibe el pago", () => {
    const fijos = [fijo("luz", "Luz", { hasta: "2026-10" })];
    expect(decidir(salida(), ctx({ fijos })).que).toBe("a_confirmar");
  });

  it("lo que ya cargaste a mano no entra dos veces, con un día de diferencia como mucho", () => {
    const cargado = (fecha: string) => [
      { id: "m1", fecha, monto: "80000.00000000", moneda: "ARS" },
    ];
    const reglas: Regla[] = [];
    expect(decidir(salida(), ctx({ reglas, cargados: cargado("2026-12-20") }))).toEqual({
      que: "repetido",
      de: "m1",
    });
    expect(decidir(salida(), ctx({ reglas, cargados: cargado("2026-12-19") })).que).toBe(
      "a_confirmar",
    );
  });

  it("una cuenta tuya se ignora y una conocida trae su nombre", () => {
    const propia = [regla("nombre:edenor", null, { ignorar: true })];
    const conocida = [regla("nombre:edenor", null, { nombre: "Pollería" })];
    expect(decidir(salida(), ctx({ reglas: propia }))).toEqual({ que: "ignorado" });
    expect(decidir(salida(), ctx({ reglas: conocida }))).toMatchObject({ nombre: "Pollería" });
  });
});

it("movimientoDe: a confirmar, con la tarjeta y el mes en que vence", () => {
  const medios = [
    {
      id: "mc",
      nombre: "Mastercard Mercado Pago",
      tipo: "credito",
      banco: "Mercado Pago",
      dia_cierre: 12,
      dia_vencimiento: 18,
      cierre_ultimo: null,
      borrado_at: null,
    },
  ] as Fila<"medios_de_pago">[];
  const m = movimientoDe(
    salida({ medio: "master", cuotas: 2 }),
    "Café",
    null,
    { medios, cierres: [] },
    "yo",
  );
  expect(m).toMatchObject({
    owner_id: "yo",
    descripcion: "Café (2 cuotas)",
    medio_id: "mc",
    mes_impacto: "2027-01",
    estado: "a_confirmar",
    origen: "mercado_pago",
    origen_ref: "pago:1",
  });
});
