import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { CRIPTO_DEL_MERCADO } from "../../src/app/cripto";
import { baseLocal, comoUsuario, type Sql } from "./local";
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
    const rechazo = /row-level security|permission denied|no está en tus personas/;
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

  it("toda referencia entre tablas con dueño incluye al dueño", async () => {
    const sin = await consulta(
      `select conname from pg_constraint k
       where contype = 'f' and connamespace = 'public'::regnamespace
         and 2 = (select count(*) from pg_attribute a
                  where a.attrelid in (k.conrelid, k.confrelid) and a.attname = 'owner_id' and k.conrelid <> k.confrelid)
         and not exists (select 1 from pg_attribute a
                  where a.attrelid = k.conrelid and a.attname = 'owner_id' and a.attnum = any (k.conkey))
       or conname = 'operaciones_parte_de_fkey' and cardinality(conkey) <> 2`,
    );
    expect(sin).toEqual([]);
  });

  it("nadie ata lo suyo a algo de la otra", async () => {
    const casos = [
      ["movimientos", "medio_id", 4],
      ["movimientos", "pagado_por", 1],
      ["saldos", "cuenta_id", 2],
      ["medios_de_pago", "cuenta_id", 2],
      ["fijo_montos", "fijo_id", 6],
      ["pagos_entre_personas", "persona_id", 1],
      ["facturas", "cliente_id", 12],
      ["operaciones", "plataforma_id", 14],
      ["operaciones", "parte_de", 15],
    ] as const;
    // lo que hay que cambiar junto con la columna para que solo quede en juego la referencia
    const aparte: Record<string, string> = {
      "movimientos.pagado_por": ", medio_id = null",
      "medios_de_pago.cuenta_id": ", tipo = 'saldo', dia_cierre = null",
      "saldos.cuenta_id": ", fecha = '2026-11-01'",
      "fijo_montos.fijo_id": ", mes = '2026-11'",
    };
    for (const [tabla, columna, n] of casos) {
      const atar = (id: string) =>
        comoUsuario(db, OTRA, (sql) =>
          sql(
            `update public.${tabla} set ${columna} = $1${aparte[`${tabla}.${columna}`] ?? ""} returning 1`,
            [id],
          ),
        );
      await expect(atar(idDe(UNA, n)), `${tabla}.${columna}`).rejects.toThrow("foreign key");
      expect(await atar(idDe(OTRA, n)), `${tabla}.${columna}`).toHaveLength(1);
    }
  });

  it("nadie divide un gasto con una persona de la otra", async () => {
    for (const t of ["movimientos", "fijos", "planes_de_cuotas"]) {
      const dividir = (id: string) =>
        comoUsuario(db, OTRA, (sql) =>
          sql(
            `update public.${t} set reparto = 'mitad', reparto_con = array[$1::uuid] returning 1`,
            [id],
          ),
        );
      await expect(dividir(idDe(UNA, 1)), t).rejects.toThrow("no está en tus personas");
      expect(await dividir(idDe(OTRA, 1)), t).toHaveLength(1);
    }
  });

  it("borrar una fila con el id de otra ajena no le pisa la papelera", async () => {
    const id = idDe(UNA, 18); // lo que UNA tiene en su papelera
    const quedan = await comoUsuario(db, OTRA, async (sql) => {
      await sql(
        `insert into public.movimientos (id, tipo, descripcion, fecha, monto, mes_impacto)
         values ($1, 'gasto', 'Pisar', '2026-12-01', 1, '2026-12')`,
        [id],
      );
      await sql("delete from public.movimientos where id = $1", [id]);
      await db.exec("reset role");
      return sql(
        "select owner_id, fila ->> 'descripcion' as que from public.papelera where fila_id = $1 order by 1",
        [id],
      );
    });
    expect(quedan).toEqual([
      { owner_id: UNA, que: null },
      { owner_id: OTRA, que: "Pisar" },
    ]);
  });

  it("lo que borra una vuelve entero con «restaurar»", async () => {
    const vuelta = await comoUsuario(db, UNA, async (sql) => {
      const antes = await sql("select * from public.fijo_montos");
      await sql("delete from public.fijos");
      expect(await sql("select 1 from public.fijo_montos")).toEqual([]);
      await sql("select public.restaurar('fijos', $1)", [idDe(UNA, 6)]);
      return [antes, await sql("select * from public.fijo_montos")];
    });
    expect(vuelta[1]).toEqual(vuelta[0]);
  });

  it("borrar una cuenta de usuario se lleva todo lo suyo y nada de la otra", async () => {
    await db.exec("begin");
    try {
      await db.query("delete from auth.users where id = $1", [UNA]);
      for (const t of conDueno) {
        const quedan = await consulta<{ owner_id: string }>(`select owner_id from public.${t}`);
        expect([...new Set(quedan.map((q) => q.owner_id))], t).toEqual([OTRA]);
      }
    } finally {
      await db.exec("rollback");
    }
  });

  it("al catálogo de activos entra solo lo que arma la app", async () => {
    const alta = (a: Record<string, unknown>) =>
      comoUsuario(db, OTRA, (sql) =>
        sql(
          `insert into public.activos (id, ticker, nombre, clase, moneda, logo_url, ids_proveedor)
           values (gen_random_uuid(), $1, $2, $3, $4, $5, $6) returning 1`,
          [
            a.ticker,
            a.nombre,
            a.clase,
            a.moneda,
            a.logo_url ?? null,
            JSON.stringify(a.ids_proveedor),
          ],
        ),
      );
    const cedear = {
      ticker: "KO",
      nombre: "KO",
      clase: "cedear",
      moneda: "ARS",
      ids_proveedor: { data912: "KO", parqet: "KO" },
    };
    expect(await alta(cedear)).toHaveLength(1);
    for (const { coingecko, precio: _, ...c } of CRIPTO_DEL_MERCADO)
      expect(
        await alta({ ...c, moneda: "USD", ids_proveedor: { coingecko } }),
        c.ticker,
      ).toHaveLength(1);
    for (const mal of [
      { nombre: "Coca" },
      { logo_url: "https://ejemplo.test/x.png" },
      { ids_proveedor: { data912: "PEP", parqet: "KO" } },
      { clase: "cripto", moneda: "USD", ids_proveedor: { coingecko: "bitcoin" } },
    ])
      await expect(alta({ ...cedear, ...mal }), JSON.stringify(mal)).rejects.toThrow(
        "row-level security",
      );
  });

  it("una invitación la ve quien invita y nadie la escribe desde la app", async () => {
    const [mia] = await comoUsuario(db, UNA, (sql) =>
      sql<{ persona_id: string; token: string }>(
        "select persona_id, token from public.invitaciones",
      ),
    );
    expect(mia).toEqual({ persona_id: idDe(UNA, 1), token: "aaaaaaaa".repeat(6) });
    for (const p of ["insert", "update", "delete"])
      expect(await puede("invitaciones", p), p).toBe(false);
  });

  it("si se borra la cuenta invitada, la ficha queda y vuelve a estar sin cuenta", async () => {
    await db.exec("begin");
    try {
      await db.query(
        "update public.invitaciones set usuario_id = $1, token = null, usada_at = now() where owner_id = $2",
        [OTRA, UNA],
      );
      await db.query("delete from auth.users where id = $1", [OTRA]);
      expect(
        await consulta(
          "select persona_id, usuario_id from public.invitaciones where owner_id = $1",
          [UNA],
        ),
      ).toEqual([{ persona_id: idDe(UNA, 1), usuario_id: null }]);
    } finally {
      await db.exec("rollback");
    }
  });

  it("la app no puede vaciar tablas, tampoco las que se creen después", async () => {
    await db.exec("begin; create table public.nueva (id uuid)");
    try {
      for (const t of [...tablas, "nueva"])
        for (const rol of ["anon", "authenticated"])
          for (const p of ["truncate", "references", "trigger", "maintain"])
            expect(await puede(t, p, rol), `${t} ${rol} ${p}`).toBe(false);
    } finally {
      await db.exec("rollback");
    }
  });

  // lo que da un navegador al activar los avisos; `n` cambia la dirección
  const activar = (
    sql: Sql,
    n: string,
    reemplaza: string | null = null,
    host = "fcm.googleapis.com",
  ) =>
    sql<{ id: string }>(
      "select public.guardar_dispositivo($1, $2, $3, 'Chrome en Mac', $4) as id",
      [`https://${host}/fcm/send/${n}`, "q".repeat(87), "b".repeat(22), reemplaza],
    ).then((r) => r[0]?.id);

  it("de un dispositivo la app ve el nombre y las fechas, nunca la dirección ni las claves", async () => {
    expect(
      await comoUsuario(db, UNA, (sql) =>
        sql("select id, nombre, ultimo_at from public.dispositivos"),
      ),
    ).toEqual([{ id: idDe(UNA, 23), nombre: "iPhone", ultimo_at: null }]);
    for (const c of ["endpoint", "p256dh", "auth", "owner_id", "*"])
      await expect(
        comoUsuario(db, UNA, (sql) => sql(`select ${c} from public.dispositivos`)),
        c,
      ).rejects.toThrow("permission denied");
    for (const p of ["insert", "update"]) expect(await puede("dispositivos", p), p).toBe(false);
  });

  it("cada una saca solo sus dispositivos", async () => {
    const sacar = (quien: string) =>
      comoUsuario(db, quien, (sql) =>
        sql("delete from public.dispositivos where id = $1 returning id", [idDe(UNA, 23)]),
      );
    expect(await sacar(OTRA)).toEqual([]);
    expect(await sacar(UNA)).toHaveLength(1);
  });

  it("guardar un dispositivo: el mismo no se repite, y el que cambió reemplaza solo a uno propio", async () => {
    await comoUsuario(db, UNA, async (sql) => {
      const id = await activar(sql, "x");
      expect(await activar(sql, "x")).toBe(id);
      const otro = await activar(sql, "y", id);
      expect(otro).not.toBe(id);
      // el de la otra no se va, aunque se sepa su id
      await activar(sql, "z", idDe(OTRA, 23));
      await db.exec("reset role");
      const quedan = await sql<{ e: string }>(
        "select owner_id || ' ' || endpoint as e from public.dispositivos order by 1",
      );
      expect(quedan.map((q) => q.e)).toEqual([
        `${UNA} https://fcm.googleapis.com/fcm/send/y`,
        `${UNA} https://fcm.googleapis.com/fcm/send/z`,
        `${UNA} https://web.push.apple.com/aaaaaaaa`,
        `${OTRA} https://web.push.apple.com/bbbbbbbb`,
      ]);
    });
  });

  it("si en el mismo navegador entra la otra, el dispositivo pasa a ser suyo y empieza de cero", async () => {
    await comoUsuario(db, OTRA, async (sql) => {
      await db.exec("reset role");
      await sql(
        "update public.dispositivos set endpoint = 'https://fcm.googleapis.com/fcm/send/x', ultimo_at = now() where owner_id = $1",
        [UNA],
      );
      await db.exec("set local role authenticated");
      const id = await activar(sql, "x");
      expect(id).not.toBe(idDe(UNA, 23));
      await db.exec("reset role");
      expect(
        await sql("select owner_id, ultimo_at, nombre from public.dispositivos where id = $1", [
          id,
        ]),
      ).toEqual([{ owner_id: OTRA, ultimo_at: null, nombre: "Chrome en Mac" }]);
      expect(await sql("select 1 from public.dispositivos where owner_id = $1", [UNA])).toEqual([]);
    });
  });

  it("la dirección de un dispositivo es solo de Apple, Google, Mozilla o Microsoft", async () => {
    const con = (host: string) => comoUsuario(db, UNA, (sql) => activar(sql, "x", null, host));
    for (const host of [
      "web.push.apple.com",
      "fcm.googleapis.com",
      "updates.push.services.mozilla.com",
      "wns2-par02p.notify.windows.com",
    ])
      expect(await con(host), host).toBeTruthy();
    for (const host of [
      "ejemplo.test",
      "fcm.googleapis.com.ejemplo.test",
      "ejemplo.test/fcm.googleapis.com",
      "ejemplo.test#.push.apple.com",
      "malpush.apple.com",
      "yo@fcm.googleapis.com",
      "fcm.googleapis.com:8080",
      "fcm.googleapis.com@ejemplo.test",
      "notify.windows.com",
      "127.0.0.1",
    ])
      await expect(con(host), host).rejects.toThrow("check constraint");
    await expect(comoUsuario(db, null, (sql) => activar(sql, "x"))).rejects.toThrow(
      "permission denied",
    );
  });

  it("sumar un pago al fijo: una sola vez cada uno, y un mes sin monto propio arranca de cero", async () => {
    const f = idDe(UNA, 6); // Luz, con 300 desde enero
    const sumar = async (id: string, monto: string, mes: string) =>
      (
        await consulta<{ v: boolean }>(
          "select public.sumar_pago($1, $2, '2026-02-10', $3, 'ARS', 'nombre:luz', $4, $5) as v",
          [UNA, id, monto, f, mes],
        )
      )[0]?.v;
    const montos = () =>
      consulta<{ m: string }>(
        "select mes || ' ' || trim_scale(monto) || case when solo_ese_mes then ' solo' else '' end as m from public.fijo_montos where fijo_id = $1 order by mes, solo_ese_mes",
        [f],
      ).then((x) => x.map((r) => r.m));
    await db.exec("begin; set local role service_role");
    try {
      expect(await sumar("mail:a", "10.10", "2026-02")).toBe(true);
      expect(await sumar("mail:b", "20.20", "2026-02")).toBe(true);
      expect(await sumar("mail:b", "20.20", "2026-02")).toBe(false);
      expect(await sumar("mail:c", "5", "2026-01")).toBe(true);
      expect(await montos()).toEqual(["2026-01 305", "2026-02 30.3"]);
      // con un «solo ese mes», que es el que rige, suma ahí
      await db.query(
        "insert into public.fijo_montos (owner_id, fijo_id, mes, monto, solo_ese_mes) values ($1, $2, '2026-02', 100, true)",
        [UNA, f],
      );
      expect(await sumar("mail:d", "1", "2026-02")).toBe(true);
      expect(await montos()).toEqual(["2026-01 305", "2026-02 30.3", "2026-02 101 solo"]);
    } finally {
      await db.exec("rollback");
    }
  });

  it("sumar un pago al fijo de otra persona no anota ni suma nada", async () => {
    await db.exec("begin");
    try {
      await expect(
        db.query(
          "select public.sumar_pago($1, 'mail:x', '2026-02-10', 1, 'ARS', 'nombre:luz', $2, '2026-02')",
          [OTRA, idDe(UNA, 6)],
        ),
      ).rejects.toThrow("foreign key");
    } finally {
      await db.exec("rollback");
    }
    await expect(
      comoUsuario(db, UNA, (sql) =>
        sql(
          "select public.sumar_pago($1, 'mail:x', '2026-02-10', 1, 'ARS', 'nombre:luz', $2, '2026-02')",
          [UNA, idDe(UNA, 6)],
        ),
      ),
    ).rejects.toThrow("permission denied");
  });

  it("las funciones que saltean los permisos son solo las revisadas", async () => {
    const abiertas = await consulta<{ f: string }>(
      `select proname::text as f from pg_proc
       where pronamespace = 'public'::regnamespace and prosecdef
         and (has_function_privilege('authenticated', oid, 'execute') or has_function_privilege('anon', oid, 'execute'))
       order by 1`,
    );
    // las del panel de administración, en admin.test.ts
    expect(abiertas.map((x) => x.f).filter((f) => !f.startsWith("admin_"))).toEqual([
      // las del grupo, en grupo.test.ts
      "borrar_gasto",
      "borrar_pago",
      "crear_grupo",
      "guardar_dispositivo",
      "guardar_gasto",
      "guardar_pago",
      "ligar_pago",
      "mis_grupos",
      "registrar_uso",
      "restaurar",
      "restaurar_gasto",
      "restaurar_pago",
      "sacar_del_grupo",
      "soy_admin",
    ]);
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
