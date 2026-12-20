/**
 * Lector mínimo de .xlsx para los exports de Balanz, sin dependencias: un xlsx es un zip con XML
 * adentro. Devuelve cada hoja como filas de texto tal cual están guardadas (los números como el
 * decimal del XML, "8542.6666666666"), así no pasan por float.
 */
import { inflateRawSync } from "node:zlib";

/** Archivos de un zip, por nombre. */
export function leerZip(zip: Uint8Array): Map<string, Uint8Array> {
  const dv = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  let fin = -1;
  for (let i = zip.length - 22; i >= Math.max(0, zip.length - 65_557); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) {
      fin = i;
      break;
    }
  }
  if (fin < 0) throw new Error("No es un zip (¿es un .xlsx?)");
  const total = dv.getUint16(fin + 10, true);
  let p = dv.getUint32(fin + 16, true);
  const archivos = new Map<string, Uint8Array>();
  const texto = new TextDecoder();
  for (let k = 0; k < total; k++) {
    if (dv.getUint32(p, true) !== 0x02014b50) throw new Error("Zip roto: directorio central");
    const metodo = dv.getUint16(p + 10, true);
    const comprimido = dv.getUint32(p + 20, true);
    const largoNombre = dv.getUint16(p + 28, true);
    const largoExtra = dv.getUint16(p + 30, true);
    const largoComentario = dv.getUint16(p + 32, true);
    const local = dv.getUint32(p + 42, true);
    const nombre = texto.decode(zip.subarray(p + 46, p + 46 + largoNombre));
    p += 46 + largoNombre + largoExtra + largoComentario;

    if (dv.getUint32(local, true) !== 0x04034b50) throw new Error(`Zip roto: ${nombre}`);
    const inicio = local + 30 + dv.getUint16(local + 26, true) + dv.getUint16(local + 28, true);
    const datos = zip.subarray(inicio, inicio + comprimido);
    if (metodo === 0) archivos.set(nombre, datos);
    else if (metodo === 8) archivos.set(nombre, new Uint8Array(inflateRawSync(datos)));
    else throw new Error(`Zip: compresión ${metodo} no soportada (${nombre})`);
  }
  return archivos;
}

const ENTIDADES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
};

function desescapar(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const cp =
        e[1] === "x" || e[1] === "X" ? Number.parseInt(e.slice(2), 16) : Number(e.slice(1));
      return String.fromCodePoint(cp);
    }
    return ENTIDADES[e] ?? m;
  });
}

/** El texto de un `<si>` o `<is>`: uno o varios `<t>`. */
function textos(xml: string): string {
  let s = "";
  for (const m of xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)) s += desescapar(m[1] ?? "");
  return s;
}

function columna(ref: string): number {
  const letras = /^[A-Z]+/.exec(ref)?.[0] ?? "";
  let n = 0;
  for (const c of letras) n = n * 26 + (c.charCodeAt(0) - 64);
  return n - 1;
}

/** Las filas de una hoja, a partir de su XML y de las cadenas compartidas del libro. */
export function leerHoja(hojaXml: string, compartidas: readonly string[]): string[][] {
  const filas: string[][] = [];
  for (const f of hojaXml.matchAll(/<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const fila: string[] = [];
    for (const c of (f[1] ?? "").matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = c[1] ?? "";
      const cuerpo = c[2] ?? "";
      const ref = /\br="([A-Z]+\d+)"/.exec(attrs)?.[1];
      const tipo = /\bt="(\w+)"/.exec(attrs)?.[1];
      const v = /<v>([\s\S]*?)<\/v>/.exec(cuerpo)?.[1];
      let valor = "";
      if (tipo === "s") valor = compartidas[Number(v)] ?? "";
      else if (tipo === "inlineStr") valor = textos(cuerpo);
      else if (v !== undefined) valor = desescapar(v);
      const i = ref ? columna(ref) : fila.length;
      while (fila.length < i) fila.push("");
      fila[i] = valor;
    }
    filas.push(fila);
  }
  return filas;
}

/** Las hojas de un .xlsx, por nombre y en orden. */
export function leerXlsx(archivo: Uint8Array): Map<string, string[][]> {
  const zip = leerZip(archivo);
  const texto = (nombre: string) => {
    const a = zip.get(nombre);
    return a ? new TextDecoder().decode(a) : "";
  };
  const compartidas = [...texto("xl/sharedStrings.xml").matchAll(/<si>([\s\S]*?)<\/si>/g)].map(
    (m) => textos(m[1] ?? ""),
  );
  const rels = new Map<string, string>();
  for (const m of texto("xl/_rels/workbook.xml.rels").matchAll(/<Relationship\b([^>]*)\/?>/g)) {
    const id = /\bId="([^"]+)"/.exec(m[1] ?? "")?.[1];
    const destino = /\bTarget="([^"]+)"/.exec(m[1] ?? "")?.[1];
    if (id && destino) rels.set(id, destino.replace(/^\/?(xl\/)?/, "xl/"));
  }
  const hojas = new Map<string, string[][]>();
  for (const m of texto("xl/workbook.xml").matchAll(/<sheet\b([^>]*)\/?>/g)) {
    const nombre = desescapar(/\bname="([^"]+)"/.exec(m[1] ?? "")?.[1] ?? "");
    const id = /\br:id="([^"]+)"/.exec(m[1] ?? "")?.[1];
    const ruta = id ? rels.get(id) : undefined;
    if (ruta) hojas.set(nombre, leerHoja(texto(ruta), compartidas));
  }
  return hojas;
}

/** Filas como objetos por el nombre de la columna (la primera fila es el encabezado). */
export function conEncabezado(filas: readonly string[][]): Record<string, string>[] {
  const [encabezado, ...resto] = filas;
  if (!encabezado) return [];
  return resto
    .filter((f) => f.some((c) => c !== ""))
    .map((f) => Object.fromEntries(encabezado.map((col, i) => [col.trim(), f[i] ?? ""])));
}
