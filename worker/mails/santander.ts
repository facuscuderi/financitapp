/**
 * Los avisos de Santander («Mensajes y avisos»), sin red: del mail ya abierto a una `Salida`. Puro: lo testea
 * `santander.test.ts`. Hay tres:
 *
 * - Consumo con tarjeta («Pagaste $12.345,00»), también con Apple Pay: monto, cuotas, comercio, fecha y hora.
 * - Débito automático en la tarjeta: lo mismo, sin cuotas.
 * - Transferencia: CUIT y CBU de destino, importe y comprobante. No trae nombre ni fecha: vale la del mail.
 */
import { SANTANDER } from "../../src/app/conexion";
import { leerFecha, leerMonto } from "../atajo";
import { claveDeNombre, limpiarNombre, type Salida } from "../mercadopago/pagos";

/** El mismo que la app pide poner en el filtro de Gmail. */
export const REMITENTE = SANTANDER.remitente;

export interface Mail {
  /** El Message-ID: no cambia al reenviarlo. */
  readonly id: string | null;
  readonly asunto: string;
  /** ISO, la del mail original. */
  readonly fecha: string | null;
  readonly texto: string | null;
  readonly html: string | null;
}

export type Lectura =
  | { readonly que: "salida"; readonly salida: Salida }
  /** Publicidad u otro aviso: no es un pago. */
  | { readonly que: "otro" }
  /** Parece un pago y no se entiende: Santander puede haber cambiado el mail. */
  | { readonly que: "sin_leer" };

const ENTIDADES: Readonly<Record<string, string>> = {
  nbsp: " ",
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  aacute: "á",
  eacute: "é",
  iacute: "í",
  oacute: "ó",
  uacute: "ú",
  ntilde: "ñ",
  Aacute: "Á",
  Eacute: "É",
  Iacute: "Í",
  Oacute: "Ó",
  Uacute: "Ú",
  Ntilde: "Ñ",
};

const deCodigo = (n: number) => (n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : " ");

/** El texto de un HTML en una sola línea, con un espacio en lugar de cada etiqueta. */
export function textoDe(html: string): string {
  return unaLinea(
    html
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<(style|script|head)\b[\s\S]*?<\/\1\s*>/gi, " ")
      .replace(/<[^>]*>/g, " ")
      .replace(/&#x([0-9a-f]{1,6});/gi, (_, n: string) => deCodigo(Number.parseInt(n, 16)))
      .replace(/&#(\d{1,7});/g, (_, n: string) => deCodigo(Number(n)))
      .replace(/&([a-z]+);/gi, (todo, n: string) => ENTIDADES[n] ?? todo),
  );
}

/** Sin caracteres invisibles (los mails los usan de relleno) y con espacios simples. */
const unaLinea = (s: string) =>
  s
    .replace(/\u00ad|\u200b|\u200c|\u200d|\u2060|\ufeff/g, "")
    .replace(/\s+/g, " ")
    .trim();

const MINUSCULAS = new Set(["y", "e", "de", "del", "la", "las", "el", "los", "en"]);

/** Spotify agrega un código al nombre («Spotify P1A2B3C4D5»): con él, una regla no reconocería el cobro que viene. */
const CODIGO_DE_SPOTIFY = /^\s*(spotify)[\s*]+p(?=[a-z]*\d)[a-z0-9]{6,}\s*$/i;

/** «PAN Y VINO» → «Pan y Vino»; «PedidosYa*Market» → «PedidosYa Market»; «Spotify P1A2B3C4D5» → «Spotify». */
export function nombreDeComercio(crudo: string): string | null {
  const s = limpiarNombre(crudo.replace(CODIGO_DE_SPOTIFY, "$1"))
    ?.replace(/\*/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!s) return null;
  if (s !== s.toUpperCase() || !s.includes(" ")) return s;
  return s
    .toLowerCase()
    .split(" ")
    .map((p, i) => (i > 0 && MINUSCULAS.has(p) ? p : p.charAt(0).toUpperCase() + p.slice(1)))
    .join(" ");
}

const IMPORTE = String.raw`((?:U\$S|US\$|\$) ?[\d.,]*\d)`;
const CON_TARJETA = new RegExp(
  String.raw`detalle (?:de tu consumo|del débito) con (?:la|tu) (Tarjeta .{1,60}?) terminada en \d{4} ?\. ` +
    String.raw`Monto:? ${IMPORTE} (?:Cuotas:? (\d{1,2}) )?Comercio:? (.{1,120}?) ` +
    String.raw`Fecha:? (\d{2})/(\d{2})/(\d{4}) Hora:? (\d{2}:\d{2})`,
  "i",
);
const TRANSFERENCIA = new RegExp(
  `Se realizó la siguiente transferencia a tu nombre ?:? Destinatario:? (.{1,80}?) ` +
    String.raw`Cuenta de origen:? .{1,60}? CBU de Destino:? (\d{22}) ` +
    String.raw`Importe:? ${IMPORTE} Número de comprobante:? (\d+)`,
  "i",
);
const PARECE_PAGO = /^\W*(pagaste|aviso de (d[eé]bito autom[aá]tico|transferencia))/i;

/** «20123456789» → «20-12345678-9». */
const conGuiones = (cuit: string) => cuit.replace(/^(\d{2})(\d{8})(\d)$/, "$1-$2-$3");

function leerTexto(t: string, mail: Mail, ahora: Date): Salida | null {
  const c = CON_TARJETA.exec(t);
  if (c) {
    const [, tarjeta = "", importe, cuotas, comercio = "", dia, mes, anio, hora = ""] = c;
    const monto = leerMonto(importe);
    const nombre = nombreDeComercio(comercio);
    if (!monto || !nombre) return null;
    const fecha = `${anio}-${mes}-${dia}`;
    const n = Number(cuotas ?? 1) || 1;
    return {
      id: `mail:${mail.id ?? `${claveDeNombre(nombre)}|${monto.monto}|${fecha} ${hora}`}`,
      fecha,
      hora,
      ...monto,
      claves: [claveDeNombre(nombre)],
      nombre,
      medio: tarjeta,
      cuotas: n,
      // todavía no vimos un aviso en cuotas: no se sabe si dice el total o el de cada una
      ...(n > 1 ? { nota: `En ${n} cuotas: revisá si el monto es el total` } : {}),
    };
  }
  const tr = TRANSFERENCIA.exec(t);
  if (tr) {
    const [, destinatario = "", cbu, importe, comprobante] = tr;
    const monto = leerMonto(importe);
    const cuando = leerFecha(mail.fecha, ahora);
    if (!monto || !cuando) return null;
    const conNombre = /\p{L}/u.test(destinatario);
    return {
      id: `mail:transferencia:${comprobante}`,
      ...cuando,
      ...monto,
      claves: [`cuenta:${cbu}`],
      nombre: `Transferencia a ${conNombre ? destinatario : conGuiones(destinatario)}`,
      medio: "Santander débito",
      cuotas: 1,
      // el mail no lo dice, pero lo que sale del saldo arranca Con MODO, como en la carga del Daily
      ...(monto.moneda === "ARS" ? { canal: "modo" as const } : {}),
    };
  }
  return null;
}

export function leerSantander(mail: Mail, ahora: Date): Lectura {
  for (const t of [mail.html && textoDe(mail.html), mail.texto && unaLinea(mail.texto)]) {
    const salida = t ? leerTexto(t, mail, ahora) : null;
    if (salida) return { que: "salida", salida };
  }
  return { que: PARECE_PAGO.test(mail.asunto) ? "sin_leer" : "otro" };
}
