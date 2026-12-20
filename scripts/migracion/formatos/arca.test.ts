import { describe, expect, it } from "vitest";
import { facturaDeArca } from "./arca";

/** Texto como lo da PDFKit de una factura C: los datos no salen en el orden en que se ven. */
const facturaC = (receptor: string[]) =>
  [
    "ORIGINAL",
    "PEREZ JUAN",
    "C",
    "COD. 011",
    "PEREZ JUAN",
    "FACTURA",
    "Punto de Venta: Comp. Nro:",
    "00001 00000012",
    "Fecha de Emisión:",
    "15/04/2024",
    "Razón Social:",
    "CUIT:",
    "20422831003",
    "Período Facturado Desde: 15/04/2024 15/04/2024 15/04/2024",
    ...receptor,
    "Condición de venta:",
    "Cuenta Corriente",
    "Código Producto / Servicio Cantidad U. Medida Precio Unit. % Bonif Imp. Bonif. Subtotal",
    "Diseño de",
    "landing",
    "1,00 unidades 120000,50 120000,50",
    "0,00 0,00",
    "Mantenimiento mensual 1,00 unidades 30000,00 30000,00",
    "0,00 0,00",
    "Subtotal: $",
    "Importe Otros Tributos: $",
    "Importe Total: $",
    "150000,50",
    "0,00",
    "150000,50",
    "Pág. 1/1",
  ].join("\n");

const facturaE = [
  "ORIGINAL",
  "PEREZ JUAN",
  "E",
  "COD. 19",
  "FACTURA DE EXPORTACIÓN",
  "Compr. Nro: 00100-00000003",
  "02/10/2024",
  "Fecha de Emisión:",
  "Razón Social: PEREZ JUAN",
  "CUIT:",
  "20422831003",
  "ACME LLC Señor(es): Domicilio:",
  "CUIT País: 55000002126 (ESTADOS UNIDOS - Persona Jurídica)",
  "Forma de Pago: Payoneer Incoterms:",
  "Fecha de Pago:",
  "04/10/2024",
  "Ítem Descripción Cantidad",
  "Precio Unit. (USD) Total por ítem (USD)",
  "0001 1,000000",
  "Edición de video",
  "U. Medida:",
  "unidades",
  "960,000000 960,00",
  "Tipo de Cambio: 970.250000",
  "Importe Total:",
  "USD",
  "960,00",
].join("\n");

describe("facturaDeArca", () => {
  it("lee una factura C con su receptor, sus ítems y el total", () => {
    const f = facturaDeArca(
      facturaC([
        "CUIT: 30711111119",
        "Apellido y Nombre / Razón Social:",
        "GARCIA ANA",
        "Condición frente al IVA:",
        "Domicilio:",
      ]),
      "c.txt",
    );
    expect(f).toEqual({
      tipo: "C",
      puntoDeVenta: 1,
      numero: 12,
      fecha: "2024-04-15",
      cuitReceptor: "30711111119",
      receptor: "GARCIA ANA",
      descripcion: "Diseño de landing + Mantenimiento mensual",
      monto: 15000050n,
      moneda: "ARS",
      tipoDeCambioArca: null,
      fechaDePago: null,
      origen: "c.txt",
    });
  });

  it("la razón social puede quedar debajo del domicilio, en varias líneas", () => {
    const f = facturaDeArca(
      facturaC([
        "CUIT: 30711111119",
        "Apellido y Nombre / Razón Social:",
        "Condición frente al IVA:",
        "IVA Responsable Inscripto",
        "Domicilio:",
        "LOPEZ Y GOMEZ S.",
        "CAP I SECC IV",
        "Calle Falsa 123 - Capital Federal",
      ]),
      "c.txt",
    );
    expect(f.receptor).toBe("LOPEZ Y GOMEZ S. CAP I SECC IV");
  });

  it("a consumidor final: sin CUIT ni razón social", () => {
    const f = facturaDeArca(
      facturaC([
        "Doc.: -",
        "Apellido y Nombre / Razón Social:",
        "Condición frente al IVA:",
        "Consumidor Final",
        "Domicilio:",
      ]),
      "c.txt",
    );
    expect([f.cuitReceptor, f.receptor]).toEqual([null, null]);
  });

  it("lee una factura E en dólares, con el dólar y la fecha de pago de ARCA", () => {
    expect(facturaDeArca(facturaE, "e.txt")).toEqual({
      tipo: "E",
      puntoDeVenta: 100,
      numero: 3,
      fecha: "2024-10-02",
      cuitReceptor: "55000002126",
      receptor: "ACME LLC",
      descripcion: "Edición de video",
      monto: 96000n,
      moneda: "USD",
      tipoDeCambioArca: "970.250000",
      fechaDePago: "2024-10-04",
      origen: "e.txt",
    });
  });

  it("falla si no encuentra un dato clave", () => {
    expect(() => facturaDeArca("ORIGINAL\nCOD. 011", "x.txt")).toThrow(
      "x.txt: no encuentro el número",
    );
  });
});
