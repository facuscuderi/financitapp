import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { baseLocal, comoUsuario } from "./local";
import { conDueno, idDe, OTRA, sembrar, UNA } from "./sembrar";

/** Quien administra: una tercera cuenta, sin datos propios. */
const JEFA = "dddddddd-0000-4000-8000-000000000000";

let db: PGlite;
let funciones: { nombre: string; args: string }[];

beforeAll(async () => {
  db = await baseLocal();
  await sembrar(db);
  await db.query("insert into auth.users (id, email) values ($1, 'jefa@ejemplo.test')", [JEFA]);
  await db.query("insert into public.admins (user_id) values ($1)", [JEFA]);
  funciones = (
    await db.query<{ nombre: string; args: string }>(
      `select proname::text as nombre, pg_get_function_identity_arguments(oid) as args from pg_proc
       where pronamespace = 'public'::regnamespace and proname like 'admin\\_%' order by 1`,
    )
  ).rows;
}, 60_000);
afterAll(() => db.close());
beforeEach(() => db.exec("delete from public.aceptaciones; delete from public.admin_accesos"));

/** Contesta como lo hace la app, y queda guardado. */
async function contestar(quien: string, acepta: boolean, version = 1) {
  await db.query("select set_config('request.jwt.claims', $1, false)", [
    JSON.stringify({ sub: quien }),
  ]);
  await db.exec("set role authenticated");
  try {
    await db.query("insert into public.aceptaciones (version, acepta) values ($1, $2)", [
      version,
      acepta,
    ]);
  } finally {
    await db.exec("reset role; reset request.jwt.claims");
  }
}
const abierta = (hace = "0 minutes", admin = JEFA) =>
  db.query(
    "insert into public.admin_accesos (owner_id, admin_id, abierto_at) values ($1, $2, now() - $3::interval)",
    [UNA, admin, hace],
  );
const llamar = (quien: string | null, f: string, de?: string) =>
  comoUsuario(db, quien, (sql) => sql(`select * from public.${f}(${de ? `'${de}'` : ""})`));

const PLATA = [
  "admin_cierres_de_tarjeta",
  "admin_cuentas",
  "admin_facturas",
  "admin_fijo_montos",
  "admin_fijos",
  "admin_medios_de_pago",
  "admin_movimientos",
  "admin_operaciones",
  "admin_personas",
  "admin_planes_de_cuotas",
  "admin_plataformas",
  "admin_saldos",
];
const GENERAL = [
  "admin_activos",
  "admin_base",
  "admin_cargas",
  "admin_pantallas",
  "admin_resumen",
  "admin_tareas",
  "admin_usuarios",
];

describe("quién entra al panel", () => {
  it("las funciones son estas y ninguna más", () => {
    expect(funciones.map((f) => f.nombre)).toEqual([...PLATA, ...GENERAL, "admin_abrir"].sort());
  });

  it("a quien no es admin, todo le responde que no existe, también para lo suyo", async () => {
    await contestar(UNA, true);
    await abierta("0 minutes", OTRA);
    for (const f of funciones)
      for (const de of [UNA, OTRA])
        await expect(llamar(OTRA, f.nombre, f.args ? de : undefined), f.nombre).rejects.toThrow(
          "No encontrado",
        );
    expect(await llamar(OTRA, "soy_admin")).toEqual([{ soy_admin: false }]);
    expect(await llamar(JEFA, "soy_admin")).toEqual([{ soy_admin: true }]);
  });

  it("sin sesión no se puede llamar a ninguna", async () => {
    for (const f of [...funciones, { nombre: "soy_admin", args: "" }])
      await expect(llamar(null, f.nombre, f.args ? UNA : undefined), f.nombre).rejects.toThrow(
        "permission denied",
      );
  });

  it("los controles y las tablas del panel no se tocan desde la app, ni siendo admin", async () => {
    for (const f of ["exigir_admin()", `exigir_acceso('${UNA}')`, `aceptada_at('${UNA}')`])
      await expect(
        comoUsuario(db, JEFA, (sql) => sql(`select public.${f}`)),
        f,
      ).rejects.toThrow("permission denied");
    for (const t of ["admins", "admin_accesos"])
      for (const q of [`select * from public.${t}`, `delete from public.${t}`])
        await expect(
          comoUsuario(db, JEFA, (sql) => sql(q)),
          q,
        ).rejects.toThrow("permission denied");
    await expect(
      comoUsuario(db, OTRA, (sql) =>
        sql("insert into public.admins (user_id) values ($1)", [OTRA]),
      ),
    ).rejects.toThrow("permission denied");
  });

  it("ser admin no abre las tablas: sus listas siguen trayendo solo lo suyo", async () => {
    await contestar(UNA, true);
    await abierta();
    for (const t of conDueno) {
      const filas = await comoUsuario(db, JEFA, (sql) => sql(`select 1 from public.${t}`)).catch(
        (e: Error) => {
          expect(e.message, t).toContain("permission denied");
          return [];
        },
      );
      expect(filas, t).toEqual([]);
    }
  });
});

