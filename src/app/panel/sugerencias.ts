/** Lo que ya cargaste antes, para sugerirlo mientras escribís el Concepto. */
import type { Fila } from "../../data";
import { type Fecha, mesDe, sumarMeses } from "../../domain";
import { plain } from "../ds/util";

/** «  Café   Martínez » y «cafe martinez» son el mismo nombre. */
const clave = (s: string) => plain(s).trim().replace(/\s+/g, " ");

/**
 * Los nombres que usaste, sin repetir: primero los que más cargás ahora (este mes y los dos anteriores), después los que
 * más cargaste en total. Las filas vienen de la más nueva a la más vieja: queda como lo escribiste la última vez.
 */
export function nombresUsados(
  filas: readonly Pick<Fila<"movimientos">, "descripcion" | "fecha">[],
  hoy: Fecha,
): string[] {
  const desde = `${sumarMeses(mesDe(hoy), -2)}-01`;
  const usos = new Map<string, { nombre: string; ahora: number; total: number }>();
  for (const f of filas) {
    const k = clave(f.descripcion);
    if (!k) continue;
    const u = usos.get(k) ?? { nombre: f.descripcion.trim(), ahora: 0, total: 0 };
    u.total += 1;
    if (f.fecha >= desde) u.ahora += 1;
    usos.set(k, u);
  }
  return [...usos.values()]
    .sort((a, b) => b.ahora - a.ahora || b.total - a.total)
    .map((u) => u.nombre);
}

/**
 * Qué sugerir para lo escrito: los que empiezan así, después los que tienen una palabra que empieza así y al final los que
 * lo tienen en el medio, cada grupo en el orden de `nombres`. Vacío si no escribiste nada o si ya está escrito entero.
 */
export function sugerir(nombres: readonly string[], escrito: string, cuantas = 5): string[] {
  const q = clave(escrito);
  if (!q) return [];
  const grupos: [string[], string[], string[]] = [[], [], []];
  for (const n of nombres) {
    const k = clave(n);
    if (k.startsWith(q)) grupos[0].push(n);
    else if (k.includes(` ${q}`)) grupos[1].push(n);
    else if (k.includes(q)) grupos[2].push(n);
  }
  const salen = grupos.flat().slice(0, cuantas);
  return salen.length === 1 && salen[0] === escrito.trim() ? [] : salen;
}
