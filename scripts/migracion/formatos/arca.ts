/**
 * Facturas emitidas bajadas de ARCA (un PDF por comprobante, pasado a texto con `pdf-a-texto.swift`).
 * El texto de PDFKit no respeta el orden visual: cada dato se busca por su etiqueta, no por posición.
 * Factura C (cód. 011, en pesos) y factura E de exportación (cód. 19, en dólares).
 */
import { centavos, fechaDeTexto } from "../texto";

export interface FacturaDeArca {
  readonly tipo: "C" | "E";
  readonly puntoDeVenta: number;
  readonly numero: number;
  /** Fecha de emisión, "AAAA-MM-DD". */
  readonly fecha: string;
  readonly cuitReceptor: string | null;
  /** Razón social del receptor, si el PDF la trae legible. */
  readonly receptor: string | null;
  /** Lo facturado, con los ítems separados por " + ". */
  readonly descripcion: string;
  /** En centavos de la moneda de la factura. */
  readonly monto: bigint;
  readonly moneda: "ARS" | "USD";
  /** Solo E: el tipo de cambio que informa ARCA (el oficial del día de emisión). */
  readonly tipoDeCambioArca: string | null;
  /** Solo E: la fecha de pago que dice la factura. */
  readonly fechaDePago: string | null;
  /** El archivo de donde salió. */
  readonly origen: string;
}

const FECHA = /\b(\d{2}\/\d{2}\/\d{4})\b/;
const CUIT_EMISOR = "20422831003";

const iso = (s: string | undefined): string | null => (s ? (fechaDeTexto(s)?.fecha ?? null) : null);
const monto = (s: string): bigint | null =>
  centavos({ texto: s.trim(), negrita: false, italica: false });

/** Una factura de ARCA a partir del texto de su primera página. Lanza si falta un dato clave. */
export function facturaDeArca(texto: string, origen: string): FacturaDeArca {
  const lineas = texto.split("\n").map((l) => l.trim());
  const falla = (que: string): never => {
    throw new Error(`${origen}: no encuentro ${que}`);
  };
  const tipo: "C" | "E" = /FACTURA DE EXPORTACI[OÓ]N/.test(texto)
    ? "E"
    : /COD\. 011/.test(texto)
      ? "C"
      : falla("el tipo de comprobante (C o E)");

  const nro =
    /Compr\. Nro:\s*(\d{4,5})-(\d{8})/.exec(texto) ??
    /Comp\. Nro:\s*\n(\d{4,5}) (\d{8})/.exec(texto) ??
    falla("el número");
  const puntoDeVenta = Number(nro[1]);
  const numero = Number(nro[2]);

  // C: la fecha va debajo de "Fecha de Emisión:". E: va arriba.
  const iEmision = lineas.findIndex((l) => l.startsWith("Fecha de Emisi"));
  const cercanas =
    tipo === "C" ? lineas.slice(iEmision + 1, iEmision + 3) : lineas.slice(iEmision - 1, iEmision);
  const fecha =
    iso(cercanas.map((l) => FECHA.exec(l)?.[1]).find(Boolean)) ?? falla("la fecha de emisión");

  const cuits = [...texto.matchAll(/CUIT(?: País)?:\s*\n?(\d{11})/g)].map((m) => m[1] ?? "");
  const cuitReceptor = cuits.find((c) => c !== CUIT_EMISOR) ?? null;

  let receptor: string | null = null;
  if (tipo === "E") {
    receptor = /^(.+?)\s+Señor\(es\):/m.exec(texto)?.[1]?.trim() ?? null;
  } else {
    const i = lineas.indexOf("Apellido y Nombre / Razón Social:");
    const siguiente = i === -1 ? undefined : lineas[i + 1];
    if (siguiente && !siguiente.endsWith(":")) receptor = siguiente;
    // Otro orden: la razón social, en mayúsculas, quedó debajo de "Domicilio:", antes de la dirección.
    if (!receptor && cuitReceptor) {
      const nombre: string[] = [];
      for (const l of lineas.slice(lineas.indexOf("Domicilio:") + 1)) {
        if (l === "" || /\p{Ll}/u.test(l) || l.endsWith(":")) break;
        nombre.push(l);
      }
      if (nombre.length > 0) receptor = nombre.join(" ");
    }
  }

  let total: bigint | null;
  if (tipo === "E") {
    total = monto(/Importe Total:\s*\nUSD\s*\n([\d.,]+)/.exec(texto)?.[1] ?? "");
  } else {
    // Subtotal, otros tributos y total, en ese orden, debajo de las tres etiquetas.
    const i = lineas.findIndex((l) => l.startsWith("Importe Total:"));
    total = monto(lineas[i + 3] ?? "");
  }
  if (total === null || total <= 0n) falla("el importe total");

  return {
    tipo,
    puntoDeVenta,
    numero,
    fecha,
    cuitReceptor,
    receptor,
    descripcion: tipo === "E" ? itemsE(lineas) : itemsC(lineas),
    monto: total as bigint,
    moneda: tipo === "E" ? "USD" : "ARS",
    tipoDeCambioArca: tipo === "E" ? (/Tipo de Cambio:\s*([\d.]+)/.exec(texto)?.[1] ?? null) : null,
    fechaDePago:
      tipo === "E" ? iso(/Fecha de Pago:\s*\n(\d{2}\/\d{2}\/\d{4})/.exec(texto)?.[1]) : null,
    origen,
  };
}

/** C: entre el encabezado de la tabla y "Subtotal: $"; cada ítem cierra con cantidad, unidad, precio y subtotal. */
function itemsC(lineas: readonly string[]): string {
  const desde = lineas.findIndex((l) => l.startsWith("Código Producto / Servicio"));
  const hasta = lineas.findIndex((l) => l.startsWith("Subtotal:"));
  const items: string[] = [];
  let actual: string[] = [];
  for (const l of lineas.slice(desde + 1, hasta)) {
    if (/^[\d.,]+ [\d.,]+$/.test(l)) continue;
    const cierre = /^(.*?)\s*[\d.,]+ \S+ [\d.,]+ [\d.,]+$/.exec(l);
    if (cierre) {
      actual.push(cierre[1] ?? "");
      items.push(actual.join(" ").replace(/\s+/g, " ").trim());
      actual = [];
    } else {
      actual.push(l);
    }
  }
  return items.filter(Boolean).join(" + ");
}

/** E: las líneas entre la cantidad del ítem y "U. Medida:". */
function itemsE(lineas: readonly string[]): string {
  const items: string[] = [];
  lineas.forEach((l, i) => {
    if (!/^\d{4} [\d.,]+$/.test(l)) return;
    const fin = lineas.indexOf("U. Medida:", i);
    items.push(
      lineas
        .slice(i + 1, fin === -1 ? i + 2 : fin)
        .join(" ")
        .trim(),
    );
  });
  return items.filter(Boolean).join(" + ");
}
