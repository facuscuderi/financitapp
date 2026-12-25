/**
 * La base entera en memoria, armada con las migraciones del repo (Postgres 17, como producción): para probar una
 * migración, los permisos o un respaldo sin tocar los datos reales. No necesita red ni claves.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";

const MIGRACIONES = join(import.meta.dirname, "../../supabase/migrations");

/** Lo que Supabase ya trae y las migraciones dan por hecho: los roles, `auth.users`, `auth.uid()` y sus permisos. */
const SUPABASE = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key, email text, created_at timestamptz not null default now());
  create function auth.uid() returns uuid language sql stable as $$
    select (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid
  $$;
  grant usage on schema auth, public to anon, authenticated, service_role;
  alter default privileges in schema public
    grant truncate, references, trigger, maintain on tables to anon, authenticated, service_role;
  set timezone = 'UTC';
`;

/** Las migraciones del repo, en orden: `20261217003317_base`. */
export const migraciones = () =>
  readdirSync(MIGRACIONES)
    .filter((f) => f.endsWith(".sql"))
    .sort()
    .map((f) => f.replace(/\.sql$/, ""));

/** Aplica las migraciones, cada una entera o nada, como en producción. */
export async function migrar(db: PGlite, nombres: readonly string[]) {
  for (const m of nombres) {
    const sql = readFileSync(join(MIGRACIONES, `${m}.sql`), "utf8");
    try {
      await db.transaction((tx) => tx.exec(sql));
    } catch (error) {
      throw new Error(`Falló la migración ${m}: ${(error as Error).message}`);
    }
  }
}

export async function baseLocal(nombres: readonly string[] = migraciones()): Promise<PGlite> {
  const db = await PGlite.create();
  await db.exec(SUPABASE);
  await migrar(db, nombres);
  return db;
}

export type Sql = <T>(sql: string, valores?: unknown[]) => Promise<T[]>;

/** Corre `fn` como lo haría la API con la sesión de ese usuario (sin usuario, `anon`). Después deshace todo. */
export async function comoUsuario<T>(
  db: PGlite,
  usuario: string | null,
  fn: (sql: Sql) => Promise<T>,
): Promise<T> {
  await db.exec("begin");
  try {
    await db.query("select set_config('request.jwt.claims', $1, true)", [
      usuario ? JSON.stringify({ sub: usuario }) : "",
    ]);
    await db.exec(`set local role ${usuario ? "authenticated" : "anon"}`);
    return await fn(async <R>(sql: string, valores?: unknown[]) => {
      return (await db.query<R>(sql, valores)).rows;
    });
  } finally {
    await db.exec("rollback");
  }
}