describe("la plata de una persona", () => {
  const rechazan = async (mensaje: string) => {
    for (const f of PLATA) await expect(llamar(JEFA, f, UNA), f).rejects.toThrow(mensaje);
  };
  const NO = "No aceptó que Financitapp vea sus datos";

  it("no sale si no contestó, si dijo que no o si se arrepintió", async () => {
    await abierta();
    await rechazan(NO);
    await expect(llamar(JEFA, "admin_abrir", UNA)).rejects.toThrow(NO);
    await contestar(UNA, false);
    await rechazan(NO);
    await contestar(UNA, true);
    expect(await llamar(JEFA, "admin_movimientos", UNA)).toHaveLength(1);
    await contestar(UNA, false);
    await rechazan(NO);
    await expect(llamar(JEFA, "admin_abrir", UNA)).rejects.toThrow(NO);
  });

  it("no alcanza con que acepte otra persona", async () => {
    await contestar(OTRA, true);
    await abierta();
    await rechazan(NO);
  });

  it("si cambia el texto, lo aceptado antes deja de valer", async () => {
    await contestar(UNA, true);
    await abierta();
    await db.exec("begin");
    try {
      await db.exec(
        "create or replace function public.version_de_aceptacion() returns integer language sql immutable set search_path = '' as 'select 2'",
      );
      expect((await db.query("select public.aceptada_at($1) as desde", [UNA])).rows).toEqual([
        { desde: null },
      ]);
    } finally {
      await db.exec("rollback");
    }
  });

  it("hay que abrirla, queda anotado y vale una hora", async () => {
    await contestar(UNA, true);
    await rechazan("Primero hay que abrir sus datos");
    await abierta("61 minutes");
    await abierta("0 minutes", OTRA);
    await rechazan("Primero hay que abrir sus datos");
    const { leidas, accesos } = await comoUsuario(db, JEFA, async (sql) => {
      await sql("select public.admin_abrir($1)", [UNA]);
      const leidas = await sql<{ owner_id: string }>("select * from public.admin_operaciones($1)", [
        UNA,
      ]);
      await db.exec("reset role");
      const accesos = await sql(
        "select owner_id, admin_id from public.admin_accesos where abierto_at = now()",
      );
      return { leidas, accesos };
    });
    expect(leidas).toHaveLength(1);
    expect(accesos).toEqual([{ owner_id: UNA, admin_id: JEFA }]);
  });

  it("abierta, trae todo lo de esa persona y nada de otra, con la plata exacta", async () => {
    await contestar(UNA, true);
    await contestar(OTRA, true);
    await abierta();
    for (const f of PLATA) {
      const filas = (await llamar(JEFA, f, UNA)) as { owner_id: string }[];
      expect(filas.length, f).toBeGreaterThan(0);
      expect([...new Set(filas.map((x) => x.owner_id))], f).toEqual([UNA]);
      await expect(llamar(JEFA, f, OTRA), f).rejects.toThrow("Primero hay que abrir");
    }
    expect(
      await comoUsuario(db, JEFA, (sql) =>
        sql("select id, cantidad::text from public.admin_operaciones($1)", [UNA]),
      ),
    ).toEqual([{ id: idDe(UNA, 15), cantidad: "0.123456789012" }]);
  });

  it("lo propio se lee sin aceptar ni anotar nada", async () => {
    await comoUsuario(db, JEFA, async (sql) => {
      await sql("select public.admin_abrir($1)", [JEFA]);
      expect(await sql("select * from public.admin_movimientos($1)", [JEFA])).toEqual([]);
      await db.exec("reset role");
      expect(await sql("select 1 from public.admin_accesos")).toEqual([]);
    });
  });
});

