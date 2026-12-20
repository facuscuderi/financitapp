import { describe, expect, it } from "vitest";
import { money } from "../../src/domain/money";
import { armar, fechaDeSaldar, type Hoja, partesDelSueldo } from "./armar";
import { type CompartidoDeLaHoja, SIN_COMPARTIDO } from "./catalogo";
import { conciliablesDeCarga, conciliar, montoDeFijo } from "./conciliar";
import type { FacturaDeArca } from "./formatos/arca";
import { bloquesDeMeses, COLS_NUEVAS } from "./formatos/bloques";
import { familia } from "./formatos/familia";
import { facturasM } from "./formatos/freelance";
import { type CeldaDePrueba, grilla } from "./grilla";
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
function hojaDePrueba(
  freelanceSep: [string, number] = ["Freelance otro", 50],
  sueldoNov: readonly [string, CeldaDePrueba] = [
    "Sueldo MODO + Bono",
    [2000, { formula: "=1500+300+200" }],
  ],
): Hoja {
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
        ingresos: [["Sueldo Artear", 1000], freelanceSep],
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
          ["Muebles 1/2", 30],
          ["Vivir solo 🏡", 200],
        ],
      },
      {
        encabezado: "Noviembre 2023",
        ingresos: [sueldoNov],
        items: [
          [bi("Spotify"), 120],
          ["Muebles 2/2", 70],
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
    arca: [],
    avisos: [],
  };
}

