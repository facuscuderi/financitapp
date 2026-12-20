// Datos sintéticos: montos y números de comprobante inventados, con la forma de los exports reales.
import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { formatCantidad, libroDeInversiones } from "../../../src/domain";
import { type FilaBalanz, importarBalanz } from "./balanz";
import { importarBinance } from "./binance";
import { tickerDelCatalogo } from "./catalogo";
import { leerCsv } from "./csv";
import { aCantidad, aDecimal, dividir, multiplicar, restar } from "./decimal";
import { aMotor, tenencias } from "./libro";
import { fechaArgentina, importarNexo } from "./nexo";
import { datosDePlazos, plazosDeNexo } from "./plazos";
import { importarSheetBinance } from "./sheet";
import type { OperacionNueva } from "./tipos";
import { conEncabezado, leerXlsx } from "./xlsx";

describe("decimales sin float", () => {
  it("redondea una sola vez, mitades lejos del cero, y lee exponentes", () => {
    expect(aDecimal("8542.6666666666", 2)).toBe("8542.67");
    expect(aDecimal("0.125", 2)).toBe("0.13");
    expect(aDecimal("-0.125", 2)).toBe("-0.13");
    expect(aDecimal("1.2E-5", 8)).toBe("0.00001200");
    expect(aDecimal("15", 2)).toBe("15.00");
    expect(aCantidad("112216.601953000")).toBe("112216.601953");
    expect(() => aDecimal("1,5", 2)).toThrow(RangeError);
  });

  it("multiplica, divide y resta exacto", () => {
    expect(multiplicar("45", "8542.6666666666", 2)).toBe("384420.00");
    expect(dividir("60.11", "60.4", 12)).toBe("0.995198675497");
    expect(restar("80.30", "79.90", 2)).toBe("0.40");
  });
});

