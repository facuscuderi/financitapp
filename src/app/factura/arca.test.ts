import { describe, expect, it } from "vitest";
import { CUIT_EMISOR, decimalDeArca, leerFactura, lineasDe, qrDeArca, type Texto } from "./arca";

// Facturas inventadas con la misma disposición que las de ARCA (posiciones de pdf.js, y crece hacia arriba).
// Ninguna es real: CUITs, nombres y montos son de muestra.
const t = (x: number, y: number, s: string): Texto => ({ x, y, s });

function facturaC(o: { receptor?: boolean; numero?: string; total?: string } = {}): Texto[] {
  const conReceptor = o.receptor !== false;
  return [
    t(264, 800, "ORIGINAL"),
    t(290, 768, "C"),
    t(341, 765, "FACTURA"),
    t(281, 756, "COD. 011"),
    t(341, 743, "Punto de Venta:"),
    t(417, 742, "00001"),
    t(461, 743, "Comp. Nro:"),
    t(517, 742, o.numero ?? "00000014"),
    t(21, 725, "Razón Social:"),
    t(84, 725, "PEREZ JUAN"),
    t(341, 727, "Fecha de Emisión:"),
    t(428, 726, "14/12/2026"),
    t(21, 701, "Domicilio Comercial:"),
    t(341, 704, "CUIT:"),
    t(369, 704, CUIT_EMISOR),
    t(21, 677, "Condición frente al IVA:"),
    t(131, 677, "Responsable Monotributo"),
    ...(conReceptor
      ? [t(21, 637, "CUIT:"), t(47, 637, "30711111118"), t(353, 638, "PAMPA LABS S.R.L.")]
      : [t(21, 637, "Doc.:"), t(46, 637, "-")]),
    t(222, 638, "Apellido y Nombre / Razón Social:"),
    t(131, 621, conReceptor ? "IVA Responsable Inscripto" : "Consumidor Final"),
    t(60, 570, "Producto / Servicio"),
    t(211, 570, "Cantidad"),
    t(264, 570, "U. Medida"),
    t(521, 570, "Subtotal"),
    t(57, 553, "Diseño de la app de reservas,"),
    t(57, 543, "segunda etapa"),
    t(243, 551, "1,00"),
    t(541, 551, "1120000,00"),
    t(57, 520, "Ajuste de textos"),
    t(243, 520, "1,00"),
    t(541, 520, "0,00"),
    t(445, 280, "Subtotal: $"),
    t(530, 280, "1120000,00"),
    t(416, 243, "Importe Total: $"),
    t(526, 243, o.total ?? "1120000,00"),
    t(435, 187, "CAE N°:"),
  ];
}

function facturaE(): Texto[] {
  return [
    t(290, 780, "E"),
    t(334, 777, "FACTURA DE EXPORTACIÓN"),
    t(282, 768, "COD. 19"),
    t(334, 749, "Compr. Nro:"),
    t(396, 749, "00002-00000005"),
    t(334, 735, "Fecha de Emisión:"),
    t(424, 735, "14/12/2026"),
    t(24, 726, "Razón Social:"),
    t(85, 726, "PEREZ JUAN"),
    t(334, 716, "CUIT:"),
    t(364, 716, CUIT_EMISOR),
    t(24, 658, "Señor(es):"),
    t(79, 658, "BRIGHTSIDE STUDIO LLC"),
    t(265, 658, "Domicilio:"),
    t(314, 658, "100 MAIN ST, AUSTIN"),
    t(24, 640, "CUIT País:"),
    t(71, 640, "55000002126 (ESTADOS UNIDOS - Persona Jurídica)"),
    t(25, 521, "Ítem"),
    t(52, 521, "Descripción"),
    t(373, 521, "Cantidad"),
    t(27, 502, "0001"),
    t(50, 501, "Diseño de producto, diciembre"),
    t(398, 501, "1,000000"),
    t(361, 489, "U. Medida:"),
    t(555, 501, "1600,00"),
    t(23, 170, "Tipo de Cambio: 1465.000000"),
    t(398, 149, "Importe Total:"),
    t(466, 150, "USD"),
    t(541, 149, "1600,00"),
  ];
}

/** El QR de ARCA: la URL con el JSON en base64. */
function qr(json: Record<string, unknown>) {
  const b64 = btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(json))));
  return `https://www.afip.gob.ar/fe/qr/?p=${b64}`;
}
const qrC = {
  ver: 1,
  fecha: "2026-12-14",
  cuit: Number(CUIT_EMISOR),
  ptoVta: 1,
  tipoCmp: 11,
  nroCmp: 14,
  importe: 1120000,
  moneda: "PES",
  ctz: 1,
  tipoDocRec: 80,
  nroDocRec: 30711111118,
};

