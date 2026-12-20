/**
 * Leer una factura de ARCA (C o E) a partir de lo que trae su PDF: los textos de la primera página con su
 * posición y el QR. Sin UI ni pdf.js: `pdf.ts` saca los textos y el QR en el navegador y esto los interpreta.
 *
 * El texto de pdf.js no viene en orden de lectura: se arman las líneas por altura (cada etiqueta queda con su
 * valor a la derecha) y cada dato se busca por su etiqueta. El QR trae lo que ARCA registró (tipo, número,
 * fecha, importe, receptor): con él se confirma lo leído y se completa lo que el texto no trae.
 */
import type { Fecha } from "../../domain";

/** Un texto de la página: su posición (en puntos, y crece hacia arriba) y lo que dice. */
export interface Texto {
  readonly x: number;
  readonly y: number;
  readonly s: string;
}

/** Lo que dice el QR de un comprobante de ARCA (RG 4291). */
export interface QrArca {
  readonly fecha: string;
  /** CUIT del emisor. */
  readonly cuit: string;
  readonly ptoVta: number;
  /** 11: factura C. 19: factura E. */
  readonly tipoCmp: number;
  readonly nroCmp: number;
  readonly importe: number;
  /** PES o DOL. */
  readonly moneda: string;
  /** Documento del receptor (CUIT, con tipo 80). */
  readonly nroDocRec: string | null;
}

/** Lo que se pudo leer; cada dato es `null` si no estaba. */
export interface FacturaLeida {
  readonly tipo: "C" | "E" | null;
  readonly puntoDeVenta: number | null;
  readonly numero: number | null;
  readonly fecha: Fecha | null;
  /** CUIT del receptor (en una E, el CUIT del país). */
  readonly cuit: string | null;
  readonly razonSocial: string | null;
  /** Solo E: el país del cliente, «Estados Unidos». */
  readonly pais: string | null;
  /** Lo facturado, con los ítems separados por « + ». */
  readonly descripcion: string | null;
  /** Importe total como decimal, "900000.00". */
  readonly monto: string | null;
  readonly moneda: "ARS" | "USD" | null;
  /** Solo E: el dólar que informa ARCA (el oficial del día). */
  readonly dolarArca: string | null;
}

export type Falta = "comprobante" | "fecha" | "cliente" | "concepto" | "monto";

export interface Lectura {
  /**
   * ok: está todo y el QR (si hay) coincide. falta: es de ARCA pero no se leyó algo. distinta: el texto y el
   * QR no dicen lo mismo. no-arca: no es una factura C o E de ARCA. ajena: la emitió otro CUIT.
   */
  readonly estado: "ok" | "falta" | "distinta" | "no-arca" | "ajena";
  readonly f: FacturaLeida;
  readonly faltan: readonly Falta[];
  readonly qr: "coincide" | "distinto" | "sin";
  /** El PDF no tiene texto: es una imagen (una factura escaneada o impresa a PDF). */
  readonly imagen: boolean;
  /** El código de comprobante si es de ARCA pero no C ni E («013», una nota de crédito C). */
  readonly otroComprobante: string | null;
  readonly emisor: string | null;
}

/** Tu CUIT: las facturas que leés son las que emitís vos. */
export const CUIT_EMISOR = "20422831003";

const VACIA: FacturaLeida = {
  tipo: null,
  puntoDeVenta: null,
  numero: null,
  fecha: null,
  cuit: null,
  razonSocial: null,
  pais: null,
  descripcion: null,
  monto: null,
  moneda: null,
  dolarArca: null,
};

