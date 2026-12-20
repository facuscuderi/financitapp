import { describe, expect, it } from "vitest";
import { money } from "../../src/domain/money";
import { armar, type Hoja } from "./armar";
import { conciliablesDeCarga, conciliar, montoDeFijo } from "./conciliar";
import { bloquesDeMeses, COLS_NUEVAS } from "./formatos/bloques";
import { familia } from "./formatos/familia";
import { facturasM } from "./formatos/freelance";
import { grilla } from "./grilla";
import { bi, hojaAncha, type MesDePrueba } from "./hoja-de-prueba";

const ancha = (solapa: string, meses: readonly MesDePrueba[]) =>
  bloquesDeMeses(hojaAncha(meses), { solapa, cols: COLS_NUEVAS }).datos;

const vivirSolo = (encabezado: string): MesDePrueba => ({
  encabezado,
  items: [
    [bi("Alquiler"), 150],
    ["Fijos Daily", 50],
  ],
});

const daily = (encabezado: string): MesDePrueba => ({
  encabezado,
  items: [
    ["Verdulería", 20],
    ["Café A", 15],
    ["Kiosco", 15],
  ],
});

/** Cuatro meses de una hoja inventada que pasa por todas las reglas. */
function hojaDePrueba(): Hoja {
  return {
    osceara: [],
    brandformance: ancha("Brandformance", [
      { encabezado: "Julio 2023", ingresos: [["Sueldo", 900]], items: [["Cena", 10]] },
      { encabezado: "Agosto 2023", ingresos: [["Sueldo", 900]], items: [["Cena", 99]] },
    ]),
    gastoGlobal: ancha("Gasto global", [
      {
        encabezado: "Agosto 2023",
        ingresos: [
          ["Sueldo Artear", 1000],
          ["Freelance Brand", 291],
        ],
        items: [
          [bi("Spotify"), 100],
          ["Celular 1/3", 60],
          ["Cena", 30],
          ["Vivir solo 🏡", 200],
          ["Devolución", -20],
        ],
      },
      {
        encabezado: "Septiembre 2023",
        ingresos: [
          ["Sueldo Artear", 1000],
          ["Freelance otro", 50],
        ],
        items: [
          [bi("Spotify"), 100],
          ["Celular 2/3", 60],
          ["Regalo 1/4", 40],
          ["Vivir solo 🏡", 200],
        ],
      },
      {
        encabezado: "Octubre 2023",
        ingresos: [["Sueldo Artear", 1200]],
        items: [
          [bi("Spotify"), 120],
          ["Celular 3/3", 60],
          ["Vivir solo 🏡", 200],
        ],
      },
      {
        encabezado: "Noviembre 2023",
        ingresos: [["Sueldo MODO", 2000]],
        items: [
          [bi("Spotify"), 120],
          ["Vivir solo 🏡", 200],
        ],
      },
    ]),
    vivirSolo: ancha("Vivir solo", [
      vivirSolo("Agosto 2023"),
      vivirSolo("Septiembre 2023"),
      vivirSolo("Octubre 2023"),
      vivirSolo("Noviembre 2023"),
    ]),
    daily: ancha("Daily track", [
      daily("Agosto 2023"),
      daily("Septiembre 2023"),
      daily("Octubre 2023"),
      daily("Noviembre 2023"),
    ]),
    facturasM: facturasM(
      grilla([
        ["Fecha", "Cliente", "Importe", "IIBB", "Pago total", "Cobro neto"],
        ["26/08/2023", "Brand", 300, 9, null, 291],
      ]),
    ).datos,
    freelance: { facturas: [], cobros: [] },
    familia: familia(
      grilla([
        ["Persona", "Deuda", "Importe", "A favor", "Importe", "Total", "Mes"],
        ["Agus", "Netflix", 100, null, null, -100, "Enero"],
        ["Agos", "Coto", 50, null, null, 50, "Enero"],
        ["Yami", null, null, null, null, 0, "Enero"],
      ]),
    ).datos,
    grafico: [],
    avisos: [],
  };
}