describe("la aceptación", () => {
  const contestarCon = (columnas: string, valores: string) =>
    comoUsuario(db, UNA, (sql) =>
      sql(`insert into public.aceptaciones (${columnas}) values (${valores})`),
    );

  it("no se contesta por otra persona, con otra hora ni para otra versión", async () => {
    await expect(contestarCon("version, acepta, owner_id", `1, true, '${OTRA}'`)).rejects.toThrow(
      "permission denied",
    );
    await expect(
      contestarCon("version, acepta, respondida_at", "1, true, '2020-01-01'"),
    ).rejects.toThrow("permission denied");
    await expect(contestarCon("version, acepta", "2, true")).rejects.toThrow("row-level security");
  });

  it("una respuesta no se cambia ni se borra, y cada una ve las suyas", async () => {
    await contestar(UNA, true);
    for (const q of [
      "update public.aceptaciones set acepta = false",
      "delete from public.aceptaciones",
    ])
      await expect(
        comoUsuario(db, UNA, (sql) => sql(q)),
        q,
      ).rejects.toThrow("permission denied");
    const ver = (quien: string) =>
      comoUsuario(db, quien, (sql) => sql("select version, acepta from public.aceptaciones"));
    expect(await ver(UNA)).toEqual([{ version: 1, acepta: true }]);
    expect(await ver(OTRA)).toEqual([]);
    expect(await ver(JEFA)).toEqual([]);
  });
});

