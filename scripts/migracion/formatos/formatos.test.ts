import { describe, expect, it } from "vitest";
import { grilla } from "../grilla";
import { bi, hojaAncha } from "../hoja-de-prueba";
import { bloquesDeMeses, rangoDeSuma } from "./bloques";
import { familia } from "./familia";
import { facturasM, freelance } from "./freelance";
import { graficoGlobal, osceara } from "./viejos";

const leer = (g: ReturnType<typeof hojaAncha>) =>
  bloquesDeMeses(g, { solapa: "Gasto global", cols: [1, 4, 7, 10, 13] });

describe("rangoDeSuma", () => {
  it("lee las filas de un SUM", () => {
    expect(rangoDeSuma("=SUM(C7:C38)")).toEqual({ desde: 6, hasta: 37 });
    expect(rangoDeSuma("=sum($C$7:$C$9)")).toEqual({ desde: 6, hasta: 8 });
    expect(rangoDeSuma("=C7+C8")).toBeNull();
    expect(rangoDeSuma(undefined)).toBeNull();
  });
});

describe("bloquesDeMeses", () => {
  it("separa ingresos, total y conceptos de cada mes", () => {
    const { datos, avisos } = leer(
      hojaAncha([
        {
          encabezado: "Agosto 2023",
          ingresos: [
            ["Sueldo", 1000],
            ["Freelance TM", 300],
          ],
          items: [
            [bi("Spotify"), 100],
            ["Cena", 30],
            [bi("Seguro auto"), "-"],
          ],
        },
        { encabezado: "Septiembre 2023", items: [["Cena", 40]] },
      ]),
    );
    expect(avisos).toEqual([]);
    const [agosto, septiembre] = datos;
    expect(agosto?.mes).toBe("2023-08");
    expect(agosto?.ingresos.map((l) => [l.descripcion, l.centavos])).toEqual([
      ["Sueldo", 100000n],
      ["Freelance TM", 30000n],
    ]);
    expect(agosto?.total).toBe(13000n);
    expect(agosto?.totalOrigen).toBe("Gasto global!C4");
    expect(
      agosto?.lineas.map((l) => [l.descripcion, l.centavos, l.recurrente, l.sinMonto]),
    ).toEqual([
      ["Spotify", 10000n, true, false],
      ["Cena", 3000n, false, false],
      ["Seguro auto", 0n, true, true],
    ]);
    expect(septiembre?.lineas).toHaveLength(1);
    expect(septiembre?.lineas[0]?.origen).toBe("Gasto global!F6");
  });

  it("marca lo que queda fuera del SUM", () => {
    const { datos } = leer(
      hojaAncha([
        { encabezado: "Agosto 2023", items: [["Cena", 30]], fueraDelTotal: [["Remeras 1/6", 50]] },
      ]),
    );
    expect(datos[0]?.lineas.map((l) => [l.descripcion, l.enTotal])).toEqual([
      ["Cena", true],
      ["Remeras 1/6", false],
    ]);
  });

  it("corrige un encabezado que no sigue al mes anterior", () => {
    const { datos, avisos } = leer(
      hojaAncha([
        { encabezado: "Diciembre 2025", items: [] },
        { encabezado: "Enero 2025", items: [] },
      ]),
    );
    expect(datos.map((b) => b.mes)).toEqual(["2025-12", "2026-01"]);
    expect(avisos).toHaveLength(1);
    expect(avisos[0]).toContain("lo tomo como 2026-01");
  });

  it("avisa de montos sin concepto y de textos que no son montos", () => {
    const { datos, avisos } = leer(
      hojaAncha([
        {
          encabezado: "Agosto 2023",
          items: [
            [null, 30],
            ["Cena", "mucho"],
          ],
        },
      ]),
    );
    expect(datos[0]?.lineas.map((l) => [l.descripcion, l.centavos])).toEqual([["Cena", 0n]]);
    expect(avisos).toHaveLength(2);
  });
});