/** Las líneas de la página, de arriba hacia abajo, con los textos de la misma altura de izquierda a derecha. */
export function lineasDe(textos: readonly Texto[]): { y: number; t: string }[] {
  const orden = textos.filter((t) => t.s.trim()).sort((a, b) => b.y - a.y || a.x - b.x);
  const lineas: { y: number; ts: Texto[] }[] = [];
  for (const t of orden) {
    const ultima = lineas.at(-1);
    if (ultima && Math.abs(ultima.y - t.y) <= 3) ultima.ts.push(t);
    else lineas.push({ y: t.y, ts: [t] });
  }
  return lineas.map((l) => ({
    y: l.y,
    t: l.ts
      .sort((a, b) => a.x - b.x)
      .map((t) => t.s.trim())
      .join(" ")
      .replace(/\s+/g, " "),
  }));
}

/** "900000,00" o "1.234,56" → "900000.00" / "1234.56". Sin coma, el punto es el decimal ("1184.000000"). */
export function decimalDeArca(s: string): string | null {
  const t = s.trim();
  if (!/^[\d.,]+$/.test(t)) return null;
  const limpio = t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t;
  if (!/^\d+(\.\d+)?$/.test(limpio)) return null;
  // sin ceros de más, pero con los centavos: "1184.000000" → "1184.00", "1013.5" → "1013.50"
  const [ent = "", dec = ""] = limpio.split(".");
  const d = dec.replace(/0+$/, "");
  return `${ent.replace(/^0+(?=\d)/, "")}${d ? `.${d.padEnd(2, "0")}` : dec ? ".00" : ""}`;
}

const iso = (d: string, m: string, a: string) => `${a}-${m}-${d}` as Fecha;
const titulo = (s: string) =>
  s
    .toLowerCase()
    .split(" ")
    .map((w) =>
      ["de", "del", "y", "la", "las", "los"].includes(w)
        ? w
        : w.charAt(0).toUpperCase() + w.slice(1),
    )
    .join(" ");

/** El QR de ARCA: la URL `https://www.afip.gob.ar/fe/qr/?p=<JSON en base64>`. `null` si no lo es. */
export function qrDeArca(texto: string): QrArca | null {
  let url: URL;
  try {
    url = new URL(texto.trim());
  } catch {
    return null;
  }
  if (!/(^|\.)(afip|arca)\.gob\.ar$/.test(url.hostname)) return null;
  // en la query, un «+» del base64 llega como espacio
  const p = url.searchParams.get("p")?.replace(/ /g, "+").replace(/-/g, "+").replace(/_/g, "/");
  if (!p) return null;
  try {
    const json = JSON.parse(
      new TextDecoder().decode(Uint8Array.from(atob(p), (c) => c.charCodeAt(0))),
    );
    const n = (v: unknown) => (typeof v === "number" ? v : Number(v));
    if (!json?.tipoCmp || !json.nroCmp) return null;
    return {
      fecha: String(json.fecha ?? ""),
      cuit: String(json.cuit ?? ""),
      ptoVta: n(json.ptoVta),
      tipoCmp: n(json.tipoCmp),
      nroCmp: n(json.nroCmp),
      importe: n(json.importe),
      moneda: String(json.moneda ?? ""),
      nroDocRec: json.nroDocRec ? String(json.nroDocRec) : null,
    };
  } catch {
    return null;
  }
}