const opciones = { hasta: "2023-11", fechaMigracion: "2023-12-01" } as const;

describe("armar", () => {
  const carga = armar(hojaDePrueba(), opciones);
  const fijo = (descripcion: string) => carga.fijos.find((f) => f.descripcion === descripcion);

  it("los recurrentes son fijos con un monto cada vez que cambia", () => {
    expect(fijo("Spotify")).toMatchObject({
      ref: "fijo:spotify:2023-08",
      tipo: "gasto",
      grupo: "suscripciones",
      desde: "2023-08",
      hasta: null,
      montos: [
        { mes: "2023-08", monto: "100.00" },
        { mes: "2023-10", monto: "120.00" },
      ],
    });
    expect(fijo("Alquiler")).toMatchObject({ grupo: "alquiler_expensas", hasta: null });
  });

  it("el sueldo es un fijo de ingreso por empresa", () => {
    expect(fijo("Sueldo Artear")).toMatchObject({
      tipo: "ingreso",
      grupo: null,
      desde: "2023-08",
      hasta: "2023-10",
      montos: [
        { mes: "2023-08", monto: "1000.00" },
        { mes: "2023-10", monto: "1200.00" },
      ],
    });
    expect(fijo("Sueldo MODO")).toMatchObject({ desde: "2023-11", hasta: null });
  });

  it("Brandformance cede el mes que ya está en Gasto global", () => {
    expect(fijo("Sueldo Brandformance")).toMatchObject({ desde: "2023-07", hasta: "2023-07" });
    expect(carga.movimientos.filter((m) => m.descripcion === "Cena").map((m) => m.monto)).toEqual([
      "10.00",
      "30.00",
    ]);
    expect(carga.avisos.some((a) => a.startsWith("Brandformance 2023-08"))).toBe(true);
  });

  it("las cuotas son un plan; una cantidad inválida va como únicos", () => {
    expect(carga.planes).toEqual([
      {
        ref: "cuotas:celular:3:2023-08",
        descripcion: "Celular",
        fechaCompra: "2023-07-01",
        total: "180.00",
        cantidad: 3,
        primerMes: "2023-08",
        nota: null,
      },
    ]);
    expect(carga.movimientos.find((m) => m.descripcion === "Regalo 1/4")).toMatchObject({
      tipo: "gasto",
      monto: "40.00",
      mesImpacto: "2023-09",
    });
  });

  it("un monto en negativo es un ingreso, con la diferencia anotada", () => {
    expect(carga.movimientos.find((m) => m.descripcion === "Devolución")).toMatchObject({
      tipo: "ingreso",
      monto: "20.00",
      fecha: "2023-08-01",
    });
    expect(carga.diferencias.filter((d) => d.mes === "2023-08")).toEqual([
      expect.objectContaining({ tipo: "gasto", monto: "20.00" }),
      expect.objectContaining({ tipo: "ingreso", monto: "20.00" }),
    ]);
  });

  it("el Daily con «A» es a medias con Agos y el total es el doble", () => {
    const dailies = carga.movimientos.filter((m) => m.esDaily && m.mesImpacto === "2023-08");
    expect(dailies.map((m) => [m.descripcion, m.monto, m.reparto, m.repartoCon])).toEqual([
      ["Verdulería", "20.00", "mio", []],
      ["Café", "30.00", "mitad", ["persona:agos"]],
      ["Kiosco", "15.00", "mio", []],
    ]);
  });

  it("factura C con su IIBB; lo que no tiene factura es un ingreso suelto", () => {
    expect(carga.clientes).toEqual([{ ref: "cliente:brand", nombre: "Brand" }]);
    expect(carga.facturas).toEqual([
      {
        ref: "factura:2023-08:brand:0",
        clienteRef: "cliente:brand",
        numero: 1,
        fecha: "2023-08-26",
        fechaCobro: "2023-08-26",
        monto: "300.00",
        impuestos: "9.00",
      },
    ]);
    const sinFactura = carga.movimientos.filter((m) => m.descripcion === "Freelance sin factura");
    expect(sinFactura.map((m) => [m.mesImpacto, m.monto])).toEqual([["2023-09", "50.00"]]);
  });

  it("el saldo de cada cuenta compartida es un pago al migrar", () => {
    expect(carga.personas.map((p) => p.ref)).toEqual([
      "persona:agustina",
      "persona:yami",
      "persona:agos",
    ]);
    expect(carga.pagos.map((p) => [p.personaRef, p.sentido, p.monto, p.fecha])).toEqual([
      ["persona:agustina", "me_paso", "100.00", "2023-12-01"],
      ["persona:agos", "le_pase", "50.00", "2023-12-01"],
    ]);
  });

  it("cada mes cierra contra la hoja salvo las diferencias conocidas", () => {
    const filas = conciliar(conciliablesDeCarga(carga), carga.totales, opciones.hasta);
    expect(filas.map((f) => f.mes)).toEqual([
      "2023-07",
      "2023-08",
      "2023-09",
      "2023-10",
      "2023-11",
    ]);
    const c = (s: string | null) => (s === null ? 0n : money(s, "ARS").amount);
    for (const f of filas) {
      const conocida = (tipo: "gasto" | "ingreso") =>
        carga.diferencias
          .filter((d) => d.mes === f.mes && d.tipo === tipo)
          .reduce((s, d) => s + c(d.monto), 0n);
      expect([f.mes, c(f.difGasto) - conocida("gasto")]).toEqual([f.mes, 0n]);
      expect([f.mes, c(f.difIngreso) - conocida("ingreso")]).toEqual([f.mes, 0n]);
    }
    expect(filas[1]).toMatchObject({
      gastoHoja: "370.00",
      gastoApp: "390.00",
      ingresoApp: "1311.00",
    });
  });

  it("es determinístico: dos corridas dan los mismos refs", () => {
    const otra = armar(hojaDePrueba(), opciones);
    expect(otra.movimientos.map((m) => m.ref)).toEqual(carga.movimientos.map((m) => m.ref));
    expect(new Set(carga.movimientos.map((m) => m.ref)).size).toBe(carga.movimientos.length);
  });

  it("los meses posteriores a `hasta` no son montos de fijos", () => {
    const corta = armar(hojaDePrueba(), { ...opciones, hasta: "2023-09" });
    expect(corta.fijos.find((f) => f.descripcion === "Spotify")).toMatchObject({
      hasta: null,
      montos: [{ mes: "2023-08", monto: "100.00" }],
    });
    expect(corta.fijos.some((f) => f.descripcion === "Sueldo MODO")).toBe(false);
    expect(corta.avisos.some((a) => a.includes("posteriores a 2023-09"))).toBe(true);
  });
});

describe("montoDeFijo", () => {
  const base = {
    tipo: "gasto" as const,
    desde: "2024-01" as const,
    hasta: "2024-06" as const,
    reparto: "mio" as const,
    repartoCon: [],
    pagadoPor: null,
    montos: [
      { mes: "2024-01" as const, monto: "100.00", soloEseMes: false },
      { mes: "2024-04" as const, monto: "150.00", soloEseMes: false },
      { mes: "2024-05" as const, monto: "500.00", soloEseMes: true },
    ],
  };

  it("rige el último monto, salvo el de solo ese mes", () => {
    expect(montoDeFijo(base, "2024-03")).toBe("100.00");
    expect(montoDeFijo(base, "2024-04")).toBe("150.00");
    expect(montoDeFijo(base, "2024-05")).toBe("500.00");
    expect(montoDeFijo(base, "2024-06")).toBe("150.00");
  });

  it("fuera de su período no corre", () => {
    expect(montoDeFijo(base, "2023-12")).toBeNull();
    expect(montoDeFijo(base, "2024-07")).toBeNull();
  });
});