describe("decimalDeArca", () => {
  it("lee la coma decimal y saca los puntos de miles", () => {
    expect(decimalDeArca("900000,00")).toBe("900000.00");
    expect(decimalDeArca("1.234.567,89")).toBe("1234567.89");
    expect(decimalDeArca("410,000000")).toBe("410.00");
    expect(decimalDeArca("1184.000000")).toBe("1184.00");
    expect(decimalDeArca("1013.50")).toBe("1013.50");
    expect(decimalDeArca("hola")).toBeNull();
  });
});

describe("lineasDe", () => {
  it("junta los textos de la misma altura, de izquierda a derecha", () => {
    const l = lineasDe(facturaC()).map((x) => x.t);
    expect(l).toContain("Punto de Venta: 00001 Comp. Nro: 00000014");
    expect(l).toContain("CUIT: 30711111118 Apellido y Nombre / Razón Social: PAMPA LABS S.R.L.");
  });
});

describe("qrDeArca", () => {
  it("decodifica el JSON del QR", () => {
    expect(qrDeArca(qr(qrC))).toMatchObject({
      tipoCmp: 11,
      nroCmp: 14,
      importe: 1120000,
      nroDocRec: "30711111118",
    });
  });
  it("acepta el «+» del base64 llegado como espacio", () => {
    const u = qr({ ...qrC, x: "~~~~" });
    expect(u).toContain("+");
    expect(qrDeArca(u.replace(/\+/g, " "))?.nroCmp).toBe(14);
  });
  it("no toma otro QR", () => {
    expect(qrDeArca("https://ejemplo.com/?p=e30=")).toBeNull();
    expect(qrDeArca("hola")).toBeNull();
  });
});

describe("leerFactura", () => {
  it("lee una C completa y el QR coincide", () => {
    const l = leerFactura(facturaC(), qr(qrC));
    expect(l.estado).toBe("ok");
    expect(l.qr).toBe("coincide");
    expect(l.f).toEqual({
      tipo: "C",
      puntoDeVenta: 1,
      numero: 14,
      fecha: "2026-12-14",
      cuit: "30711111118",
      razonSocial: "PAMPA LABS S.R.L.",
      pais: null,
      descripcion: "Diseño de la app de reservas, segunda etapa + Ajuste de textos",
      monto: "1120000.00",
      moneda: "ARS",
      dolarArca: null,
    });
  });

  it("lee una E: dólares, cliente, país y el dólar de ARCA", () => {
    const l = leerFactura(facturaE(), null);
    expect(l.estado).toBe("ok");
    expect(l.qr).toBe("sin");
    expect(l.f).toMatchObject({
      tipo: "E",
      puntoDeVenta: 2,
      numero: 5,
      razonSocial: "BRIGHTSIDE STUDIO LLC",
      pais: "Estados Unidos",
      descripcion: "Diseño de producto, diciembre",
      monto: "1600.00",
      moneda: "USD",
      dolarArca: "1465.00",
    });
  });

  it("a consumidor final: falta el cliente", () => {
    const l = leerFactura(
      facturaC({ receptor: false }),
      qr({ ...qrC, tipoDocRec: 99, nroDocRec: 0 }),
    );
    expect(l.estado).toBe("falta");
    expect(l.faltan).toEqual(["cliente"]);
  });

  it("si el texto y el QR no dicen lo mismo, manda el QR", () => {
    const l = leerFactura(facturaC({ total: "1210000,00" }), qr(qrC));
    expect(l.estado).toBe("distinta");
    expect(l.qr).toBe("distinto");
    expect(l.f.monto).toBe("1120000.00");
  });

  it("una página escaneada: lo que se puede sale del QR", () => {
    const l = leerFactura([], qr(qrC));
    expect(l.imagen).toBe(true);
    expect(l.estado).toBe("falta");
    expect(l.faltan).toEqual(["concepto"]);
    expect(l.f).toMatchObject({
      tipo: "C",
      numero: 14,
      fecha: "2026-12-14",
      monto: "1120000.00",
      cuit: "30711111118",
    });
  });

  it("un PDF que no es de ARCA", () => {
    const l = leerFactura([t(40, 800, "Presupuesto"), t(40, 780, "Total: $ 500.000")], null);
    expect(l.estado).toBe("no-arca");
    expect(l.otroComprobante).toBeNull();
  });

  it("un comprobante de ARCA que no es C ni E", () => {
    const nc = facturaC().map((x) => (x.s === "COD. 011" ? { ...x, s: "COD. 013" } : x));
    const l = leerFactura(nc, null);
    expect(l.estado).toBe("no-arca");
    expect(l.otroComprobante).toBe("013");
  });

  it("una factura que emitió otro", () => {
    const otra = facturaC().map((x) => (x.s === CUIT_EMISOR ? { ...x, s: "20111111112" } : x));
    expect(leerFactura(otra, null).estado).toBe("ajena");
  });
});
