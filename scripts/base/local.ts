/**
 * La base entera en memoria, armada con las migraciones del repo (Postgres 17, como producción): para probar una
 * migración, los permisos o un respaldo sin tocar los datos reales. No necesita red ni claves.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";

const MIGRACIONES = join(import.meta.dirname, "../../supabase/migrations");

/**
 * Lo que Supabase ya trae y las migraciones dan por hecho: los roles, `auth.users`, `auth.uid()` y sus permisos, y pgcrypto. PGlite no
 * tiene ni Vault ni `pg_net`: acá Vault es una tabla y `net.http_post` anota el pedido en `net.pedidos` sin mandar nada.
 */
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
  create schema extensions;
  create extension pgcrypto with schema extensions;
  grant usage on schema extensions to anon, authenticated, service_role;
  create schema vault;
  create table vault.decrypted_secrets (name text primary key, decrypted_secret text not null);
  create schema net;
  create table net.pedidos (id bigint generated always as identity, url text, body jsonb, headers jsonb);
  create function net.http_post(
    url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 2000
  ) returns bigint language sql as $$
    insert into net.pedidos (url, body, headers) values (url, body, headers) returning id
  $$;
  set timezone = 'UTC';
`;

/** La que PGlite no tiene: su lugar lo ocupa la imitación de arriba. */
const SIN_PG_NET = /^create extension if not exists pg_net .*;$/m;

/** Las migraciones del repo, en orden: `20261217003317_base`. */
export const migraciones = () =>
  readdirSync(MIGRACIONES)
    .filter((f) => f.endsWith(".sql"))
    .sort()
    .map((f) => f.replace(/\.sql$/, ""));

/** Aplica las migraciones, cada una entera o nada, como en producción. */
export async function migrar(db: PGlite, nombres: readonly string[]) {
  for (const m of nombres) {
    const sql = readFileSync(join(MIGRACIONES, `${m}.sql`), "utf8").replace(SIN_PG_NET, "");
    try {
      await db.transaction((tx) => tx.exec(sql));
    } catch (error) {
      throw new Error(`Falló la migración ${m}: ${(error as Error).message}`);
    }
  }
}

export async function baseLocal(nombres: readonly string[] = migraciones()): Promise<PGlite> {
  const db = await PGlite.create({ extensions: { pgcrypto } });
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