/** Los ítems de la tabla: la columna de la descripción, cortada en una fila por cada cantidad. */
function itemsDe(textos: readonly Texto[], lineas: { y: number; t: string }[], tipo: "C" | "E") {
  const enc = textos.find((t) =>
    (tipo === "C" ? /Producto \/ Servicio/ : /^Descripci[oó]n$/).test(t.s.trim()),
  );
  const cant = textos.find((t) => t.s.trim() === "Cantidad" && enc && Math.abs(t.y - enc.y) <= 3);
  if (!enc || !cant) return null;
  // la tabla termina en el primer total que aparece debajo
  const pie = lineas.find((l) => l.y < enc.y && /Subtotal:|Importe Total:/.test(l.t));
  const abajo = pie?.y ?? 0;
  const enFranja = (t: Texto) => t.y < enc.y - 3 && t.y > abajo + 3;
  const descs = textos
    .filter(
      (t) =>
        enFranja(t) &&
        t.x >= enc.x - 8 &&
        t.x < cant.x - 5 &&
        t.s.trim() &&
        !/^U\. Medida:/.test(t.s.trim()),
    )
    .sort((a, b) => b.y - a.y || a.x - b.x);
  const cantidades = textos
    .filter(
      (t) =>
        enFranja(t) && t.x >= cant.x - 40 && t.x <= cant.x + 60 && /^[\d.,]+$/.test(t.s.trim()),
    )
    .map((t) => t.y)
    .sort((a, b) => b - a);
  const grupos = new Map<number, string[]>();
  for (const d of descs) {
    // el ítem es el de la última cantidad que está a su altura o más arriba
    const fila = cantidades.filter((y) => y >= d.y - 3).at(-1) ?? cantidades[0] ?? 0;
    grupos.set(fila, [...(grupos.get(fila) ?? []), d.s.trim()]);
  }
  const items = [...grupos.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([, ss]) => ss.join(" ").replace(/\s+/g, " ").trim())
    .filter(Boolean);
  return items.length ? items.join(" + ") : null;
}

/** Lo que dice el texto de la página, sin el QR. */
export function textoDeArca(textos: readonly Texto[]): {
  f: FacturaLeida;
  codigo: string | null;
  emisor: string | null;
} {
  const lineas = lineasDe(textos);
  const todo = lineas.map((l) => l.t).join("\n");
  const codigo = /COD\. ?(\d{2,3})\b/.exec(todo)?.[1]?.padStart(3, "0") ?? null;
  const tipo = codigo === "011" ? "C" : codigo === "019" ? "E" : null;

  const nro =
    /Punto de Venta:\s*(\d{1,5})\s+Comp\. Nro:\s*(\d{1,8})/.exec(todo) ??
    /Compr?\. Nro:\s*(\d{1,5})\s*-\s*(\d{1,8})/.exec(todo);
  const fecha = /Fecha de Emisi[oó]n:\s*(\d{2})\/(\d{2})\/(\d{4})/.exec(todo);
  const total = /Importe Total:\s*(?:\$|USD)?\s*([\d.,]+)/.exec(todo);

  // el emisor va en el encabezado: el primer CUIT de la página (el del receptor está más abajo)
  const emisor = /(?:^|\s)CUIT:\s*(\d{11})/.exec(todo)?.[1] ?? null;
  let cuit: string | null = null;
  let razonSocial: string | null = null;
  let pais: string | null = null;
  if (tipo === "E") {
    razonSocial = /Señor\(es\):\s*(.+?)(?:\s+Domicilio:|$)/m.exec(todo)?.[1]?.trim() || null;
    const p = /CUIT Pa[ií]s:\s*(\d{11})\s*\(([^)-]+)/.exec(todo);
    cuit = p?.[1] ?? null;
    const destino = p?.[2] ?? /Destino del Comprobante:\s*(.+)$/m.exec(todo)?.[1];
    pais = destino ? titulo(destino.trim()) : null;
  } else {
    const l = lineas.find((x) => /Raz[oó]n Social:/.test(x.t) && /Apellido y Nombre/.test(x.t));
    razonSocial = l
      ? /Apellido y Nombre \/ Raz[oó]n Social:\s*(.*)$/.exec(l.t)?.[1]?.trim() || null
      : null;
    cuit = l ? (/CUIT:\s*(\d{11})/.exec(l.t)?.[1] ?? null) : null;
    if (!cuit)
      cuit =
        [...todo.matchAll(/CUIT:\s*(\d{11})/g)].map((m) => m[1] ?? "").find((c) => c !== emisor) ??
        null;
  }

  return {
    codigo,
    emisor,
    f: {
      tipo,
      puntoDeVenta: nro ? Number(nro[1]) : null,
      numero: nro ? Number(nro[2]) : null,
      fecha: fecha ? iso(fecha[1] ?? "", fecha[2] ?? "", fecha[3] ?? "") : null,
      cuit,
      razonSocial,
      pais,
      descripcion: tipo ? itemsDe(textos, lineas, tipo) : null,
      monto: total ? decimalDeArca(total[1] ?? "") : null,
      moneda: tipo === "C" ? "ARS" : tipo === "E" ? "USD" : null,
      dolarArca:
        tipo === "E"
          ? (decimalDeArca(/Tipo de Cambio:\s*([\d.,]+)/.exec(todo)?.[1] ?? "") ?? null)
          : null,
    },
  };
}

