/**
 * PostgREST con la clave secreta de `.dev.vars` (nunca en el repo). La clave saltea RLS, así que
 * cada fila del usuario lleva su `owner_id` explícito: el de Facu.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

export const SUPABASE_URL = "https://omddarsajjgyhezclhvn.supabase.co";
/** facundoscuderi00@gmail.com, dueño de los datos (ver CLAUDE.md). */
export const OWNER_ID = "3520fc22-63a2-4fdf-9904-2d5d783479fa";

function clave(): string {
  const ruta = join(import.meta.dirname, "../../../.dev.vars");
  const vars = readFileSync(ruta, "utf8");
  const c = /^SUPABASE_SECRET_KEY="?([^"\n]+)"?$/m.exec(vars)?.[1];
  if (!c) throw new Error("Falta SUPABASE_SECRET_KEY en .dev.vars");
  return c;
}

function headers(extra: Record<string, string> = {}): Record<string, string> {
  const c = clave();
  const h: Record<string, string> = { apikey: c, "content-type": "application/json", ...extra };
  if (!c.startsWith("sb_")) h.authorization = `Bearer ${c}`;
  return h;
}

async function pedir(ruta: string, init: RequestInit = {}): Promise<Response> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${ruta}`, init);
  if (!res.ok)
    throw new Error(`Supabase ${init.method ?? "GET"} ${ruta}: ${res.status} ${await res.text()}`);
  return res;
}

export async function seleccionar<T>(consulta: string): Promise<T[]> {
  const filas: T[] = [];
  // PostgREST corta en 1000 filas: se pagina con Range.
  for (let desde = 0; ; desde += 1000) {
    const res = await pedir(consulta, {
      headers: headers({ range: `${desde}-${desde + 999}`, "range-unit": "items" }),
    });
    const pagina = (await res.json()) as T[];
    filas.push(...pagina);
    if (pagina.length < 1000) return filas;
  }
}

export async function insertar<T>(
  tabla: string,
  filas: readonly Record<string, unknown>[],
  onConflict?: string,
): Promise<T[]> {
  const res: T[] = [];
  for (let i = 0; i < filas.length; i += 500) {
    const lote = filas.slice(i, i + 500);
    const r = await pedir(`${tabla}${onConflict ? `?on_conflict=${onConflict}` : ""}`, {
      method: "POST",
      headers: headers({
        prefer: `${onConflict ? "resolution=merge-duplicates," : ""}return=representation`,
      }),
      body: JSON.stringify(lote),
    });
    res.push(...((await r.json()) as T[]));
  }
  return res;
}

export async function borrar(consulta: string): Promise<number> {
  const r = await pedir(consulta, {
    method: "DELETE",
    headers: headers({ prefer: "return=representation" }),
  });
  return ((await r.json()) as unknown[]).length;
}

export async function actualizar(
  consulta: string,
  cambios: Record<string, unknown>,
): Promise<number> {
  const r = await pedir(consulta, {
    method: "PATCH",
    headers: headers({ prefer: "return=representation" }),
    body: JSON.stringify(cambios),
  });
  return ((await r.json()) as unknown[]).length;
}