describe("osceara", () => {
  it("arma un bloque por mes con el sueldo y el total de abajo", () => {
    const g = grilla([
      ["2019", "Noviembre", 1000, 50, "Spotify", null, "2019", "Diciembre", 1100, 70, "Cena"],
      ["2019", "Noviembre", null, 30, "Cena", null, "2019", "Diciembre", null, 10, "Kiosco"],
      [null, null, "resto", 80, null, null, "2019", "Diciembre", null, 5, "Taxi"],
    ]);
    const { datos, avisos } = osceara(g);
    expect(avisos).toEqual([]);
    expect(datos.map((b) => b.mes)).toEqual(["2019-11", "2019-12"]);
    const [nov, dic] = datos;
    expect(nov?.ingresos[0]?.centavos).toBe(100000n);
    expect(nov?.lineas.map((l) => l.descripcion)).toEqual(["Spotify", "Cena"]);
    expect(nov?.total).toBe(8000n);
    // Diciembre no tiene fila de total: la conciliación usa el gráfico global.
    expect(dic?.total).toBeNull();
    expect(dic?.lineas).toHaveLength(3);
  });

  it("avisa si falta un mes", () => {
    const g = grilla([
      ["2019", "Noviembre", 1000, 50, "Spotify"],
      ["2020", "Enero", 1000, 50, "Spotify"],
    ]);
    expect(osceara(g).avisos[0]).toContain("falta algún mes");
  });
});

describe("graficoGlobal", () => {
  it("lee ingreso y gasto por mes y corrige el año mal escrito", () => {
    const g = grilla([
      ["Año", "Mes", "Cierre", "USD", "Ingreso", "Gasto", "Fuente"],
      ["2019", "NOV", null, null, 1000, 80, "Osceara"],
      ["2019", "DIC", null, null, 1100, 85, "Osceara"],
      ["2019", "ENE", null, null, 1100, 90, "Osceara"],
    ]);
    const { datos, avisos } = graficoGlobal(g);
    expect(datos.map((r) => [r.mes, r.ingreso, r.gasto])).toEqual([
      ["2019-11", 100000n, 8000n],
      ["2019-12", 110000n, 8500n],
      ["2020-01", 110000n, 9000n],
    ]);
    expect(avisos).toHaveLength(1);
  });
});

describe("freelance", () => {
  it("lee el neto del mes y cada factura con su impuesto", () => {
    const g = grilla([
      [null, "Junio 2025", null, null, null, "Julio 2025"],
      [null, "Cobro NETO", 970, null, null, "Cobro NETO", 0],
      [null, "Cliente", "Facturado", "IIBB", null, "Cliente", "Facturado"],
      [null, "Fantasy AR", 600, 18, null, "Fantasy AR", 0],
      [null, "TM", 400, 12],
    ]);
    const { datos } = freelance(g);
    expect(datos.cobros.map((c) => [c.mes, c.neto])).toEqual([
      ["2025-06", 97000n],
      ["2025-07", 0n],
    ]);
    expect(
      datos.facturas.map((f) => [f.mesCobro, f.cliente, f.monto, f.impuesto, f.fecha]),
    ).toEqual([
      ["2025-06", "Fantasy AR", 60000n, 1800n, null],
      ["2025-06", "TM", 40000n, 1200n, null],
    ]);
  });
});

describe("facturasM", () => {
  it("agrupa por cobro con el mes de la factura más nueva", () => {
    const g = grilla([
      ["Fecha", "Cliente", "Importe", "IIBB", "Pago total", "Cobro neto"],
      ["26/08/2023", "Brand", 300, 9, null, 388],
      ["02/09/2023", "P2P", 100, 3],
      [],
      ["05/10/0205", "Brand", 200, 6, null, 194],
    ]);
    const { datos, avisos } = facturasM(g);
    expect(
      datos.facturas.map((f) => [f.mesCobro, f.fecha, f.cliente, f.monto, f.impuesto]),
    ).toEqual([
      ["2023-09", "2023-08-26", "Brand", 30000n, 900n],
      ["2023-09", "2023-09-02", "P2P", 10000n, 300n],
      ["2023-10", "2023-10-05", "Brand", 20000n, 600n],
    ]);
    expect(datos.cobros.map((c) => [c.mes, c.neto])).toEqual([
      ["2023-09", 38800n],
      ["2023-10", 19400n],
    ]);
    expect(avisos).toEqual([expect.stringContaining("la tomo como 2023-10-05")]);
  });
});

describe("familia", () => {
  it("toma el total de cada persona como su saldo", () => {
    const g = grilla([
      ["Persona", "Deuda", "Importe", "A favor", "Importe", "Total", "Mes"],
      ["Agus", "Netflix", 100, null, null, -150, "Enero"],
      [null, "Regalo", 50],
      ["Agos", "Coto", 80, "Cena", 30, 50, "Enero"],
      ["Yami", null, null, null, null, null, "Enero"],
    ]);
    const { datos, avisos } = familia(g);
    expect(datos.map((c) => [c.persona, c.saldo, c.deudas.length, c.aFavor.length])).toEqual([
      ["Agus", -15000n, 2, 0],
      ["Agos", 5000n, 1, 1],
    ]);
    expect(avisos).toEqual([expect.stringContaining("Yami sin total")]);
  });
});
