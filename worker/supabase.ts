/**
 * Acceso mínimo a Supabase desde el Worker, por PostgREST con la clave secreta (service role).
 * Lo usan los crons (datos de mercado, devengo de Nexo) y el atajo de Apple Pay. La clave vive como
 * secreto del Worker (`SUPABASE_SECRET_KEY`); sin ella, los crons saltean la base.
 * La clave secreta saltea RLS: toda fila que se escribe lleva su `owner_id` explícito.
 */

export interface ConfigSupabase {
  readonly url: string;
  readonly clave: string;
}

export function configSupabase(env: Env): ConfigSupabase | null {
  const clave = env.SUPABASE_SECRET_KEY;
  if (!env.SUPABASE_URL || !clave) return null;
  return { url: env.SUPABASE_URL.replace(/\/$/, ""), clave };
}

export function headers(cfg: ConfigSupabase): Record<string, string> {
  const h: Record<string, string> = { apikey: cfg.clave, "content-type": "application/json" };
  // Las claves nuevas (sb_secret_…) no son JWT: van solo en `apikey`.
  if (!cfg.clave.startsWith("sb_")) h.authorization = `Bearer ${cfg.clave}`;
  return h;
}

export async function seleccionar<T>(cfg: ConfigSupabase, consulta: string): Promise<T[]> {
  const res = await fetch(`${cfg.url}/rest/v1/${consulta}`, { headers: headers(cfg) });
  if (!res.ok) throw new Error(`Supabase ${consulta}: HTTP ${res.status} ${await res.text()}`);
  return res.json();
}

const PAGINA = 1000;

/** Todas las filas de una consulta, de a páginas (PostgREST corta en 1000). */
export async function seleccionarTodo<T>(cfg: ConfigSupabase, consulta: string): Promise<T[]> {
  const out: T[] = [];
  for (let desde = 0; ; desde += PAGINA) {
    const pagina = await seleccionar<T>(cfg, `${consulta}&limit=${PAGINA}&offset=${desde}`);
    out.push(...pagina);
    if (pagina.length < PAGINA) return out;
  }
}

/**
 * Inserta las filas que no existen por su clave (`onConflict`) y deja las que ya están como están.
 * Devuelve solo las insertadas: un pago que llega dos veces vuelve vacío la segunda.
 */
export async function insertarNuevas<T>(
  cfg: ConfigSupabase,
  tabla: string,
  filas: readonly Record<string, unknown>[],
  onConflict: string,
): Promise<T[]> {
  if (filas.length === 0) return [];
  const res = await fetch(`${cfg.url}/rest/v1/${tabla}?on_conflict=${onConflict}`, {
    method: "POST",
    headers: { ...headers(cfg), prefer: "resolution=ignore-duplicates,return=representation" },
    body: JSON.stringify(filas),
  });
  if (!res.ok) throw new Error(`Supabase insert ${tabla}: HTTP ${res.status} ${await res.text()}`);
  return res.json();
}

/** Inserta o actualiza filas por su clave (`onConflict`: columnas separadas por coma). */
export async function upsert(
  cfg: ConfigSupabase,
  tabla: string,
  filas: readonly Record<string, unknown>[],
  onConflict: string,
): Promise<void> {
  if (filas.length === 0) return;
  const res = await fetch(`${cfg.url}/rest/v1/${tabla}?on_conflict=${onConflict}`, {
    method: "POST",
    headers: { ...headers(cfg), prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify(filas),
  });
  if (!res.ok) throw new Error(`Supabase upsert ${tabla}: HTTP ${res.status} ${await res.text()}`);
}

/** Llama a una función de la base y devuelve lo que da. */
export async function llamar<T>(
  cfg: ConfigSupabase,
  funcion: string,
  args: Record<string, unknown>,
): Promise<T> {
  const res = await fetch(`${cfg.url}/rest/v1/rpc/${funcion}`, {
    method: "POST",
    headers: headers(cfg),
    body: JSON.stringify(args),
  });
  if (!res.ok) throw new Error(`Supabase ${funcion}: HTTP ${res.status} ${await res.text()}`);
  return res.json();
}

/** Cambia las filas que cumplen la consulta (`tabla?col=eq.x`) y las devuelve como quedaron. Ninguna: vuelve vacío. */
export async function actualizar<T>(
  cfg: ConfigSupabase,
  consulta: string,
  cambios: Record<string, unknown>,
): Promise<T[]> {
  const res = await fetch(`${cfg.url}/rest/v1/${consulta}`, {
    method: "PATCH",
    headers: { ...headers(cfg), prefer: "return=representation" },
    body: JSON.stringify(cambios),
  });
  if (!res.ok) throw new Error(`Supabase update: HTTP ${res.status} ${await res.text()}`);
  return res.json();
}

/** Borra las filas que cumplen la consulta. */
export async function borrarFilas(cfg: ConfigSupabase, consulta: string): Promise<void> {
  const res = await fetch(`${cfg.url}/rest/v1/${consulta}`, {
    method: "DELETE",
    headers: headers(cfg),
  });
  if (!res.ok) throw new Error(`Supabase delete: HTTP ${res.status} ${await res.text()}`);
}
