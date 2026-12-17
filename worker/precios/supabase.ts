/**
 * Acceso mínimo a Supabase desde el Worker, por PostgREST con la clave secreta (service role).
 * Solo lo usan los crons para escribir datos de mercado y leer el catálogo de activos. La clave
 * vive como secreto del Worker (`SUPABASE_SECRET_KEY`); sin ella, los crons saltean la base.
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

function headers(cfg: ConfigSupabase): Record<string, string> {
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