const dos = (v: string | number) => Number(v).toFixed(2);

/** Lee la factura: el texto de la primera página y, si lo hay, el texto del QR. */
export function leerFactura(textos: readonly Texto[], qrTexto: string | null): Lectura {
  const imagen = !textos.some((t) => t.s.trim());
  const t = textoDeArca(textos);
  const qr = qrTexto ? qrDeArca(qrTexto) : null;
  let f = t.f;
  let distinto = false;
  if (qr) {
    const tipoQr = qr.tipoCmp === 11 ? "C" : qr.tipoCmp === 19 ? "E" : null;
    const fechaQr = /^\d{4}-\d{2}-\d{2}$/.test(qr.fecha) ? (qr.fecha as Fecha) : null;
    const montoQr = Number.isFinite(qr.importe) ? decimalDeArca(qr.importe.toFixed(2)) : null;
    const mismo = <V>(a: V | null, b: V | null) => a === null || b === null || a === b;
    distinto =
      !mismo(f.tipo, tipoQr) ||
      !mismo(f.numero, qr.nroCmp) ||
      !mismo(f.puntoDeVenta, qr.ptoVta) ||
      !mismo(f.fecha, fechaQr) ||
      (f.monto !== null && montoQr !== null && dos(f.monto) !== dos(montoQr));
    // lo que el texto no trajo sale del QR; si no coinciden, manda el QR (es lo que registró ARCA)
    const pref = <V>(texto: V | null, deQr: V | null) =>
      distinto ? (deQr ?? texto) : (texto ?? deQr);
    f = {
      ...f,
      tipo: pref(f.tipo, tipoQr),
      puntoDeVenta: pref(f.puntoDeVenta, qr.ptoVta),
      numero: pref(f.numero, qr.nroCmp),
      fecha: pref(f.fecha, fechaQr),
      monto: pref(f.monto, montoQr),
      moneda: pref(f.moneda, qr.moneda === "DOL" ? "USD" : qr.moneda === "PES" ? "ARS" : null),
      cuit: f.cuit ?? (tipoQr === "C" ? qr.nroDocRec : null),
    };
  }
  const emisor = t.emisor ?? qr?.cuit ?? null;
  const qrEstado = !qr ? "sin" : distinto ? "distinto" : "coincide";
  const base = { f, qr: qrEstado, imagen, emisor } as const;

  const codigoQr = qr ? String(qr.tipoCmp).padStart(3, "0") : null;
  if (!f.tipo) {
    const codigo = t.codigo ?? codigoQr;
    return { ...base, f: VACIA, estado: "no-arca", faltan: [], otroComprobante: codigo };
  }
  if (emisor && emisor !== CUIT_EMISOR)
    return { ...base, estado: "ajena", faltan: [], otroComprobante: null };

  const faltan: Falta[] = [];
  if (f.numero === null) faltan.push("comprobante");
  if (f.fecha === null) faltan.push("fecha");
  if (!f.cuit && !f.razonSocial) faltan.push("cliente");
  if (!f.descripcion) faltan.push("concepto");
  if (f.monto === null) faltan.push("monto");
  const estado = faltan.length ? "falta" : distinto ? "distinta" : "ok";
  return { ...base, estado, faltan, otroComprobante: null };
}