describe("lo general", () => {
  // con datos propios en una transacción que se deshace
  const conDatos = async <T>(sql: string, f: string): Promise<T[]> => {
    await db.exec("begin");
    try {
      await db.exec(sql);
      await db.query("select set_config('request.jwt.claims', $1, true)", [
        JSON.stringify({ sub: JEFA }),
      ]);
      await db.exec("set local role authenticated");
      return (await db.query<T>(`select * from public.${f}`)).rows;
    } finally {
      await db.exec("rollback");
    }
  };
  const HOY = "(now() at time zone 'America/Argentina/Buenos_Aires')::date";
  const USO = `delete from public.uso;
    insert into public.uso (owner_id, dia, pantalla, dispositivo, veces, ultima_at) values
      ('${UNA}', ${HOY}, 'daily', 'telefono', 3, now()),
      ('${UNA}', ${HOY}, 'dashboard', 'compu', 2, now() - interval '1 minute'),
      ('${OTRA}', ${HOY} - 3, 'daily', 'compu', 5, now() - interval '3 days'),
      ('${OTRA}', ${HOY} - 30, 'daily', 'compu', 100, now() - interval '30 days');`;

  it("cuenta personas, no aperturas", async () => {
    const [r] = await conDatos<Record<string, unknown>>(USO, "admin_resumen()");
    expect(r).toMatchObject({ usuarios: 3, activos_hoy: 1, activos_7_dias: 2 });
  });

  it("los días sin nadie van en cero, y son 30", async () => {
    const dias = await conDatos<{ activos: number }>(USO, "admin_activos()");
    expect(dias).toHaveLength(30);
    expect(dias.slice(-4).map((d) => d.activos)).toEqual([1, 0, 0, 1]);
    expect(await conDatos("delete from public.uso", "admin_activos()")).toHaveLength(30);
  });

  it("las pantallas, de todos o de una persona, en 30 días", async () => {
    expect(await conDatos(USO, "admin_pantallas()")).toEqual([
      { pantalla: "daily", personas: 2, veces: 8, telefono: 3 },
      { pantalla: "dashboard", personas: 1, veces: 2, telefono: 0 },
    ]);
    expect(await conDatos(USO, `admin_pantallas('${OTRA}')`)).toEqual([
      { pantalla: "daily", personas: 1, veces: 5, telefono: 0 },
    ]);
  });

  it("una fila por persona, con su uso y si aceptó, y sin plata ni claves", async () => {
    await contestar(UNA, true);
    const filas = await conDatos<Record<string, unknown>>(
      `${USO}
       update public.buzones set ultimo_at = now() where owner_id = '${UNA}';
       insert into public.avisos_del_banco (owner_id, resultado) values ('${UNA}', 'sin_leer');`,
      "admin_usuarios()",
    );
    expect(filas.map((f) => f.id).sort()).toEqual([UNA, OTRA, JEFA].sort());
    const una = filas.find((f) => f.id === UNA);
    expect(una).toMatchObject({
      mail: "aaaa@ejemplo.test",
      ultimo_dispositivo: "telefono",
      dias_activos: 1,
      movimientos: 1,
      conexiones: ["mercado_pago", "santander", "binance"],
      mails_leidos: 1,
      mails_sin_leer: 1,
    });
    expect(una?.aceptada_at).toBeInstanceOf(Date);
    expect(filas.find((f) => f.id === OTRA)).toMatchObject({ aceptada_at: null, dias_activos: 1 });
    expect(filas.find((f) => f.id === JEFA)).toMatchObject({ conexiones: [], ultima_at: null });
    expect(JSON.stringify(filas)).not.toContain("aaaaaaaa0000");
  });

  it("lo que vino de la planilla no cuenta como cargado", async () => {
    const mover = "update public.movimientos set origen = 'sheet' where owner_id = ";
    const [r] = await conDatos<{ movimientos_30_dias: number }>(
      `${mover}'${UNA}'`,
      "admin_resumen()",
    );
    expect(r?.movimientos_30_dias).toBe(1);
    expect(await conDatos<{ origen: string }>(`${mover}'${UNA}'`, "admin_cargas()")).toMatchObject([
      { origen: "manual", cargados: 1, en_30_dias: 1 },
    ]);
  });

  it("las tareas, sin los avisos de Binance", async () => {
    const filas = await conDatos<Record<string, unknown>>(
      `insert into public.procesos (nombre, ultima_at, fallas) values ('precios', now(), '{mep}'), ('notificaciones', now(), '{}');
       update public.sincronizaciones set al_dia_at = now(), avisos = '{Faltan US$ 100}'`,
      "admin_tareas()",
    );
    expect(filas).toMatchObject([
      { nombre: "binance", ultima_at: null, fallas: [] },
      { nombre: "notificaciones", fallas: [] },
      { nombre: "precios", ultima_ok_at: null, fallas: ["mep"] },
    ]);
    expect(JSON.stringify(filas)).not.toContain("US$");
  });

  it("el tamaño de cada tabla y el de la base entera", async () => {
    const filas = await conDatos<{ tabla: string | null; filas: number; bytes: number }>(
      "select 1",
      "admin_base()",
    );
    expect(filas.find((f) => f.tabla === null)).toMatchObject({ filas: null });
    expect(filas.find((f) => f.tabla === "movimientos")).toMatchObject({ filas: 2 });
    expect(filas.every((f) => f.bytes > 0)).toBe(true);
  });
});