const opciones = {
  hasta: "2023-11",
  fechaMigracion: "2023-12-01",
  compartido: SIN_COMPARTIDO,
} as const;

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

  it("el sueldo de MODO escrito como suma se separa en sueldo, saldo de la app y bono", () => {
    expect(fijo("Sueldo MODO")?.montos).toEqual([{ mes: "2023-11", monto: "1500.00" }]);
    expect(fijo("Saldo app MODO")).toMatchObject({
      tipo: "ingreso",
      desde: "2023-11",
      meses: null,
      montos: [{ mes: "2023-11", monto: "300.00" }],
    });
    const bono = carga.movimientos.filter((m) => m.descripcion === "Bono MODO");
    expect(bono.map((m) => [m.tipo, m.mesImpacto, m.monto])).toEqual([
      ["ingreso", "2023-11", "200.00"],
    ]);
  });

  it("de la suma salen el SAC (el último término) y el saldo de la app (los del medio)", () => {
    expect(
      partesDelSueldo({ descripcion: "Sueldo MODO + SAC", formula: "=3027058+270000+1630552" }),
    ).toEqual({
      sueldo: 302705800n,
      saldoApp: 27000000n,
      sac: 163055200n,
      bono: 0n,
    });
    expect(
      partesDelSueldo({ descripcion: "Sueldo MODO", formula: "=3027058+270000" }),
    ).toMatchObject({
      sueldo: 302705800n,
      saldoApp: 27000000n,
    });
    expect(partesDelSueldo({ descripcion: "Sueldo MODO + SAC" })).toBeNull();
    expect(partesDelSueldo({ descripcion: "Sueldo MODO", formula: "=SUM(C3:C4)" })).toBeNull();
  });

  it("los datos del sueldo que no están en la hoja: el SAC de una celda sin fórmula y el día del bono", () => {
    const sinFormula = armar(hojaDePrueba(undefined, ["Sueldo MODO + SAC", 2000]), {
      ...opciones,
      correccionesDeSueldo: { "2023-11": { sac: 40000n, motivo: "SAC de prueba" } },
    });
    const de = (d: string) => sinFormula.fijos.find((f) => f.descripcion === d);
    expect(de("Sueldo MODO")?.montos).toEqual([{ mes: "2023-11", monto: "1600.00" }]);
    // Noviembre no es mes de SAC: va suelto, no en el fijo de julio y diciembre.
    expect(de("SAC MODO")).toBeUndefined();
    const sac = sinFormula.movimientos.filter((m) => m.descripcion === "SAC MODO");
    expect(sac.map((m) => [m.tipo, m.mesImpacto, m.monto])).toEqual([
      ["ingreso", "2023-11", "400.00"],
    ]);
    const conFecha = armar(hojaDePrueba(), {
      ...opciones,
      correccionesDeSueldo: { "2023-11": { fechaDelBono: "2023-11-18", motivo: "cobrado el 18" } },
    });
    expect(conFecha.movimientos.find((m) => m.descripcion === "Bono MODO")).toMatchObject({
      fecha: "2023-11-18",
      mesImpacto: "2023-11",
    });
  });

  it("un fijo con meses solo cuenta en esos meses", () => {
    const sac = {
      tipo: "ingreso" as const,
      desde: "2026-12" as const,
      hasta: null,
      meses: [7, 12],
      reparto: "mio" as const,
      repartoCon: [],
      pagadoPor: null,
      montos: [{ mes: "2026-12" as const, monto: "100.00", soloEseMes: false }],
    };
    expect(["2026-12", "2027-01", "2027-07"].map((m) => montoDeFijo(sac, m))).toEqual([
      "100.00",
      null,
      "100.00",
    ]);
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

  it("un mes en que el fijo trae un extra adentro: el fijo queda con su monto y el resto es un único", () => {
    const extra = {
      clave: "alquiler",
      mes: "2023-09",
      centavos: 10000n,
      descripcion: "Renovación del alquiler",
      nota: "Depósito y honorarios.",
    };
    const otra = armar(hojaDePrueba(), { ...opciones, extrasDeFijo: [extra] });
    const alquiler = otra.fijos.find((f) => f.descripcion === "Alquiler");
    expect(alquiler?.montos).toEqual([
      { mes: "2023-08", monto: "150.00" },
      { mes: "2023-09", monto: "100.00" },
      { mes: "2023-10", monto: "150.00" },
    ]);
    const renovacion = otra.movimientos.filter((m) => m.descripcion === "Renovación del alquiler");
    expect(renovacion.map((m) => [m.tipo, m.mesImpacto, m.monto, m.nota])).toEqual([
      ["gasto", "2023-09", "50.00", "Depósito y honorarios."],
    ]);
    const filas = conciliar(conciliablesDeCarga(otra), otra.totales, opciones.hasta);
    const base = conciliar(conciliablesDeCarga(carga), carga.totales, opciones.hasta);
    expect(filas.map((f) => f.difGasto)).toEqual(base.map((f) => f.difGasto));
  });

  it("los muebles no son cuotas: cada pago es un gasto del mes con su monto", () => {
    expect(carga.planes.some((p) => p.descripcion === "Muebles")).toBe(false);
    const pagos = carga.movimientos.filter((m) => m.descripcion.startsWith("Muebles"));
    expect(pagos.map((m) => [m.descripcion, m.mesImpacto, m.monto])).toEqual([
      ["Muebles (pago 1 de 2)", "2023-10", "30.00"],
      ["Muebles (pago 2 de 2)", "2023-11", "70.00"],
    ]);
  });

  it("un monto en negativo no es un ingreso: no se migra y queda anotada la diferencia", () => {
    expect(carga.movimientos.find((m) => m.descripcion === "Devolución")).toBeUndefined();
    expect(
      carga.movimientos.filter((m) => m.tipo === "ingreso" && m.descripcion !== "Bono MODO"),
    ).toEqual(carga.movimientos.filter((m) => m.descripcion === "Freelance sin factura"));
    expect(carga.diferencias.filter((d) => d.mes === "2023-08")).toEqual([
      expect.objectContaining({ tipo: "gasto", monto: "20.00" }),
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
        tipo: "C",
        monto: "300.00",
        moneda: "ARS",
        impuestos: "9.00",
        tipoCambio: null,
        descripcion: null,
        razonSocial: null,
        cuit: null,
      },
    ]);
    const sinFactura = carga.movimientos.filter((m) => m.descripcion === "Freelance sin factura");
    expect(sinFactura.map((m) => [m.mesImpacto, m.monto])).toEqual([["2023-09", "50.00"]]);
  });

  it("lo que queda por saldar con cada persona es el pago que lo salda, en el mes que dice la hoja", () => {
    expect(carga.personas.map((p) => p.ref)).toEqual([
      "persona:agustina",
      "persona:yami",
      "persona:agos",
    ]);
    expect(carga.pagos.map((p) => [p.personaRef, p.sentido, p.monto, p.fecha])).toEqual([
      // Agus: le debés 100 (se lo pasás en enero). Agos: te debe 50 (te lo pasa en enero).
      ["persona:agustina", "le_pase", "100.00", "2024-01-01"],
      ["persona:agos", "me_paso", "50.00", "2024-01-01"],
    ]);
    expect(fechaDeSaldar("Enero", "2026-12-20")).toBe("2027-01-01");
    expect(fechaDeSaldar("Diciembre", "2026-12-20")).toBe("2026-12-01");
    expect(fechaDeSaldar("Enerro", "2026-12-20")).toBeNull();
  });

  describe("lo compartido que arma lo que queda por saldar", () => {
    // La hoja de prueba: le debés 100 a Agus y Agos te debe 50, a saldar en enero 2024.
    const compartido: CompartidoDeLaHoja = {
      planes: [
        {
          descripcion: "celular",
          primerMes: "2023-08",
          cuota: 12_000n,
          pagadoPor: null,
          reparto: "mitad",
          con: ["agos"],
        },
      ],
      planesNuevos: [
        {
          descripcion: "Sillón",
          primerMes: "2023-11",
          cantidad: 2,
          cuota: 2_000n,
          pagadoPor: "agos",
          reparto: "mitad",
          con: ["agos"],
        },
        {
          descripcion: "Regalo",
          primerMes: "2023-12",
          cantidad: 2,
          cuota: 1_000n,
          pagadoPor: null,
          reparto: "otro",
          con: ["agos"],
          medioId: "tarjeta-1",
        },
      ],
      fijos: [
        {
          descripcion: "spotify",
          desde: "2023-11",
          monto: 10_000n,
          pagadoPor: "agustina",
          reparto: "mio",
          con: [],
        },
      ],
      movimientos: [
        {
          descripcion: "Coto",
          mes: "2024-01",
          // Agos te debe 50 en enero: la mitad del Coto (40) y la cuota 2/2 del regalo (10).
          monto: 8_000n,
          pagadoPor: null,
          reparto: "mitad",
          con: ["agos"],
        },
      ],
    };
    const c = armar(hojaDePrueba(), { ...opciones, compartido });

    it("cada cosa va con quién pagó y su reparto", () => {
      expect(c.planes.find((p) => p.descripcion === "Celular")).toMatchObject({
        total: "360.00",
        pagadoPor: null,
        reparto: "mitad",
        repartoCon: ["persona:agos"],
      });
      expect(c.planes.find((p) => p.descripcion === "Sillón")).toMatchObject({
        ref: "compartido:sillon:2023-11",
        total: "40.00",
        pagadoPor: "persona:agos",
      });
      expect(
        c.planes.find((p) => p.descripcion === "Regalo" && p.primerMes === "2023-12"),
      ).toMatchObject({
        medioId: "tarjeta-1",
        reparto: "otro",
      });
      expect(c.planes.find((p) => p.descripcion === "Sillón")?.medioId).toBeUndefined();
      const spotify = c.fijos.filter((f) => f.descripcion === "Spotify");
      expect(
        spotify.map((f) => [f.ref, f.desde, f.hasta, f.pagadoPor ?? null, f.montos.at(-1)?.monto]),
      ).toEqual([
        ["fijo:spotify:2023-08", "2023-08", "2023-10", null, "120.00"],
        ["compartido:spotify:2023-11", "2023-11", null, "persona:agustina", "100.00"],
      ]);
      expect(
        c.movimientos.find((m) => m.descripcion === "Coto" && m.mesImpacto === "2024-01"),
      ).toMatchObject({
        monto: "80.00",
        reparto: "mitad",
      });
    });

    it("tu parte que la hoja no tenía queda anotada como diferencia", () => {
      expect(
        c.diferencias
          .filter((d) => d.mes === "2023-11" && /Sillón|Spotify/.test(d.motivo))
          .map((d) => d.monto),
      ).toEqual(["10.00", "-20.00"]);
    });

    it("lo de antes del mes a saldar va como ya saldado y lo del mes da lo de la hoja", () => {
      // Agos: celular 60 × 3 − sillón 10 × 2 + regalo 10 de diciembre. Agus: Spotify de noviembre y diciembre.
      expect(
        c.pagos
          .filter((p) => p.ref.startsWith("saldado-antes"))
          .map((p) => [p.ref, p.sentido, p.monto]),
      ).toEqual([
        ["saldado-antes:agustina", "le_pase", "200.00"],
        ["saldado-antes:agos", "me_paso", "170.00"],
      ]);
      expect(c.avisos.filter((a) => a.includes("la hoja dice"))).toEqual([]);
      const mal = armar(hojaDePrueba(), {
        ...opciones,
        compartido: {
          ...compartido,
          movimientos: compartido.movimientos.map((m) => ({ ...m, monto: 6_000n })),
        },
      });
      expect(mal.avisos.filter((a) => a.includes("la hoja dice"))).toEqual([
        expect.stringContaining("con Agos en 2024-01 da $ 40,00 y la hoja dice $ 50,00"),
      ]);
    });

    it("entre varios: lo pagó otra persona y tu parte es un tercio (el regalo de mamá)", () => {
      // la hoja tenía tu tercio del celular (120 por mes): el plan va por el total, 3 × 360
      const v = armar(hojaDePrueba(), {
        ...opciones,
        compartido: {
          planes: [
            {
              descripcion: "celular",
              primerMes: "2023-08",
              cuota: 36_000n,
              pagadoPor: "agustina",
              reparto: "varios",
              con: ["yami"],
            },
          ],
          planesNuevos: [],
          fijos: [],
          movimientos: [],
        },
      });
      expect(v.planes.find((p) => p.descripcion === "Celular")).toMatchObject({
        total: "1080.00",
        pagadoPor: "persona:agustina",
        reparto: "varios",
        repartoCon: ["persona:yami"],
      });
      // le debés a Agustina tu tercio de cada cuota, y nada a Yami
      expect(v.pagos.filter((p) => p.ref.startsWith("saldado-antes")).map((p) => p.ref)).toEqual([
        "saldado-antes:agustina",
      ]);
      expect(v.diferencias.filter((d) => /Celular/i.test(d.motivo))).toEqual([]);
    });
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
      ingresoApp: "1291.00",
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
    meses: null,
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

describe("armar con las facturas de ARCA", () => {
  const arca = (
    f: Partial<FacturaDeArca> & Pick<FacturaDeArca, "tipo" | "numero" | "fecha" | "monto">,
  ) =>
    ({
      puntoDeVenta: f.tipo === "E" ? 100 : 1,
      cuitReceptor: null,
      receptor: null,
      descripcion: "Diseño",
      moneda: f.tipo === "E" ? "USD" : "ARS",
      tipoDeCambioArca: null,
      fechaDePago: null,
      origen: `${f.tipo}${f.numero}.txt`,
      ...f,
    }) as FacturaDeArca;
  const hoja: Hoja = {
    ...hojaDePrueba(["Freelance Tienda", 973]),
    facturasM: facturasM(
      grilla([
        ["Fecha", "Cliente", "Importe", "IIBB", "Pago total", "Cobro neto"],
        ["26/08/2023", "Brand", 300, 9, null, 291],
        ["05/09/2023", "Tienda", 973, 0, null, 973],
      ]),
    ).datos,
    arca: [
      arca({
        tipo: "C",
        numero: 7,
        fecha: "2023-08-26",
        monto: 30000n,
        receptor: "BRAND SA",
        cuitReceptor: "30711111119",
      }),
      arca({
        tipo: "E",
        numero: 3,
        fecha: "2023-09-04",
        monto: 100n,
        receptor: "ACME LLC",
        tipoDeCambioArca: "950.5",
        fechaDePago: "2023-09-05",
      }),
      arca({ tipo: "C", numero: 8, fecha: "2023-10-10", monto: 10000n }),
    ],
  };
  const carga = armar(hoja, opciones);
  const factura = (tipo: string, numero: number) =>
    carga.facturas.find((f) => f.tipo === tipo && f.numero === numero);

  it("cada factura de ARCA toma de la hoja el cliente y el IIBB, con su número y razón social reales", () => {
    expect(factura("C", 7)).toMatchObject({
      clienteRef: "cliente:brand",
      fecha: "2023-08-26",
      fechaCobro: "2023-08-26",
      monto: "300.00",
      impuestos: "9.00",
      razonSocial: "BRAND SA",
      cuit: "30711111119",
    });
  });

  it("una E va en dólares, al dólar con que la hoja la contó en pesos", () => {
    expect(factura("E", 3)).toMatchObject({
      clienteRef: "cliente:tienda",
      monto: "1.00",
      moneda: "USD",
      tipoCambio: "973",
      fechaCobro: "2023-09-05",
      razonSocial: "ACME LLC",
    });
    expect(carga.avisos.some((a) => a.includes("ARCA informa $ 950.5"))).toBe(true);
  });

  it("una factura que la hoja no tenía va con la tasa de IIBB del mes y se avisa", () => {
    expect(factura("C", 8)).toMatchObject({
      fechaCobro: "2023-10-10",
      monto: "100.00",
      impuestos: "3.00",
    });
    expect(carga.avisos.some((a) => a.startsWith("Factura C 8 (C8.txt)"))).toBe(true);
  });

  it("los meses siguen cerrando contra la hoja", () => {
    expect(carga.movimientos.filter((m) => m.descripcion === "Freelance sin factura")).toEqual([]);
    const filas = conciliar(conciliablesDeCarga(carga), carga.totales, opciones.hasta);
    const c = (s: string | null) => (s === null ? 0n : money(s, "ARS").amount);
    for (const f of filas) {
      const conocida = carga.diferencias
        .filter((d) => d.mes === f.mes && d.tipo === "ingreso")
        .reduce((s, d) => s + c(d.monto), 0n);
      expect([f.mes, c(f.difIngreso) - conocida]).toEqual([f.mes, 0n]);
    }
  });
});
