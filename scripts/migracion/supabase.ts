/**
 * PostgREST con la clave secreta de `.dev.vars` (salta RLS, por eso cada fila lleva su `owner_id`).
 * Upsert por id en lotes, limpieza de lo que una carga anterior dejó y ya no está en la hoja, y el
 * borrado de todo lo migrado. Solo toca filas con `origen = 'sheet'` del dueño.
 */
import { readFileSync } from "node:fs";
import { type Fila, type Filas, TABLAS, type TablaDeCarga } from "./filas";

export const SUPABASE_URL = "https://omddarsajjgyhezclhvn.supabase.co";
const LOTE = 500;

export function claveSecreta(archivo = ".dev.vars"): string {
  const vars = readFileSync(archivo, "utf8");
  const clave = /^SUPABASE_SECRET_KEY="?([^"\n]+)"?$/m.exec(vars)?.[1];
  if (!clave) throw new Error(`Falta SUPABASE_SECRET_KEY en ${archivo}`);
  return clave;
}

/** Un id armado por `uuidDe` (versión 5); los de la app y los de la base son aleatorios (versión 4). */
export function esDeLaMigracion(id: string): boolean {
  return id.charAt(14) === "5";
}

export class Rest {
  private readonly clave: string;
  private readonly owner: string;

  constructor(clave: string, owner: string) {
    this.clave = clave;
    this.owner = owner;
  }

  private async pedir(
    metodo: string,
    ruta: string,
    opciones: { cuerpo?: unknown; prefer?: string; rango?: [number, number] } = {},
  ): Promise<unknown> {
    const headers: Record<string, string> = {
      apikey: this.clave,
      "content-type": "application/json",
    };
    if (opciones.prefer) headers.prefer = opciones.prefer;
    if (opciones.rango) headers.range = `${opciones.rango[0]}-${opciones.rango[1]}`;
    const res = await fetch(`${SUPABASE_URL}/rest/v1/${ruta}`, {
      method: metodo,
      headers,
      ...(opciones.cuerpo === undefined ? {} : { body: JSON.stringify(opciones.cuerpo) }),
    });
    const texto = await res.text();
    if (!res.ok) throw new Error(`${metodo} ${ruta.split("?")[0]}: ${res.status} ${texto}`);
    return texto === "" ? null : JSON.parse(texto);
  }

  /** Todas las filas de una consulta del dueño, de a 1000. */
  async leer<T>(tabla: string, query: string): Promise<T[]> {
    const filas: T[] = [];
    for (let desde = 0; ; desde += 1000) {
      const pagina = (await this.pedir("GET", `${tabla}?owner_id=eq.${this.owner}&${query}`, {
        rango: [desde, desde + 999],
      })) as T[];
      filas.push(...pagina);
      if (pagina.length < 1000) return filas;
    }
  }

  async upsert(tabla: TablaDeCarga, filas: readonly Fila[]): Promise<void> {
    // PostgREST pide las mismas columnas en todo el lote: se sube por juego de columnas. Una columna que la
    // fila no trae (el medio que se eligió en la app) queda como está.
    const porColumnas = new Map<string, Fila[]>();
    for (const f of filas) {
      const clave = Object.keys(f).sort().join(",");
      porColumnas.set(clave, [...(porColumnas.get(clave) ?? []), f]);
    }
    for (const grupo of porColumnas.values()) {
      for (let i = 0; i < grupo.length; i += LOTE) {
        await this.pedir("POST", `${tabla}?on_conflict=id`, {
          cuerpo: grupo.slice(i, i + LOTE),
          prefer: "resolution=merge-duplicates,return=minimal",
        });
      }
    }
  }

  async borrarIds(tabla: TablaDeCarga, ids: readonly string[]): Promise<void> {
    for (let i = 0; i < ids.length; i += 100) {
      const lista = ids.slice(i, i + 100).join(",");
      await this.pedir("DELETE", `${tabla}?owner_id=eq.${this.owner}&id=in.(${lista})`);
    }
  }

  /** Los ids de lo migrado que hay hoy en cada tabla. */
  async idsMigrados(tabla: TablaDeCarga): Promise<string[]> {
    if (tabla === "fijo_montos") {
      // Sin columna origen: son de la migración los de un fijo de la hoja con id determinístico (UUID v5). Un
      // monto cargado a mano en la app sobre ese fijo (un aumento) tiene id aleatorio (v4) y no se toca.
      const filas = await this.leer<{ id: string }>(
        "fijo_montos",
        "select=id,fijos!inner(origen)&fijos.origen=eq.sheet",
      );
      return filas.map((f) => f.id).filter(esDeLaMigracion);
    }
    const filas = await this.leer<{ id: string }>(tabla, "select=id&origen=eq.sheet");
    return filas.map((f) => f.id);
  }

  /**
   * Borra lo migrado que ya no viene (de atrás para adelante, así nada queda apuntando a una fila borrada) y
   * después sube todo. Primero borrar: una fila vieja puede ocupar una clave única de una nueva (el número de
   * una factura). Devuelve cuántas filas borró por tabla.
   */
  async cargar(filas: Filas): Promise<Record<TablaDeCarga, number>> {
    const borradas = {} as Record<TablaDeCarga, number>;
    for (const t of [...TABLAS].reverse()) {
      const nuevos = new Set(filas[t].map((f) => f.id));
      const viejos = (await this.idsMigrados(t)).filter((id) => !nuevos.has(id));
      await this.borrarIds(t, viejos);
      borradas[t] = viejos.length;
    }
    for (const t of TABLAS) await this.upsert(t, filas[t]);
    return borradas;
  }

  /** Borra todo lo migrado del dueño. Los montos de los fijos se van con su fijo (cascade). */
  async borrarTodo(): Promise<Record<string, number>> {
    const r: Record<string, number> = {};
    for (const t of [...TABLAS].reverse()) {
      if (t === "fijo_montos") continue;
      const borradas = (await this.pedir(
        "DELETE",
        `${t}?owner_id=eq.${this.owner}&origen=eq.sheet&select=id`,
        { prefer: "return=representation" },
      )) as unknown[];
      r[t] = borradas.length;
    }
    return r;
  }
}