/** Un .xlsx mínimo (zip con deflate) para probar el lector. */
function xlsx(filas: (string | number)[][]): Uint8Array {
  const compartidas: string[] = [];
  const celdas = filas
    .map((f, r) => {
      const cs = f
        .map((v, c) => {
          const ref = `${String.fromCharCode(65 + c)}${r + 1}`;
          if (typeof v === "number") return `<c r="${ref}"><v>${v}</v></c>`;
          compartidas.push(v);
          return `<c r="${ref}" t="s"><v>${compartidas.length - 1}</v></c>`;
        })
        .join("");
      return `<row r="${r + 1}">${cs}</row>`;
    })
    .join("");
  const archivos: Record<string, string> = {
    "xl/workbook.xml": `<workbook><sheets><sheet name="movimientos" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": `<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>`,
    "xl/sharedStrings.xml": `<sst>${compartidas.map((s) => `<si><t>${s.replace(/&/g, "&amp;")}</t></si>`).join("")}</sst>`,
    "xl/worksheets/sheet1.xml": `<worksheet><sheetData>${celdas}</sheetData></worksheet>`,
  };
  const partes: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const [nombre, contenido] of Object.entries(archivos)) {
    const datos = deflateRawSync(Buffer.from(contenido));
    const n = Buffer.from(nombre);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(datos.length, 18);
    local.writeUInt32LE(contenido.length, 22);
    local.writeUInt16LE(n.length, 26);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0);
    c.writeUInt16LE(8, 10);
    c.writeUInt32LE(datos.length, 20);
    c.writeUInt32LE(contenido.length, 24);
    c.writeUInt16LE(n.length, 28);
    c.writeUInt32LE(offset, 42);
    partes.push(local, n, datos);
    central.push(c, n);
    offset += 30 + n.length + datos.length;
  }
  const dir = Buffer.concat(central);
  const fin = Buffer.alloc(22);
  fin.writeUInt32LE(0x06054b50, 0);
  fin.writeUInt16LE(Object.keys(archivos).length, 10);
  fin.writeUInt32LE(dir.length, 12);
  fin.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...partes, dir, fin]));
}

describe("lector de xlsx", () => {
  it("lee las hojas con los números tal cual el XML y las celdas vacías en su lugar", () => {
    const hojas = leerXlsx(
      xlsx([
        ["Descripcion", "Cantidad", "Moneda"],
        ["Boleto / 1 / COMPRA / 1 / AAPL / $", 8542.6666666666, "Pesos & más"],
      ]),
    );
    const filas = conEncabezado(hojas.get("movimientos") ?? []);
    expect(filas).toEqual([
      {
        Descripcion: "Boleto / 1 / COMPRA / 1 / AAPL / $",
        Cantidad: "8542.6666666666",
        Moneda: "Pesos & más",
      },
    ]);
  });
});

const fila = (
  Descripcion: string,
  Concertacion: string,
  Moneda: string,
  Importe: string,
  extra: Partial<Record<"Ticker" | "Cantidad" | "Precio", string>> = {},
): FilaBalanz => ({
  Descripcion,
  Concertacion,
  Moneda,
  Importe,
  Ticker: "",
  Cantidad: "0",
  Precio: "-1",
  ...extra,
});

describe("importador de Balanz", () => {
  // Del más nuevo al más viejo, como el export.
  const movimientos: FilaBalanz[] = [
    fila("Comprobante de Pago / 90", "2026-03-10", "Pesos", "-1000"),
    fila("Liquidación de Rescate / 80 / FONDO", "2026-03-05", "Pesos", "52000.5", {
      Ticker: "INSTITU A",
      Cantidad: "-400.123456",
    }),
    fila("Rescate a Balanz", "2026-03-05", "Pesos", "-52000.5", { Ticker: "INSTITUA" }),
    fila("Boleto / 71 / APCOLFUT / 1 / $", "2026-03-02", "Pesos", "100090"),
    fila("Boleto / 70 / APCOLCON / 0 / $", "2026-03-02", "Pesos", "-100000"),
    fila("Dividendo en acciones / SPY", "2026-03-01", "", "0", { Ticker: "SPY", Cantidad: "20" }),
    fila("Dividendo en efectivo / SPY", "2026-02-20", "Dólares C.V. 7000", "0.5"),
    fila("Dividendo en efectivo / SPY", "2026-02-20", "Pesos", "-30.25"),
    fila("Liquidación de Suscripción / 60 / FONDO", "2026-02-10", "Pesos", "-50000", {
      Ticker: "INSTITU A",
      Cantidad: "400.123456",
    }),
    fila("Suscripción desde Balanz", "2026-02-10", "Pesos", "50000", { Ticker: "INSTITUA" }),
    fila("Recibo de Cobro / 51", "2026-02-10", "Pesos", "150000"),
    fila("Boleto / 41 / VENTA / 1 / SPY / usd", "2026-02-01", "Dólares", "49.75", {
      Ticker: "SPY",
      Cantidad: "-2",
      Precio: "25",
    }),
    fila("Boleto / 40 / COMPRA / 1 / SPY / usd", "2026-01-15", "Dólares", "-100.5", {
      Ticker: "SPY",
      Cantidad: "4",
      Precio: "25",
    }),
    fila("Boleto / 40 / COMPRA / 1 / SPY / usd", "2026-01-15", "Pesos", "-300.1", {
      Ticker: "SPY",
      Cantidad: "4",
    }),
    fila("Recibo de Cobro / 50", "2026-01-15", "Dólares", "101"),
  ];

  it("lee cada comprobante y el efectivo cierra con la cuenta corriente", () => {
    const ops = importarBalanz(movimientos, [{ "Num Boleto": "71", Bruto: "100120" }]);
    const por = (ref: string) => ops.find((o) => o.origenRef === ref);
    expect(por("boleto:40")).toMatchObject({
      tipo: "compra",
      activo: "SPY",
      cantidad: "4",
      monto: "100.00",
      moneda: "USD",
      comision: "0.50",
    });
    expect(por("boleto:40:gasto:ARS")).toMatchObject({ tipo: "comision", monto: "300.10" });
    expect(por("boleto:41")).toMatchObject({ tipo: "venta", monto: "50.00", comision: "0.25" });
    expect(por("div:SPY:2026-02-20:USD")).toMatchObject({ tipo: "dividendo", monto: "0.50" });
    expect(por("div:SPY:2026-02-20:ARS:gasto")).toMatchObject({ tipo: "comision", monto: "30.25" });
    expect(por("ratio:SPY:2026-03-01")).toMatchObject({ tipo: "cambio_ratio", cantidad: "20" });
    expect(por("suscripcion:60")).toMatchObject({
      tipo: "compra",
      activo: "INSTITUA",
      cantidad: "400.123456",
      monto: "50000.00",
    });
    expect(por("rescate:80")).toMatchObject({ tipo: "venta", monto: "52000.50" });
    // la caución: el bruto sale de boletos.xlsx, la comisión es la diferencia con el neto
    expect(por("boleto:70")).toMatchObject({
      tipo: "compra",
      activo: "CAUCION",
      cantidad: "100000",
    });
    expect(por("boleto:71")).toMatchObject({
      tipo: "venta",
      cantidad: "100000",
      monto: "100120.00",
      comision: "30.00",
    });
    // los espejos del fondo no se duplican
    expect(ops.filter((o) => o.activo === "INSTITUA")).toHaveLength(2);
    expect(new Set(ops.map((o) => o.origenRef)).size).toBe(ops.length);

    const t = tenencias(ops, { conEfectivo: new Set(["Balanz"]) }).get("Balanz");
    // pesos: 150000 − 300.10 − 30.25 − 50000 − 100000 + 100090 + 52000.50 − 1000
    expect(t?.efectivo.get("ARS")).toBe(15076015n);
    // dólares: 101 − 100.50 + 49.75 + 0.50
    expect(t?.efectivo.get("USD")).toBe(5075n);
    expect(formatCantidad(t?.activos.get("SPY") ?? 0n)).toBe("22");
    expect(t?.activos.get("CAUCION")).toBe(0n);
  });

  it("sin boletos.xlsx, el bruto es cantidad × precio", () => {
    const ops = importarBalanz(movimientos);
    expect(ops.find((o) => o.origenRef === "boleto:71")).toMatchObject({
      monto: "100090.00",
      comision: null,
    });
    expect(ops.find((o) => o.origenRef === "boleto:40")).toMatchObject({ monto: "100.00" });
  });

  it("no adivina lo que no conoce", () => {
    expect(() => importarBalanz([fila("Algo nuevo / 1", "2026-01-01", "Pesos", "5")])).toThrow(
      /no sé leer/,
    );
    expect(() =>
      importarBalanz([
        fila("Boleto / 1 / COMPRA / 1 / ZZZZ / $", "2026-01-01", "Pesos", "-5", {
          Cantidad: "1",
          Precio: "5",
        }),
      ]),
    ).toThrow(/catálogo/);
  });
});

const CSV_NEXO = [
  "Transaction,Type,Input Currency,Input Amount,Output Currency,Output Amount,USD Equivalent,Fee,Fee Currency,Details,Date / Time (UTC)",
  'NXTw1,Withdrawal,USDT,-200.00000000,USDT,199.99000000,$199.80,0.01000000,USDT,"approved / USDT withdrawal",2026-11-03 21:00:00',
  'NXTw0,Withdrawal,BTC,-0.00100000,BTC,0.00100000,"$1,050.00",-,-,"approved / BTC withdrawal",2026-02-01 01:00:00',
  'NXTl1,Locking Term Deposit,USDT,-500.00000000,USDT,500.00000000,$500.00,-,-,"approved / Transfer",2026-01-20 10:00:00',
  'NXTi2,Interest,NEXO,0.10000001,NEXO,0.10000001,$0.12,-,-,"approved / 0.500000 USDT",2026-01-10 06:00:00',
  'NXTe2,Exchange,USDT,-101.00000000,BTC,0.00100000,$100.00,1.00000000,USDT,"approved / Exchange Tether to Bitcoin",2026-01-05 12:00:01',
  'NXTe1,Exchange,USDT,-10.00000000,NEXO,8.00000000,$10.00,-,-,"approved / Exchange Tether to NEXO Token",2026-01-05 12:00:00',
  'NXTc1,Exchange Cashback,NEXO,0.02000000,NEXO,0.02000000,$0.02,-,-,"approved / 0.25 % on top",2026-01-05 12:00:00',
  'NXTt1,Top up Crypto,USDT,1000.00000000,USDT,1000.00000000,$999.50,-,-,"approved / 0xabc",2026-01-05 11:00:00',
].join("\n");

describe("importador de Nexo", () => {
  const filas = leerCsv(CSV_NEXO);

  it("lee el CSV con comillas y pasa las fechas a hora argentina", () => {
    expect(filas).toHaveLength(8);
    expect(filas[1]?.["USD Equivalent"]).toBe("$1,050.00");
    expect(fechaArgentina("2026-11-04 02:00:00")).toBe("2026-11-03");
    expect(fechaArgentina("2026-11-04 03:00:00")).toBe("2026-11-04");
  });

  it("depósitos, intereses en especie, exchanges, pases y retiros", () => {
    const { ops, omitidas } = importarNexo(filas, {
      paseA: (f, fecha) =>
        f["Input Currency"] === "USDT" && fecha >= "2026-11-01" ? "Binance" : null,
    });
    expect(omitidas).toEqual({ "Locking Term Deposit": 1 });
    const por = (ref: string) => ops.find((o) => o.origenRef === ref);
    expect(por("NXTt1")).toMatchObject({
      tipo: "deposito",
      activo: "USDT",
      cantidad: "1000",
      monto: "999.50",
    });
    expect(por("NXTc1")).toMatchObject({ tipo: "interes", activo: "NEXO", cantidad: "0.02" });
    expect(por("NXTe2:venta")).toMatchObject({
      tipo: "venta",
      activo: "USDT",
      cantidad: "101",
      monto: "101.00",
      comision: "1.00",
    });
    expect(por("NXTe2:compra")).toMatchObject({ tipo: "compra", activo: "BTC", monto: "100.00" });
    expect(por("NXTw0")).toMatchObject({ tipo: "retiro", activo: "BTC", monto: "1050.00" });
    expect(por("NXTw1")).toMatchObject({
      tipo: "transferencia",
      plataformaDestino: "Binance",
      cantidad: "200",
      cantidadDestino: "199.99",
      fecha: "2026-11-03",
    });
    // el depósito va antes que el exchange que pagó, aunque el CSV venga al revés
    const orden = ops.map((o) => o.origenRef);
    expect(orden.indexOf("NXTt1")).toBeLessThan(orden.indexOf("NXTe1:venta"));
    // y el motor lo acepta
    const libros = libroDeInversiones(aMotor(ops), { moneda: "USD" });
    expect(formatCantidad(libros.get("BTC")?.cantidad ?? 0n)).toBe("0");
    const t = tenencias(ops, { conEfectivo: new Set() });
    expect(formatCantidad(t.get("Nexo")?.activos.get("USDT") ?? 0n)).toBe("689");
    expect(formatCantidad(t.get("Binance")?.activos.get("USDT") ?? 0n)).toBe("199.99");
  });

  it("un resto de redondeo de Nexo se cubre con un ajuste; más que eso no", () => {
    const csv = [
      "Transaction,Type,Input Currency,Input Amount,Output Currency,Output Amount,USD Equivalent,Fee,Fee Currency,Details,Date / Time (UTC)",
      "NXTb,Exchange,NEXO,-1.00000300,USDT,1.00000000,$1.00,-,-,x,2026-01-02 00:00:00",
      "NXTa,Interest,NEXO,1.00000000,NEXO,1.00000000,$1.00,-,-,x,2026-01-01 06:00:00",
    ].join("\n");
    const { ops } = importarNexo(leerCsv(csv));
    expect(ops.find((o) => o.origenRef === "NXTb:redondeo")).toMatchObject({
      tipo: "interes",
      cantidad: "0.000003",
      monto: "0.00",
    });
    expect(() => libroDeInversiones(aMotor(ops), { moneda: "USD" })).not.toThrow();
    const grande = csv.replace("-1.00000300", "-1.10000000");
    expect(importarNexo(leerCsv(grande)).ops.some((o) => o.origenRef.endsWith(":redondeo"))).toBe(
      false,
    );
  });
});

describe("importador de Binance y lo que falta del sheet", () => {
  const texto = [
    "Spot Order History",
    "Time OrderNo Pair Type¹ Side Order Price Order Amount Time Executed² Average Price Trading total³ Status",
    "2026-11-10 10:00:00 1002 BTCUSDT Limit BUY 50000.00 0.01BTC 2026-11-10 10:00:05 0.01BTC 50000.00 500.0000001USDT FILLED",
    "2026-11-09 10:00:00 1001 BTCUSDT Limit BUY 49000.00 0.01BTC 2026-11-09 10:00:05 0BTC 0 0USDT CANCELED",
  ].join("\n");

  it("cada orden ejecutada es compra del base (neta del 0,1 %) y venta de la cotización", () => {
    const ops = importarBinance(texto);
    expect(ops).toHaveLength(2);
    expect(ops[0]).toMatchObject({
      tipo: "compra",
      activo: "BTC",
      cantidad: "0.00999",
      monto: "499.500000",
      comision: "0.500000",
      moneda: "USDT",
      origenRef: "1002:BTC",
    });
    expect(ops[1]).toMatchObject({ tipo: "venta", activo: "USDT", cantidad: "500.0000001" });
  });

  it("del sheet entra solo la compra que el PDF no tiene", () => {
    const pdf = importarBinance(texto);
    const filas = [
      ["Fecha", "Activo", "Cantidad", "Precio de compra"],
      ["11/11/2026", "BTC", "0,01", "50.000,00"],
      ["3/11/2026", "BTC", "0,002", "60.000,50"],
    ];
    const extra: OperacionNueva[] = importarSheetBinance(filas, pdf);
    expect(extra.map((o) => [o.origen, o.tipo, o.fecha, o.activo, o.cantidad, o.monto])).toEqual([
      ["sheet", "compra", "2026-11-03", "BTC", "0.002", "120.001000"],
      ["sheet", "venta", "2026-11-03", "USDT", "120.001", "120.001000"],
    ]);
  });
});

describe("catálogo", () => {
  it("normaliza los tickers de Balanz y del sheet", () => {
    expect(tickerDelCatalogo("PER3 A")).toBe("PER3A");
    expect(tickerDelCatalogo("GOOG")).toBe("GOOGL");
    expect(tickerDelCatalogo("YPF")).toBe("YPFD");
    expect(() => tickerDelCatalogo("XYZ")).toThrow(RangeError);
  });
});

describe("plazos fijos de Nexo", () => {
  const fila = (
    id: string,
    tipo: string,
    moneda: string,
    monto: string,
    hora: string,
    details = "",
  ) => ({
    Transaction: id,
    Type: tipo,
    "Input Currency": moneda,
    "Input Amount": monto,
    Details: details,
    "Date / Time (UTC)": hora,
  });
  // Como viene el CSV: del más nuevo al más viejo; la renovación cae en el mismo segundo.
  const filas = [
    fila("L2", "Locking Term Deposit", "USDT", "-1000.00000000", "2026-04-01 05:00:00"),
    fila("U1", "Unlocking Term Deposit", "USDT", "1000.00000000", "2026-04-01 05:00:00"),
    fila("I1", "Fixed Term Interest", "NEXO", "40.0", "2026-04-01 05:00:00", "in NEXO"),
    fila("L1", "Locking Term Deposit", "USDT", "-1000.00000000", "2026-01-01 12:00:00"),
  ];

  it("cierra cada bloqueo con su desbloqueo y deja abierto el último", () => {
    const plazos = plazosDeNexo(filas);
    expect(plazos).toHaveLength(2);
    expect(plazos[0]).toMatchObject({
      origenRef: "L1",
      activo: "USDT",
      cantidad: "1000",
      desde: "2026-01-01",
      hasta: "2026-04-01",
      pagaEn: "NEXO",
      tasa: null,
    });
    expect(plazos[1]).toMatchObject({ origenRef: "L2", desde: "2026-04-01", hasta: "2026-06-30" });
  });

  it("lo que el CSV no dice sale de nexo-plazos.csv", () => {
    const datos = datosDePlazos([
      { Desde: "01/04/2026", Hasta: "29/06/2026", Tasa: "11,5%", "Paga en": "NEXO" },
    ]);
    expect(plazosDeNexo(filas, datos)[1]).toMatchObject({
      hasta: "2026-06-29",
      tasa: "0.115000",
      pagaEn: "NEXO",
    });
  });
});
