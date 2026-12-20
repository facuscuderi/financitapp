/**
 * Sacar de un PDF lo que necesita `leerFactura`: los textos de la primera página con su posición y el texto
 * del QR. Corre en el navegador (el PDF no se sube a ningún lado). pdf.js (`unpdf`) y el lector de QR (`jsqr`)
 * se cargan recién al soltar el primer PDF, en su propio pedazo.
 */
import type { Texto } from "./arca";

/** Operadores de pdf.js que pintan una imagen (paintImageXObject, paintInlineImageXObject). */
const PINTA_IMAGEN = new Set([85, 86]);

interface Imagen {
  width: number;
  height: number;
  /** 1: gris de 1 bit. 2: RGB. 3: RGBA. */
  kind?: number;
  data?: Uint8Array | Uint8ClampedArray;
  bitmap?: ImageBitmap;
}

/** Los píxeles RGBA de una imagen de pdf.js, venga como bitmap o como bytes. */
function rgba(img: Imagen): Uint8ClampedArray | null {
  const { width: w, height: h } = img;
  if (img.bitmap) {
    const c = new OffscreenCanvas(w, h);
    const ctx = c.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(img.bitmap, 0, 0);
    return ctx.getImageData(0, 0, w, h).data;
  }
  const d = img.data;
  if (!d) return null;
  if (img.kind === 3 || d.length === w * h * 4)
    return new Uint8ClampedArray(d.buffer, d.byteOffset, d.length);
  const out = new Uint8ClampedArray(w * h * 4);
  if (img.kind === 2 || d.length === w * h * 3) {
    for (let i = 0, j = 0; i < w * h; i++, j += 3) {
      out[i * 4] = d[j] ?? 0;
      out[i * 4 + 1] = d[j + 1] ?? 0;
      out[i * 4 + 2] = d[j + 2] ?? 0;
      out[i * 4 + 3] = 255;
    }
    return out;
  }
  // 1 bit por píxel, cada fila completa bytes
  const fila = Math.ceil(w / 8);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const bit = ((d[y * fila + (x >> 3)] ?? 0) >> (7 - (x & 7))) & 1;
      const v = bit ? 255 : 0;
      const k = (y * w + x) * 4;
      out[k] = v;
      out[k + 1] = v;
      out[k + 2] = v;
      out[k + 3] = 255;
    }
  return out;
}

export interface Contenido {
  textos: Texto[];
  qr: string | null;
}

/** Abre el PDF y devuelve los textos de la primera página y el QR, si alguna imagen lo es. Lanza si no es un PDF. */
export async function contenidoDePdf(bytes: Uint8Array): Promise<Contenido> {
  const [{ getDocumentProxy }, { default: jsQR }] = await Promise.all([
    import("unpdf"),
    import("jsqr"),
  ]);
  const pdf = await getDocumentProxy(bytes);
  try {
    const page = await pdf.getPage(1);
    const tc = await page.getTextContent();
    const textos: Texto[] = [];
    for (const it of tc.items)
      if ("str" in it && it.str.trim())
        textos.push({ x: it.transform[4] ?? 0, y: it.transform[5] ?? 0, s: it.str });

    let qr: string | null = null;
    const ops = await page.getOperatorList();
    for (let i = 0; i < ops.fnArray.length && !qr; i++) {
      if (!PINTA_IMAGEN.has(ops.fnArray[i] ?? -1)) continue;
      const nombre = ops.argsArray[i]?.[0];
      if (typeof nombre !== "string") continue;
      const objs = nombre.startsWith("g_") ? page.commonObjs : page.objs;
      const img = await new Promise<Imagen | null>((ok) => {
        try {
          objs.get(nombre, (x: Imagen) => ok(x));
        } catch {
          ok(null);
        }
      });
      // el QR de ARCA es chico y cuadrado; una página escaneada entera también se prueba, si no es gigante
      if (!img || img.width < 60 || img.height < 60 || img.width * img.height > 9_000_000) continue;
      const px = rgba(img);
      if (!px) continue;
      qr = jsQR(px, img.width, img.height)?.data ?? null;
    }
    return { textos, qr };
  } finally {
    void pdf.cleanup?.();
  }
}

/** Si el archivo parece un PDF (por el nombre, el tipo o los primeros bytes). */
export function esPdf(nombre: string, tipo: string, bytes: Uint8Array): boolean {
  const firma = String.fromCharCode(...bytes.slice(0, 5));
  return firma === "%PDF-" || (/\.pdf$/i.test(nombre) && tipo === "application/pdf");
}
