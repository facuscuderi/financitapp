import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { baseLocal, comoUsuario } from "./local";
import { enOrden, restaurar } from "./restaurar";
import { conDueno, idDe, OTRA, sembrar, UNA } from "./sembrar";
import { TABLAS, type Volcado, volcar } from "./tablas";

let db: PGlite;
let tablas: string[];

const consulta = async <T>(sql: string, valores?: unknown[]) =>
  (await db.query<T>(sql, valores)).rows;

/** Si la app (con sesión) tiene ese permiso sobre la tabla. */
const puede = async (tabla: string, permiso: string, rol = "authenticated") =>
  (
    await consulta<{ si: boolean }>("select has_table_privilege($1, $2, $3) as si", [
      rol,
      `public.${tabla}`,
      permiso,
    ])
  )[0]?.si;

beforeAll(async () => {
  db = await baseLocal();
  await sembrar(db);
  tablas = (await consulta<{ tabla: string }>(TABLAS)).map((t) => t.tabla);
}, 60_000);
afterAll(() => db.close());

describe("permisos entre dos personas", () => {
  it("las filas de prueba cubren todas las tablas con dueño", async () => {
    const reales = await consulta<{ t: string }>(
      `select table_name::text as t from information_schema.columns
       where table_schema = 'public' and column_name = 'owner_id'`,
    );
    expect([...conDueno].sort()).toEqual(reales.map((r) => r.t).sort());
  });

  it("todas las tablas tienen RLS", async () => {
    const sin = await consulta(
      "select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity",
    );
    expect(sin).toEqual([]);
  });

  it("sin sesión no se puede leer ni escribir nada", async () => {
    for (const t of tablas)
      for (const p of ["select", "insert", "update", "delete"])
        expect(await puede(t, p, "anon"), `${t} ${p}`).toBe(false);
  });

  it("cada una ve lo suyo y nada de la otra", async () => {
    for (const t of conDueno) {
      if (!(await puede(t, "select"))) continue;
      const vistas = await comoUsuario(db, OTRA, (sql) =>
        sql<{ owner_id: string }>(`select owner_id from public.${t}`),
      );
      expect([...new Set(vistas.map((v) => v.owner_id))], t).toEqual([OTRA]);
    }
    const perfiles = await comoUsuario(db, OTRA, (sql) => sql("select id from public.perfiles"));
    expect(perfiles).toEqual([{ id: OTRA }]);
  });

  it("nadie cambia ni borra lo de la otra", async () => {
    for (const t of conDueno) {
      // sin poder leer la tabla, tampoco se puede filtrar por dueño
      if (!(await puede(t, "select"))) continue;
      if (await puede(t, "update"))
        expect(
          await comoUsuario(db, OTRA, (sql) =>
            sql(`update public.${t} set owner_id = owner_id where owner_id = $1 returning 1`, [
              UNA,
            ]),
          ),
          t,
        ).toEqual([]);
      if (await puede(t, "delete"))
        expect(
          await comoUsuario(db, OTRA, (sql) =>
            sql(`delete from public.${t} where owner_id = $1 returning 1`, [UNA]),
          ),
          t,
        ).toEqual([]);
    }
  });

  it("nadie carga ni pasa una fila a nombre de la otra", async () => {
    const rechazo = /row-level security|permission denied/;
    for (const t of conDueno) {
      const copiar = comoUsuario(db, OTRA, (sql) =>
        sql(
          `insert into public.${t} select (jsonb_populate_record(null::public.${t},
             to_jsonb(x) || jsonb_build_object('owner_id', $1::text, 'id', gen_random_uuid()))).*
           from public.${t} x`,
          [UNA],
        ),
      );
      await expect(copiar, `insert ${t}`).rejects.toThrow(rechazo);
      const pasar = comoUsuario(db, OTRA, (sql) =>
        sql(`update public.${t} set owner_id = $1`, [UNA]),
      );
      await expect(pasar, `update ${t}`).rejects.toThrow(rechazo);
    }
  });

  it("nadie restaura lo que borró la otra", async () => {
    await expect(
      comoUsuario(db, OTRA, (sql) =>
        sql("select public.restaurar('movimientos', $1)", [idDe(UNA, 18)]),
      ),
    ).rejects.toThrow("Ya no está en la papelera");
  });

  it("las funciones que saltean los permisos son solo las revisadas", async () => {
    const abiertas = await consulta<{ f: string }>(
      `select proname::text as f from pg_proc
       where pronamespace = 'public'::regnamespace and prosecdef
         and (has_function_privilege('authenticated', oid, 'execute') or has_function_privilege('anon', oid, 'execute'))
       order by 1`,
    );
    expect(abiertas.map((x) => x.f)).toEqual(["registrar_uso", "restaurar"]);
  });
});

describe("respaldo", () => {
  it("restaura las mismas filas, con la plata exacta y sin tocar la papelera", async () => {
    const antes = await consulta<Volcado>(volcar(tablas));
    await db.exec("delete from public.movimientos; update public.saldos set monto = 1");
    await restaurar(db, antes);
    expect(await consulta<Volcado>(volcar(tablas))).toEqual(antes);
    expect(antes.find((v) => v.tabla === "operaciones")?.filas).toContain("0.123456789012");
  });

  it("carga primero lo que otras tablas necesitan", () => {
    const orden = enOrden(
      ["a", "b", "c"],
      [
        { de: "a", a: "b" },
        { de: "b", a: "c" },
      ],
    );
    expect(orden).toEqual(["c", "b", "a"]);
    expect(() =>
      enOrden(
        ["a", "b"],
        [
          { de: "a", a: "b" },
          { de: "b", a: "a" },
        ],
      ),
    ).toThrow("a, b");
  });
});
