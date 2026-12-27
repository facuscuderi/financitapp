import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { cuentaAl } from "../../src/data/compartido";
import { cuentaDelGrupo } from "../../src/data/grupo";
import { miParteDeCuota, miParteDeMovimiento, planDe } from "../../src/data/motor";
import { type Fila, selectDe } from "../../src/data/tablas";
import {
  add,
  dividirEnGrupo,
  money,
  neg,
  type ParteDeGrupo,
  sub,
  sum,
  sumarMeses,
  toDecimalString,
} from "../../src/domain";
import { CONTROL_DE_GRUPOS } from "./grupo";
import { baseLocal } from "./local";
import { GRUPO, idDe, miembroDe, OTRA, sembrar, UNA } from "./sembrar";

// UNA hace de Facu y OTRA de Agos. INTRUSA tiene su cuenta y su propio grupo con OTRO, y nada que ver con el de ellas.
const INTRUSA = "dddddddd-0000-4000-8000-000000000000";
const OTRO = "dddddddd-0000-4000-8000-000000000099";
const SU_GRUPO = "eeeeeeee-0000-4000-8000-000000000002";
const FACU = miembroDe(UNA);
const AGOS = miembroDe(OTRA);
const CENA = "99999999-0000-4000-8000-000000000001";
const SUPER = "99999999-0000-4000-8000-000000000002";
const NADIE = "99999999-0000-4000-8000-00000000dead";

const NADA = { movimientos: [], fijos: [], montos: [], planes: [], pagos: [] };

let db: PGlite;

beforeAll(async () => {
  db = await baseLocal();
  await sembrar(db);
  for (const u of [INTRUSA, OTRO])
    await db.query("insert into auth.users (id, email) values ($1, $2)", [u, `${u}@ejemplo.test`]);
  await db.query("insert into public.grupos (id, nombre, desde) values ($1, 'Otro', '2026-12')", [
    SU_GRUPO,
  ]);
  for (const u of [INTRUSA, OTRO])
    await db.query(
      "insert into public.miembros (id, grupo_id, usuario_id, nombre) values ($1, $2, $3, 'Ajena')",
      [miembroDe(u).replace(/21$/, u === INTRUSA ? "21" : "22"), SU_GRUPO, u],
    );
}, 60_000);
afterAll(() => db.close());

type Rol = "authenticated" | "service_role" | "anon";
/** Una consulta como esa persona, adentro de la prueba. Si falla, deja todo como estaba antes de ella. */
async function como<T = Record<string, unknown>>(
  usuario: string | null,
  sql: string,
  valores: unknown[] = [],
  rol: Rol = usuario ? "authenticated" : "anon",
): Promise<T[]> {
  await db.exec("savepoint paso");
  try {
    await db.query("select set_config('request.jwt.claims', $1, true)", [
      usuario ? JSON.stringify({ sub: usuario }) : "",
    ]);
    await db.exec(`set local role ${rol}`);
    const { rows } = await db.query<T>(sql, valores);
    await db.exec("reset role; release savepoint paso");
    return rows;
  } catch (e) {
    await db.exec("rollback to savepoint paso; reset role");
    throw e;
  }
}
/** Como dueña de la base: lo que ninguna persona ve. */
const todo = async <T = Record<string, unknown>>(sql: string, valores: unknown[] = []) =>
  (await db.query<T>(sql, valores)).rows;

/** Una prueba que al terminar controla que todo cierre y deja la base como estaba. */
const prueba = (nombre: string, fn: () => Promise<void>) =>
  it(nombre, async () => {
    await db.exec("begin");
    try {
      await fn();
      expect(await todo(CONTROL_DE_GRUPOS)).toEqual([]);
    } finally {
      await db.exec("rollback");
    }
  });

/** El código de error de una función, con su detalle si lo trae. */
async function falla(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    const { message, detail } = e as Error & { detail?: string };
    return detail && /^PT/.test((e as { code?: string }).code ?? "")
      ? `${message} ${detail}`
      : message;
  }
  return "no falló";
}

interface Gasto {
  id: string;
  grupo: string;
  version: number | null;
  que: string;
  fecha: string;
  hora: string | null;
  total: string;
  moneda: string;
  paga: string;
  mes: string;
  daily: boolean;
  entre: string[];
  solos: [string, string][];
  partes: unknown;
  movimiento: string | null;
  medio: string | null;
  canal: string | null;
  nota: string | null;
  repetido: boolean;
  cuotas: number;
}
/** La cena del plan: $ 100.000 a medias, pagada por Facu. */
const cena: Gasto = {
  id: CENA,
  grupo: GRUPO,
  version: null,
  que: "Cena",
  fecha: "2026-12-20",
  hora: "21:30",
  total: "100000",
  moneda: "ARS",
  paga: FACU,
  mes: "2026-12",
  daily: true,
  entre: [FACU, AGOS],
  solos: [],
  partes: undefined,
  movimiento: null,
  medio: null,
  canal: null,
  nota: null,
  repetido: false,
  cuotas: 1,
};
const enTexto = (partes: ParteDeGrupo[]) =>
  partes.map((p) => ({
    miembro: p.miembro,
    monto: toDecimalString(p.monto),
    solo: p.solo && toDecimalString(p.solo),
  }));
const partesDe = (g: Gasto) =>
  g.partes ??
  enTexto(
    dividirEnGrupo(
      money(g.total, g.moneda as "ARS"),
      g.paga,
      g.entre,
      new Map(g.solos.map(([m, s]) => [m, money(s, g.moneda as "ARS")])),
    ),
  );
async function guardar(usuario: string, cambios: Partial<Gasto> = {}): Promise<number> {
  const g = { ...cena, ...cambios };
  const [r] = await como<{ v: number }>(
    usuario,
    "select public.guardar_gasto($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::text::jsonb,$13,$14,$15,$16,$17,$18) as v",
    [
      ...[g.id, g.grupo, g.version, g.que, g.fecha, g.hora, g.total, g.moneda, g.paga, g.mes],
      ...[g.daily, JSON.stringify(partesDe(g)), g.movimiento, g.medio, g.canal, g.nota, g.repetido],
      g.cuotas,
    ],
  );
  return r?.v ?? -1;
}
const llamar = async (usuario: string | null, f: string, ...args: unknown[]) =>
  (
    await como<{ v: unknown }>(
      usuario,
      `select public.${f}(${args.map((_, i) => `$${i + 1}`).join(", ")}) as v`,
      args,
    )
  )[0]?.v;

/** Lo que ve cada una con su sesión, con las mismas columnas que pide la app. */
const filas = <T extends Parameters<typeof selectDe>[0]>(
  usuario: string,
  tabla: T,
  donde = "true",
) =>
  como<{ f: Fila<T> }>(
    usuario,
    `select to_jsonb(x) as f from (select ${selectDe(tabla)
      .split(",")
      .map((c) => (c.includes("::") ? `${c} as ${c.split("::")[0]}` : c))
      .join(", ")} from public.${tabla} where ${donde}) x`,
  ).then((r) => r.map((x) => x.f));
const mia = async (usuario: string, gasto = CENA) =>
  (await filas(usuario, "movimientos", `gasto_id = '${gasto}'`))[0];

const miPlan = async (usuario: string, gasto = CENA) =>
  (await filas(usuario, "planes_de_cuotas", `gasto_id = '${gasto}'`))[0];

/** El saldo de cada una, calculado con lo que lee cada una, y su Daily del mes. */
async function cuentas(hasta = "2026-12") {
  const out: Record<string, string> = {};
  for (const [nombre, usuario, yo] of [
    ["facu", UNA, FACU],
    ["agos", OTRA, AGOS],
  ] as const) {
    const [grupo] = await filas(usuario, "grupos");
    if (!grupo) throw new Error("Sin grupo");
    const datos = {
      grupo,
      gastos: await filas(usuario, "gastos_de_grupo"),
      partes: await filas(usuario, "partes"),
      pagos: await filas(usuario, "pagos_de_grupo"),
      historial: await filas(usuario, "historial_de_grupo"),
    };
    out[nombre] = toDecimalString(cuentaDelGrupo(datos, yo, hasta, "ARS").saldo);
    const daily = await filas(
      usuario,
      "movimientos",
      `es_daily and estado = 'confirmado' and moneda = 'ARS' and mes_impacto = '${hasta}'`,
    );
    out[`daily de ${nombre}`] = toDecimalString(sum(daily.map(miParteDeMovimiento), "ARS"));
  }
  return out;
}
const enPapelera = async (usuario: string) =>
  (
    await como<{ t: string }>(
      usuario,
      "select tabla || ' ' || coalesce(fila ->> 'descripcion', '') as t from public.papelera where fila <> '{}' order by 1",
    )
  ).map((x) => x.t.trim());
/** Un movimiento que ya estaba en la cuenta de alguien. */
async function movimiento(usuario: string, id: string, extra: Record<string, unknown> = {}) {
  const f = {
    id,
    owner_id: usuario,
    tipo: "gasto",
    descripcion: "Mercado Pago",
    fecha: "2026-12-20",
    monto: "100000",
    mes_impacto: "2026-12",
    es_daily: true,
    ...extra,
  };
  await todo(
    `insert into public.movimientos (${Object.keys(f).join(", ")}) values (${Object.keys(f)
      .map((_, i) => `$${i + 1}`)
      .join(", ")})`,
    Object.values(f),
  );
}
const PAGO = "77777777-0000-4000-8000-000000000001";
const deMP = { origen: "mercado_pago", origen_ref: "pago:1", estado: "a_confirmar" };

describe("el ejemplo del plan", () => {
  const agos20 = { id: SUPER, que: "Súper", total: "20000", paga: AGOS };
  const DOS = {
    facu: "40000.00",
    agos: "-40000.00",
    "daily de facu": "60000.00",
    "daily de agos": "60000.00",
  };

  prueba("cena de 100.000 a medias y súper de 20.000: saldo 40.000 y 60.000 cada una", async () => {
    expect(await guardar(UNA)).toBe(1);
    expect(await cuentas()).toEqual({
      facu: "50000.00",
      agos: "-50000.00",
      "daily de facu": "50000.00",
      "daily de agos": "50000.00",
    });
    expect(await guardar(OTRA, agos20)).toBe(1);
    expect(await cuentas()).toEqual(DOS);
  });

  prueba("da lo mismo si los dos gastos los carga una sola", async () => {
    await guardar(OTRA);
    await guardar(OTRA, agos20);
    expect(await cuentas()).toEqual(DOS);
  });

  prueba("editar desde la otra cuenta, borrar y restaurar", async () => {
    await guardar(UNA);
    await guardar(OTRA, agos20);
    // Agos corrige la cena que pagó Facu
    expect(await guardar(OTRA, { version: 1, total: "120000" })).toBe(2);
    expect(await cuentas()).toEqual({
      facu: "50000.00",
      agos: "-50000.00",
      "daily de facu": "70000.00",
      "daily de agos": "70000.00",
    });
    // la borra Agos y la restaura Facu
    expect(await llamar(OTRA, "borrar_gasto", CENA, 2)).toBe(3);
    expect(await cuentas()).toEqual({
      facu: "-10000.00",
      agos: "10000.00",
      "daily de facu": "10000.00",
      "daily de agos": "10000.00",
    });
    expect(await enPapelera(UNA)).toEqual(["movimientos Cena"]);
    expect(await enPapelera(OTRA)).toEqual(["movimientos Cena"]);
    expect(await llamar(UNA, "restaurar_gasto", CENA)).toBe(4);
    expect(await enPapelera(UNA)).toEqual([]);
    expect(await enPapelera(OTRA)).toEqual([]);
    expect(await guardar(UNA, { version: 4 })).toBe(5);
    expect(await cuentas()).toEqual(DOS);
  });

  prueba("un pago entre las dos salda, y se edita, borra y restaura desde cualquiera", async () => {
    await guardar(UNA);
    await guardar(OTRA, agos20);
    const pago = (u: string, version: number | null, monto: string) =>
      llamar(u, "guardar_pago", PAGO, GRUPO, version, AGOS, FACU, monto, "ARS", "2026-12-22", "");
    expect(await pago(OTRA, null, "30000")).toBe(1);
    expect(await pago(UNA, 1, "40000")).toBe(2);
    expect(await cuentas()).toEqual({ ...DOS, facu: "0.00", agos: "0.00" });
    // guardar lo mismo no es un cambio
    expect(await pago(OTRA, 2, "40000")).toBe(2);
    expect(await falla(pago(OTRA, 1, "1"))).toBe("version 2");
    expect(await falla(llamar(OTRA, "borrar_pago", PAGO, 1))).toBe("version 2");
    expect(await llamar(UNA, "borrar_pago", PAGO, 2)).toBe(3);
    expect(await cuentas()).toEqual(DOS);
    const lado = (u: string) =>
      como(
        u,
        "select fila ->> 'sentido' as sentido, fila ->> 'persona_id' as persona from public.papelera where tabla = 'pagos_de_grupo'",
      );
    expect(await lado(UNA)).toEqual([{ sentido: "me_paso", persona: idDe(UNA, 1) }]);
    expect(await lado(OTRA)).toEqual([{ sentido: "le_pase", persona: idDe(OTRA, 1) }]);
    expect(await falla(pago(OTRA, 3, "1"))).toBe("borrado");
    // con la Papelera de siempre
    await llamar(OTRA, "restaurar", "pagos_de_grupo", PAGO);
    expect(await lado(UNA)).toEqual([]);
    expect(await cuentas()).toEqual({ ...DOS, facu: "0.00", agos: "0.00" });
    expect(await llamar(UNA, "restaurar_pago", PAGO)).toBe(4);
  });

  prueba("la cuenta y la nota de un pago las ve solo quien las puso", async () => {
    const pago = (u: string, version: number | null, monto: string, nota: string, medio?: string) =>
      llamar(
        u,
        "guardar_pago",
        ...[PAGO, GRUPO, version, AGOS, FACU, monto, "ARS", "2026-12-22", nota, medio ?? null],
      );
    const privado = async (u: string) =>
      (await filas(u, "mis_pagos_de_grupo", `pago_id = '${PAGO}'`)).map((x) => [
        x.medio_id,
        x.nota,
      ]);
    await pago(UNA, null, "5", " secreta ", idDe(UNA, 4));
    expect(await privado(UNA)).toEqual([[idDe(UNA, 4), "secreta"]]);
    expect(await privado(OTRA)).toEqual([]);
    // la otra pone lo suyo sin cambiar el pago: ni versión nueva, ni actividad, ni toca lo tuyo
    expect(await pago(OTRA, 1, "5", "de ella", idDe(OTRA, 4))).toBe(1);
    expect(await privado(OTRA)).toEqual([[idDe(OTRA, 4), "de ella"]]);
    expect(await pago(OTRA, 1, "6", "")).toBe(2);
    expect(await privado(OTRA)).toEqual([]);
    expect(await privado(UNA)).toEqual([[idDe(UNA, 4), "secreta"]]);
    expect(await filas(UNA, "actividad_de_grupo")).toHaveLength(2);

    // nada de lo que lee la otra lo nombra, tampoco su papelera
    await llamar(OTRA, "borrar_pago", PAGO, 2);
    for (const u of [OTRA, INTRUSA])
      for (const t of ["pagos_de_grupo", "actividad_de_grupo", "mis_pagos_de_grupo", "papelera"])
        expect(
          JSON.stringify(await como(u, `select to_jsonb(x) as f from public.${t} x`)),
          t,
        ).not.toMatch(`secreta|${idDe(UNA, 4)}`);
    await llamar(OTRA, "restaurar_pago", PAGO);
    expect(await privado(UNA)).toEqual([[idDe(UNA, 4), "secreta"]]);

    // con un medio de la otra no entra, y directo no se escribe
    expect(await falla(pago(UNA, 4, "6", "", idDe(OTRA, 4)))).toMatch("foreign key");
    for (const sql of [
      "update public.mis_pagos_de_grupo set nota = 'x'",
      "delete from public.mis_pagos_de_grupo",
      `insert into public.mis_pagos_de_grupo (pago_id, nota) values ('${PAGO}', 'x')`,
    ])
      for (const u of [UNA, INTRUSA])
        expect(await falla(como(u, sql)), sql).toMatch("permission denied");
  });

  prueba("lo de un mes que viene no suma hasta ese mes", async () => {
    await guardar(UNA, { daily: false, mes: "2027-01" });
    expect((await cuentas("2026-12")).facu).toBe("0.00");
    expect((await cuentas("2027-01")).facu).toBe("50000.00");
  });

  prueba("queda anotado quién hizo qué, sin nada privado", async () => {
    await guardar(UNA, { medio: idDe(UNA, 4), nota: "secreta" });
    await guardar(OTRA, { version: 1, que: "Cena con Juan" });
    await llamar(OTRA, "sacar_del_grupo", CENA, 2);
    await llamar(UNA, "restaurar_gasto", CENA);
    await llamar(UNA, "borrar_gasto", CENA, 4);
    const act = await filas(OTRA, "actividad_de_grupo");
    expect(act.map((a) => [a.miembro_id, a.que]).sort()).toEqual(
      [
        [FACU, "cargo"],
        [AGOS, "cambio"],
        [AGOS, "saco"],
        [FACU, "restauro"],
        [FACU, "borro"],
      ].sort(),
    );
    expect(JSON.stringify(act)).not.toMatch(/secreta|medio/);
    expect(act.find((a) => a.que === "cambio")?.antes).toMatchObject({
      descripcion: "Cena",
      total: "100000",
    });
  });
});

describe("la fila de cada una", () => {
  prueba(
    "cada una lee «Paga la otra» con su propia ficha y sin lo privado de la otra",
    async () => {
      await guardar(UNA, { medio: idDe(UNA, 4), canal: "modo", nota: "mía" });
      expect(await mia(UNA)).toMatchObject({
        pagado_por: null,
        reparto: "mitad",
        reparto_con: [idDe(UNA, 1)],
        medio_id: idDe(UNA, 4),
        canal: "modo",
        nota: "mía",
      });
      expect(await mia(OTRA)).toMatchObject({
        pagado_por: idDe(OTRA, 1),
        reparto: "mitad",
        reparto_con: [],
        medio_id: null,
        canal: null,
        nota: null,
        estado: "confirmado",
      });
      // Agos cambia el concepto y le pone su nota: lo privado de Facu no se toca
      await guardar(OTRA, { version: 1, que: "Cena en Palermo", nota: "de Agos" });
      expect(await mia(UNA)).toMatchObject({
        descripcion: "Cena en Palermo",
        medio_id: idDe(UNA, 4),
        canal: "modo",
        nota: "mía",
      });
      // cambiar solo lo tuyo no es un cambio para la otra
      expect(await guardar(UNA, { version: 2, que: "Cena en Palermo", nota: "otra" })).toBe(2);
      expect((await mia(OTRA))?.nota).toBe("de Agos");
    },
  );

  prueba("todo de la otra: a quien pagó no le suma y se lo deben entero", async () => {
    await guardar(UNA, { entre: [AGOS] });
    expect(await mia(UNA)).toMatchObject({ reparto: "otro", mi_parte: "0.00000000" });
    expect(await mia(OTRA)).toMatchObject({ reparto: "mio", pagado_por: idDe(OTRA, 1) });
    expect(await cuentas()).toEqual({
      facu: "100000.00",
      agos: "-100000.00",
      "daily de facu": "0.00",
      "daily de agos": "100000.00",
    });
  });

  prueba("cambia quién pagó: el medio de quien ya no paga se vacía", async () => {
    await guardar(UNA, { medio: idDe(UNA, 4) });
    await guardar(OTRA, { version: 1, paga: AGOS, medio: idDe(OTRA, 4) });
    expect(await mia(UNA)).toMatchObject({ pagado_por: idDe(UNA, 1), medio_id: null });
    expect(await mia(OTRA)).toMatchObject({ pagado_por: null, medio_id: idDe(OTRA, 4) });
    expect((await cuentas()).facu).toBe("-50000.00");
  });

  prueba("«Solo mío» de una se aparta y sobrevive a que lo edite la otra", async () => {
    await guardar(UNA, { total: "62000", solos: [[FACU, "2000"]] });
    expect(await mia(UNA)).toMatchObject({ solo_mio: "2000.00000000", mi_parte: "32000.00000000" });
    expect(await mia(OTRA)).toMatchObject({ solo_mio: null, mi_parte: "30000.00000000" });
    expect((await cuentas()).facu).toBe("30000.00");
    // Agos suma lo suyo y cambia el total: lo de Facu sigue
    const partes = await filas(OTRA, "partes");
    expect(partes.find((p) => p.miembro_id === FACU)?.solo).toBe("2000.00000000");
    await guardar(OTRA, {
      version: 1,
      total: "65000",
      solos: [
        [FACU, "2000"],
        [AGOS, "3000"],
      ],
    });
    expect((await mia(UNA))?.mi_parte).toBe("32000.00000000");
    expect((await mia(OTRA))?.mi_parte).toBe("33000.00000000");
  });

  prueba("centavos que no dividen justo: las partes suman y las dos ven los mismos", async () => {
    await guardar(UNA, { total: "100.01" });
    expect((await mia(UNA))?.mi_parte).toBe("50.01000000");
    expect((await mia(OTRA))?.mi_parte).toBe("50.00000000");
    expect(await cuentas()).toMatchObject({ facu: "50.00", agos: "-50.00" });
    await guardar(OTRA, { id: SUPER, paga: AGOS, total: "0.03" });
    expect(await cuentas()).toMatchObject({ facu: "49.99", agos: "-49.99" });
  });

  prueba("en dólares lleva su propio saldo", async () => {
    await guardar(UNA, { moneda: "USD", total: "33.33" });
    expect((await cuentas()).facu).toBe("0.00");
    expect((await mia(OTRA))?.mi_parte).toBe("16.66000000");
  });

  prueba("de a tres: cada una con su parte, y quien no participa no tiene fila", async () => {
    await todo(
      "insert into public.miembros (id, grupo_id, usuario_id, nombre) values ($1, $2, $3, 'Yami')",
      [NADIE, GRUPO, OTRO],
    );
    await guardar(UNA, { total: "100", entre: [FACU, AGOS, NADIE] });
    expect(await mia(UNA)).toMatchObject({ reparto: "varios", mi_parte: "33.34000000" });
    expect(await mia(OTRO)).toMatchObject({ reparto: "varios", mi_parte: "33.33000000" });
    await guardar(OTRA, { version: 1, total: "100" });
    expect(await mia(OTRO)).toBeUndefined();
    expect(await enPapelera(OTRO)).toEqual([]);
    // un gasto entre las otras dos no se lleva un movimiento tuyo
    await movimiento(UNA, PAGO);
    expect(
      await falla(
        guardar(UNA, { id: SUPER, total: "9", paga: AGOS, entre: [AGOS, NADIE], movimiento: PAGO }),
      ),
    ).toBe("partes");
  });
});

describe("lo que llega del banco", () => {
  prueba("un pago de Mercado Pago se liga sin duplicarse y conserva su origen", async () => {
    await movimiento(UNA, PAGO, deMP);
    await guardar(UNA, { movimiento: PAGO });
    const propios = await filas(UNA, "movimientos", "monto = 100000");
    expect(propios).toHaveLength(1);
    expect(propios[0]).toMatchObject({
      id: PAGO,
      gasto_id: CENA,
      descripcion: "Cena",
      estado: "confirmado",
      origen: "mercado_pago",
      origen_ref: "pago:1",
    });
    expect(await falla(guardar(OTRA, { version: 1, paga: AGOS }))).toBe("vino_del_banco");
    expect(await falla(guardar(UNA, { id: SUPER, movimiento: PAGO, repetido: true }))).toBe(
      `ya_en_el_grupo ${CENA}`,
    );
  });

  prueba(
    "borrarlo lo devuelve a Confirmaciones de quien pagó, y restaurar no lo duplica",
    async () => {
      await movimiento(UNA, PAGO, deMP);
      await guardar(UNA, { movimiento: PAGO });
      await llamar(OTRA, "borrar_gasto", CENA, 1);
      expect(await mia(UNA)).toMatchObject({
        id: PAGO,
        estado: "a_confirmar",
        reparto: "mio",
        mi_parte: null,
        es_daily: false,
      });
      expect(await mia(OTRA)).toBeUndefined();
      expect(await enPapelera(UNA)).toEqual(["movimientos Cena"]);
      await llamar(UNA, "restaurar", "movimientos", PAGO);
      expect(await mia(UNA)).toMatchObject({
        id: PAGO,
        estado: "confirmado",
        origen: "mercado_pago",
      });
      expect(await enPapelera(UNA)).toEqual([]);
      expect(await cuentas()).toMatchObject({ facu: "50000.00", agos: "-50000.00" });
    },
  );

  prueba(
    "si ya hizo otra cosa con ese pago, restaurar avisa y no lo cuenta dos veces",
    async () => {
      await movimiento(UNA, PAGO, deMP);
      await guardar(UNA, { movimiento: PAGO });
      await llamar(UNA, "borrar_gasto", CENA, 1);
      await como(UNA, "update public.movimientos set estado = 'confirmado' where id = $1", [PAGO]);
      expect(await mia(UNA)).toBeUndefined();
      expect(await falla(llamar(OTRA, "restaurar_gasto", CENA))).toBe("pago_ya_usado");
      expect(await mia(OTRA)).toBeUndefined();
    },
  );

  prueba(
    "lo que Mercado Pago reconoció como ya cargado también vuelve a Confirmaciones",
    async () => {
      await guardar(OTRA); // Agos carga lo que pagó Facu
      const fila = await mia(UNA);
      await todo(
        `insert into public.pagos_mp (owner_id, id, fecha, monto, moneda, clave, resultado, repetido_de)
       values ($1, 'pago:9', '2026-12-20', 100000, 'ARS', 'nombre:x', 'repetido', $2)`,
        [UNA, fila?.id],
      );
      await llamar(OTRA, "borrar_gasto", CENA, 1);
      expect(await mia(UNA)).toMatchObject({ id: fila?.id, estado: "a_confirmar" });
    },
  );

  prueba("la otra ya lo había cargado y después llega el pago: queda uno solo", async () => {
    await guardar(OTRA);
    await movimiento(UNA, PAGO, { ...deMP, medio_id: idDe(UNA, 4) });
    await llamar(UNA, "ligar_pago", CENA, PAGO);
    expect(await filas(UNA, "movimientos", "monto = 100000")).toMatchObject([
      { id: PAGO, gasto_id: CENA, medio_id: idDe(UNA, 4), origen: "mercado_pago" },
    ]);
    expect(await enPapelera(UNA)).toEqual([]);
    const otro = PAGO.replace(/1$/, "2");
    await movimiento(UNA, otro, { ...deMP, origen_ref: "pago:2" });
    expect(await falla(llamar(UNA, "ligar_pago", CENA, otro))).toBe(`ya_en_el_grupo ${CENA}`);
  });

  prueba("ligar un pago pide que sea tuyo, por ese monto y de algo que pagaste vos", async () => {
    await guardar(OTRA);
    await movimiento(UNA, PAGO, { ...deMP, monto: "99999" });
    expect(await falla(llamar(UNA, "ligar_pago", CENA, PAGO))).toBe("importe");
    expect(await falla(llamar(OTRA, "ligar_pago", CENA, PAGO))).toBe("no_pagaste");
    expect(await falla(llamar(UNA, "ligar_pago", CENA, idDe(OTRA, 5)))).toBe("no_encontrado");
  });
});

describe("avisos y controles", () => {
  prueba("el mismo monto con un día de diferencia avisa antes de guardar", async () => {
    await guardar(UNA);
    const suyo = { id: SUPER, que: "Restaurante", fecha: "2026-12-21" };
    expect(await falla(guardar(OTRA, suyo))).toBe(`repetido ${CENA}`);
    expect(await mia(OTRA, SUPER)).toBeUndefined();
    expect(await guardar(OTRA, { ...suyo, repetido: true })).toBe(1);
    expect(await guardar(OTRA, { ...suyo, id: NADIE, fecha: "2026-12-24" })).toBe(1);
  });

  prueba("una versión vieja no pisa ni borra lo nuevo", async () => {
    await guardar(UNA);
    await guardar(OTRA, { version: 1, total: "80000" });
    expect(await falla(guardar(UNA, { version: 1, total: "90000" }))).toBe("version 2");
    expect(await falla(guardar(UNA, { version: null, repetido: true }))).toBe("version 2");
    expect(await falla(llamar(UNA, "borrar_gasto", CENA, 1))).toBe("version 2");
    expect(await falla(llamar(UNA, "sacar_del_grupo", CENA, 1))).toBe("version 2");
    expect(await falla(llamar(UNA, "borrar_gasto", CENA, null))).toBe("version 2");
    expect((await mia(UNA))?.monto).toBe("80000.00000000");
  });

  prueba("lo que no cierra no entra", async () => {
    const [f, a] = [FACU, AGOS];
    const mal: [string, Partial<Gasto>][] = [
      ["importe", { total: "0", partes: [] }],
      ["importe", { total: "-5", partes: [] }],
      ["importe", { total: "NaN", partes: [] }],
      ["importe", { total: "10.001", partes: [] }],
      ["importe", { moneda: "XXX", partes: [] }],
      ["mes", { mes: "2026-11" }],
      ["mes", { mes: "2027-01" }],
      ["antes_del_arranque", { fecha: "2026-11-30", mes: "2026-11" }],
      ["partes", { partes: [] }],
      ["partes", { partes: { miembro: f } }],
      ["partes", { partes: [{ miembro: f, monto: "50000" }] }],
      ["partes", { partes: [50000, 50000].map((monto) => ({ miembro: f, monto })) }],
      ["partes", { partes: [f, NADIE].map((miembro) => ({ miembro, monto: "50000" })) }],
      ["partes", { partes: [f, miembroDe(INTRUSA)].map((m) => ({ miembro: m, monto: "50000" })) }],
      [
        "partes",
        {
          partes: [
            { miembro: f, monto: "100001" },
            { miembro: a, monto: "-1" },
          ],
        },
      ],
      ["partes", { partes: [f, a].map((m) => ({ miembro: m, monto: "50000", solo: "50001" })) }],
      ["partes", { paga: miembroDe(INTRUSA), entre: [f, a] }],
      ["sin_dividir", { entre: [f] }],
      ["no_encontrado", { version: 1 }],
    ];
    for (const [codigo, x] of mal)
      expect(await falla(guardar(UNA, x)), JSON.stringify(x)).toBe(codigo);
    expect(await falla(guardar(UNA, { que: "  " }))).toMatch(/check constraint/);
    expect(await todo("select 1 from public.gastos_de_grupo")).toEqual([]);
    expect(await todo("select 1 from public.movimientos where gasto_id is not null")).toEqual([]);
  });

  prueba(
    "lo borrado hace más de 7 días no vuelve, y lo que ya volvió se deja como está",
    async () => {
      await guardar(UNA);
      await llamar(UNA, "borrar_gasto", CENA, 1);
      expect(await falla(guardar(UNA, { version: 2 }))).toBe("borrado");
      expect(await falla(llamar(UNA, "borrar_gasto", CENA, 2))).toBe("borrado");
      await db.exec("savepoint antes");
      await todo("update public.gastos_de_grupo set borrado_at = now() - interval '7 days'");
      expect(await falla(llamar(UNA, "restaurar_gasto", CENA))).toBe("vencido");
      await db.exec("rollback to savepoint antes");
      expect(await llamar(UNA, "restaurar_gasto", CENA)).toBe(3);
      expect(await llamar(OTRA, "restaurar_gasto", CENA)).toBe(3);
    },
  );

  prueba("sacarlo del grupo lo deja todo de quien pagó, y se puede volver atrás", async () => {
    await guardar(UNA, { medio: idDe(UNA, 4) });
    await llamar(OTRA, "sacar_del_grupo", CENA, 1);
    expect(await mia(UNA)).toMatchObject({
      reparto: "mio",
      reparto_con: [],
      mi_parte: null,
      estado: "confirmado",
      medio_id: idDe(UNA, 4),
    });
    expect(await mia(OTRA)).toBeUndefined();
    expect(await cuentas()).toEqual({
      facu: "0.00",
      agos: "0.00",
      "daily de facu": "100000.00",
      "daily de agos": "0.00",
    });
    await llamar(OTRA, "restaurar_gasto", CENA);
    expect((await cuentas()).facu).toBe("50000.00");
    // si después la cambia por su cuenta, deja de ser la de antes
    await llamar(OTRA, "sacar_del_grupo", CENA, 3);
    await como(UNA, "update public.movimientos set monto = 5 where gasto_id = $1", [CENA]);
    expect(await mia(UNA)).toBeUndefined();
  });

  prueba("un movimiento suelto de los de siempre pasa al grupo sin duplicarse", async () => {
    await movimiento(UNA, PAGO, { reparto: "mitad", reparto_con: [idDe(UNA, 1)] });
    await guardar(UNA, { movimiento: PAGO });
    expect(await mia(UNA)).toMatchObject({ id: PAGO, mi_parte: "50000.00000000" });
    await movimiento(UNA, SUPER, { tipo: "ingreso", es_daily: false });
    expect(await falla(guardar(UNA, { id: SUPER, movimiento: SUPER, repetido: true }))).toBe(
      "no_encontrado",
    );
  });
});

describe("cuotas", () => {
  /** Una compra de $ 100.000 en tres, desde enero. */
  const tres = { daily: false, cuotas: 3, mes: "2027-01" };
  const heladera = PAGO.replace(/1$/, "7");
  /** Una compra en cuotas que ya estaba en la cuenta de alguien. */
  const plan = (extra: Record<string, unknown> = {}) => {
    const f = {
      ...{ id: heladera, owner_id: UNA, descripcion: "Heladera", fecha_compra: "2026-10-05" },
      ...{ total: "100000.03", moneda: "ARS", cantidad: 6, primer_mes: "2026-10" },
      ...{ reparto: "mitad", reparto_con: [idDe(UNA, 1)], ...extra },
    };
    return todo(
      `insert into public.planes_de_cuotas (${Object.keys(f).join(", ")}) values (${Object.keys(f)
        .map((_, i) => `$${i + 1}`)
        .join(", ")})`,
      Object.values(f),
    );
  };

  prueba("suman de a una por mes, y las partes de cada cuota cierran al centavo", async () => {
    await guardar(UNA, { ...tres, medio: idDe(UNA, 4) });
    expect(await mia(UNA)).toBeUndefined();
    expect(await miPlan(UNA)).toMatchObject({
      ...{ cantidad: 3, primer_mes: "2027-01", reparto: "mitad", medio_id: idDe(UNA, 4) },
      ...{ mi_parte: "50000.00000000", antes_hasta: null, pagado_por: null },
    });
    expect(await miPlan(OTRA)).toMatchObject({ pagado_por: idDe(OTRA, 1), medio_id: null });
    const saldos = [];
    for (const mes of ["2026-12", "2027-01", "2027-02", "2027-03", "2027-04"]) {
      const c = await cuentas(mes);
      expect(toDecimalString(money(c.agos ?? "", "ARS"))).toBe(
        toDecimalString(neg(money(c.facu ?? "", "ARS"))),
      );
      saldos.push(c.facu);
    }
    expect(saldos).toEqual(["0.00", "16666.67", "33333.34", "50000.00", "50000.00"]);
    // lo que ve cada una en Cuotas suma lo mismo que la cuota
    const [a, b] = [await miPlan(UNA), await miPlan(OTRA)];
    if (!a || !b) throw new Error("Falta un plan");
    for (const c of planDe(a).cuotas)
      expect(add(miParteDeCuota(a, c), miParteDeCuota(b, c))).toEqual(c.monto);
  });

  prueba("de una vez a cuotas y al revés: la fila se muda con lo suyo", async () => {
    await movimiento(UNA, PAGO, deMP);
    await guardar(UNA, { movimiento: PAGO, medio: idDe(UNA, 4), nota: "mía" });
    const suya = (await mia(OTRA))?.id;
    // la pasa a cuotas la otra
    expect(await guardar(OTRA, { ...tres, version: 1 })).toBe(2);
    expect(await mia(UNA)).toBeUndefined();
    const lo = { id: PAGO, medio_id: idDe(UNA, 4), nota: "mía", origen: "mercado_pago" };
    expect(await miPlan(UNA)).toMatchObject({ ...lo, origen_ref: "pago:1" });
    expect((await miPlan(OTRA))?.id).toBe(suya);
    expect(await falla(guardar(OTRA, { ...tres, version: 2, paga: AGOS }))).toBe("vino_del_banco");
    expect(await guardar(OTRA, { version: 2 })).toBe(3);
    expect(await miPlan(UNA)).toBeUndefined();
    expect(await mia(UNA)).toMatchObject({ ...lo, origen_ref: "pago:1", es_daily: true });
    for (const u of [UNA, OTRA]) expect(await enPapelera(u)).toEqual([]);
  });

  prueba("borrar un pago del banco en cuotas lo devuelve a Confirmaciones, y vuelve", async () => {
    await movimiento(UNA, PAGO, deMP);
    await guardar(UNA, { ...tres, movimiento: PAGO });
    await llamar(OTRA, "borrar_gasto", CENA, 1);
    expect(await mia(UNA)).toMatchObject({
      ...{ id: PAGO, estado: "a_confirmar", descripcion: "Cena (3 cuotas)", mi_parte: null },
      ...{ reparto: "mio", origen_ref: "pago:1", monto: "100000.00000000" },
    });
    for (const u of [UNA, OTRA]) {
      expect(await miPlan(u)).toBeUndefined();
      expect(await enPapelera(u)).toEqual(["planes_de_cuotas Cena"]);
    }
    await llamar(UNA, "restaurar", "planes_de_cuotas", PAGO);
    expect(await mia(UNA)).toBeUndefined();
    expect(await miPlan(UNA)).toMatchObject({ id: PAGO, descripcion: "Cena", cantidad: 3 });
    for (const u of [UNA, OTRA]) expect(await enPapelera(u)).toEqual([]);
  });

  prueba("sacarla del grupo la deja toda de quien pagó, y se puede volver atrás", async () => {
    await guardar(UNA, tres);
    await llamar(OTRA, "sacar_del_grupo", CENA, 1);
    expect(await miPlan(UNA)).toMatchObject({ reparto: "mio", mi_parte: null });
    expect(await miPlan(OTRA)).toBeUndefined();
    await llamar(OTRA, "restaurar_gasto", CENA);
    expect((await cuentas("2027-03")).facu).toBe("50000.00");
    await llamar(OTRA, "sacar_del_grupo", CENA, 3);
    await como(UNA, "update public.planes_de_cuotas set total = 6 where gasto_id = $1", [CENA]);
    expect(await miPlan(UNA)).toBeUndefined();
    expect(await falla(llamar(OTRA, "restaurar_gasto", CENA))).toBe("pago_ya_usado");
  });

  prueba("la otra ya la había cargado y llega el pago: queda una, en cuotas", async () => {
    await guardar(OTRA, tres);
    await movimiento(UNA, PAGO, { ...deMP, medio_id: idDe(UNA, 4) });
    await llamar(UNA, "ligar_pago", CENA, PAGO);
    expect(await filas(UNA, "movimientos", "monto = 100000")).toEqual([]);
    expect(await miPlan(UNA)).toMatchObject({ id: PAGO, medio_id: idDe(UNA, 4), cantidad: 3 });
    expect(await enPapelera(UNA)).toEqual([]);
  });

  for (const [que, reparto, paga, entre] of [
    ["a medias, pagada por vos", { reparto: "mitad", reparto_con: [idDe(UNA, 1)] }, FACU, 2],
    ["toda de la otra", { reparto: "otro", reparto_con: [idDe(UNA, 1)] }, FACU, AGOS],
    ["toda tuya", { reparto: "mio", reparto_con: [], pagado_por: idDe(UNA, 1) }, AGOS, FACU],
    ["a medias", { reparto: "mitad", reparto_con: [], pagado_por: idDe(UNA, 1) }, AGOS, 2],
  ] as const)
    prueba(`en curso, ${que}: la cuenta de antes y la del grupo suman la de hoy`, async () => {
      await plan(reparto);
      const saldo = async (mes: string) => {
        const [persona] = await filas(UNA, "personas", `id = '${idDe(UNA, 1)}'`);
        if (!persona) throw new Error("Sin persona");
        const planes = await filas(UNA, "planes_de_cuotas", `id = '${heladera}'`);
        return cuentaAl(persona, { ...NADA, planes }, mes, "ARS").saldo;
      };
      const meses = Array.from({ length: 7 }, (_, i) => sumarMeses("2026-09", i));
      const hoy = await Promise.all(meses.map(saldo));
      await guardar(UNA, {
        ...{ que: "Heladera", fecha: "2026-10-05", total: "100000.03", mes: "2026-10", cuotas: 6 },
        ...{ daily: false, paga, entre: entre === 2 ? [FACU, AGOS] : [entre] },
        movimiento: heladera,
      });
      expect(await miPlan(UNA)).toMatchObject({ id: heladera, antes_hasta: "2026-11" });
      expect(await miPlan(OTRA)).toMatchObject({ primer_mes: "2026-10", antes_hasta: null });
      for (const [i, mes] of meses.entries()) {
        const antes = await saldo(mes);
        const grupo = money((await cuentas(mes)).facu ?? "", "ARS");
        // hasta noviembre no se mueve nada; después, lo de antes queda quieto y sigue el grupo
        const difiere = sub(add(antes, grupo), hoy[i] ?? money("0", "ARS")).amount;
        expect(difiere >= -2n && difiere <= 2n, `${mes}: ${difiere}`).toBe(true);
        if (mes < "2026-12") expect([antes, grupo.amount]).toEqual([hoy[i], 0n]);
        else expect(antes).toEqual(hoy[2]);
      }
    });

  prueba("una que era toda tuya no arrastra meses viejos a la cuenta de antes", async () => {
    await plan({ reparto: "mio", reparto_con: [] });
    await guardar(UNA, {
      ...{ fecha: "2026-10-05", total: "100000.03", mes: "2026-10", cuotas: 6, daily: false },
      movimiento: heladera,
    });
    expect((await miPlan(UNA))?.antes_hasta).toBeNull();
  });

  prueba("lo que no cierra no entra", async () => {
    await plan({ owner_id: OTRA, reparto: "mio", reparto_con: [] });
    const mal: [string | RegExp, Partial<Gasto>][] = [
      ["cuotas", { ...tres, cuotas: 5 }],
      ["cuotas", { ...tres, cuotas: 0 }],
      ["cuotas", { cuotas: 3 }],
      ["partes", { ...tres, solos: [[FACU, "10"]] }],
      ["antes_del_arranque", { ...tres, fecha: "2026-08-01", mes: "2026-09" }],
      // el plan de la otra no se liga
      [/duplicate key/, { ...tres, movimiento: heladera }],
    ];
    for (const [codigo, x] of mal)
      expect(await falla(guardar(UNA, x)), JSON.stringify(x)).toMatch(codigo);
    expect(await todo("select 1 from public.planes_de_cuotas where gasto_id is not null")).toEqual(
      [],
    );
  });

  prueba(
    "de a tres, a quien deja de participar se le va el plan sin pasar por su papelera",
    async () => {
      await todo(
        "insert into public.miembros (id, grupo_id, usuario_id, nombre) values ($1, $2, $3, 'Yami')",
        [NADIE, GRUPO, OTRO],
      );
      await guardar(UNA, { ...tres, entre: [FACU, AGOS, NADIE] });
      expect(await miPlan(OTRO)).toMatchObject({ reparto: "varios" });
      await guardar(UNA, { ...tres, version: 1 });
      expect(await miPlan(OTRO)).toBeUndefined();
      expect(await enPapelera(OTRO)).toEqual([]);
    },
  );

  prueba("nadie de afuera la toca, y directo se cambia solo lo privado", async () => {
    await guardar(UNA, tres);
    await plan({ owner_id: INTRUSA, reparto: "mio", reparto_con: [] });
    for (const p of [
      () => guardar(INTRUSA, { ...tres, version: 1 }),
      () => guardar(INTRUSA, { ...tres, id: SUPER, movimiento: heladera }),
      () => llamar(INTRUSA, "borrar_gasto", CENA, 1),
      () => llamar(INTRUSA, "sacar_del_grupo", CENA, 1),
      () => llamar(INTRUSA, "restaurar_gasto", CENA),
    ])
      expect(await falla(p())).toBe("no_encontrado");
    expect(await miPlan(INTRUSA)).toBeUndefined();
    const con = (cambio: string, u: string | null = UNA, rol?: Rol) =>
      como(
        u,
        `update public.planes_de_cuotas set ${cambio} where gasto_id = '${CENA}' returning 1`,
        [],
        rol,
      );
    expect(await con(`medio_id = '${idDe(UNA, 4)}', canal = 'modo', nota = 'x'`)).toHaveLength(1);
    for (const c of [
      ...["total = 1", "cantidad = 6", "mi_parte = 0", "gasto_id = null", "primer_mes = '2027-02'"],
      ...["antes_hasta = '2026-11'", "reparto = 'mio', reparto_con = '{}'"],
    ])
      expect(await falla(con(c)), c).toBe(`del_grupo ${CENA}`);
    expect(await falla(con("total = 1", null, "service_role"))).toBe(`del_grupo ${CENA}`);
    expect(
      await falla(como(UNA, "delete from public.planes_de_cuotas where gasto_id is not null")),
    ).toBe(`del_grupo ${CENA}`);
    expect(
      await falla(
        como(UNA, "update public.planes_de_cuotas set gasto_id = $1 where gasto_id is null", [
          CENA,
        ]),
      ),
    ).toBe(`del_grupo ${CENA}`);
  });
});

it("la cuenta de un mes: lo que venía, cada lado y lo que pagó cada una", () => {
  const g = (id: string, paga: string, total: string, mes: string, extra = {}) => ({
    ...{ id, grupo_id: GRUPO, descripcion: id, fecha: `${mes}-01`, hora: null, total, mes },
    ...{ moneda: "ARS", pagado_por: paga, cantidad: 1, es_daily: true, version: 1 },
    ...{ saldado_hasta: null, borrado_at: null, created_at: "", ...extra },
  });
  const gastos = [
    g("cena", FACU, "100000", "2026-12"),
    g("hotel", AGOS, "120000", "2027-01", { es_daily: false }),
    g("heladera", FACU, "90000", "2026-12", { es_daily: false, cantidad: 3 }),
    g("super", AGOS, "20000", "2027-01"),
  ];
  const partes = gastos.flatMap((x) =>
    [FACU, AGOS].map((m) => ({
      ...{ gasto_id: x.id, miembro_id: m, grupo_id: GRUPO, solo: null },
      monto: String(Number(x.total) / 2),
    })),
  );
  const pagos = [
    {
      ...{ id: "p", grupo_id: GRUPO, de: AGOS, a: FACU, monto: "5000", moneda: "ARS" },
      ...{ fecha: "2027-01-10", nota: null, version: 1, borrado_at: null, created_at: "" },
    },
  ];
  const c = cuentaDelGrupo(
    { grupo: { id: GRUPO, desde: "2026-12" }, gastos, partes, pagos, historial: [] },
    FACU,
    "2027-01",
    "ARS",
  );
  const v = toDecimalString;
  expect([c.venia, c.daily.efecto, c.delMes.efecto, c.pagos, c.saldo].map(v)).toEqual([
    ...["65000.00", "-10000.00", "-45000.00", "-5000.00", "5000.00"],
  ]);
  expect([...c.delMes.pago].map(([m, x]) => [m, v(x)])).toEqual([
    [AGOS, "120000.00"],
    [FACU, "30000.00"],
  ]);
  expect(c.lineas.map((l) => [l.gasto?.id ?? "pago", l.cuota?.numero ?? null, v(l.monto)])).toEqual(
    [
      ["hotel", null, "120000.00"],
      ["heladera", 2, "30000.00"],
      ["super", null, "20000.00"],
      ["pago", null, "5000.00"],
    ],
  );
});

it("el control encuentra lo que no cierra", async () => {
  await db.exec("begin");
  try {
    await guardar(UNA);
    for (const [romper, dice] of [
      ["update public.partes set monto = 1", /no suman/],
      ["delete from public.movimientos where gasto_id is not null", /Falta la fila/],
      ["update public.movimientos set mi_parte = 1 where gasto_id is not null", /no es igual/],
      ["update public.movimientos set pagado_por = null where gasto_id is not null", /no es igual/],
      ["update public.gastos_de_grupo set borrado_at = now()", /sin su gasto/],
      ["update public.gastos_de_grupo set cantidad = 3, es_daily = false", /plan de cuotas/],
      [viejo("x", "2026-12-01", FACU, "10", "5"), /pisa un mes/],
    ] as const) {
      await db.exec("savepoint sano");
      await db.exec(romper);
      const [x] = await todo<{ problema: string }>(CONTROL_DE_GRUPOS);
      expect(x?.problema, romper).toMatch(dice);
      await db.exec("rollback to savepoint sano");
    }
  } finally {
    await db.exec("rollback");
  }
});

/** Lo que deja el script que arranca el grupo: `pone` pagó `total` y la otra le debe `deuda`. */
const viejo = (
  ref: string,
  fecha: string,
  pone: string,
  total: string,
  deuda: string,
  extra = "",
) =>
  `insert into public.historial_de_grupo
     (grupo_id, fuente, ref, orden, fecha, descripcion, total, moneda, pagado_por, debe, deuda, es_pago)
   values ('${GRUPO}', 'splitwise', '${ref}', 1, '${fecha}', 'Viejo', ${total}, '${extra || "ARS"}', '${pone}',
     '${pone === FACU ? AGOS : FACU}', ${deuda}, ${total === deuda})`;

describe("lo que ya estaba saldado al arrancar", () => {
  prueba(
    "esas cuotas se ven y no mueven el saldo, las que siguen sí, y editar no lo cambia",
    async () => {
      const compra = { total: "60000", daily: false, cuotas: 6 };
      await guardar(UNA, compra);
      await todo("update public.gastos_de_grupo set saldado_hasta = '2026-12' where id = $1", [
        CENA,
      ]);
      expect(await cuentas("2026-12")).toMatchObject({ facu: "0.00", agos: "0.00" });
      expect(await cuentas("2027-02")).toMatchObject({ facu: "10000.00", agos: "-10000.00" });
      // tu parte de esa cuota sigue siendo tu gasto
      const plan = await miPlan(UNA);
      const cuota = plan && planDe(plan).cuotas[0];
      expect(cuota && toDecimalString(miParteDeCuota(plan, cuota))).toBe("5000.00");

      await guardar(OTRA, { ...compra, version: 1, total: "120000" });
      expect(await cuentas("2026-12")).toMatchObject({ facu: "0.00", agos: "0.00" });
      expect(await cuentas("2027-01")).toMatchObject({ facu: "10000.00", agos: "-10000.00" });

      const [grupo] = await filas(UNA, "grupos");
      if (!grupo) throw new Error("Sin grupo");
      const { lineas, delMes } = cuentaDelGrupo(
        {
          grupo,
          gastos: await filas(UNA, "gastos_de_grupo"),
          partes: await filas(UNA, "partes"),
          ...{ pagos: [], historial: [] },
        },
        ...([FACU, "2026-12", "ARS"] as const),
      );
      expect(lineas.map((l) => [l.cuota?.numero, l.saldada, toDecimalString(l.monto)])).toEqual([
        [1, true, "20000.00"],
      ]);
      expect(delMes.pago.size).toBe(0);
      for (const [u, rol] of [
        [UNA, "authenticated"],
        [null, "service_role"],
      ] as const)
        expect(
          await falla(como(u, "update public.gastos_de_grupo set saldado_hasta = null", [], rol)),
        ).toMatch("permission denied");
    },
  );
});

describe("el historial de antes del grupo", () => {
  prueba("da el saldo con que empieza y no suma en el mes de nadie", async () => {
    const antes = await todo("select to_jsonb(m) as m from public.movimientos m order by id");
    await todo(viejo("1", "2026-10-02", FACU, "1000", "500"));
    await todo(viejo("2", "2026-11-10", AGOS, "300.01", "150.01"));
    await todo(viejo("3", "2026-11-20", AGOS, "100", "100"));
    await todo(viejo("4", "2026-11-20", FACU, "9", "9", "USD"));
    expect(await cuentas("2026-10")).toMatchObject({ facu: "500.00", agos: "-500.00" });
    expect(await cuentas("2026-11")).toMatchObject({ facu: "249.99", agos: "-249.99" });
    await guardar(UNA);
    expect(await cuentas()).toMatchObject({
      ...{ facu: "50249.99", agos: "-50249.99" },
      ...{ "daily de facu": "50000.00", "daily de agos": "50000.00" },
    });
    expect(
      await todo(
        "select to_jsonb(m) as m from public.movimientos m where gasto_id is null order by id",
      ),
    ).toEqual(antes);

    const [grupo] = await filas(UNA, "grupos");
    if (!grupo) throw new Error("Sin grupo");
    const historial = await filas(UNA, "historial_de_grupo");
    const c = cuentaDelGrupo(
      { grupo, gastos: [], partes: [], pagos: [], historial },
      FACU,
      "2026-11",
      "ARS",
    );
    const v = toDecimalString;
    expect([c.venia, c.historial, c.daily.efecto, c.pagos, c.saldo].map(v)).toEqual([
      ...["500.00", "-250.01", "0.00", "0.00", "249.99"],
    ]);
    expect(c.lineas.map((l) => [l.viejo?.es_pago, v(l.monto), v(l.efecto)])).toEqual([
      [false, "300.01", "-150.01"],
      [true, "100.00", "-100.00"],
    ]);
  });

  prueba("lo ven las dos, nadie de afuera, y no lo escribe nadie", async () => {
    await todo(viejo("1", "2026-10-02", FACU, "1000", "500"));
    expect(await filas(UNA, "historial_de_grupo")).toHaveLength(1);
    expect(await filas(OTRA, "historial_de_grupo")).toEqual(await filas(UNA, "historial_de_grupo"));
    expect(await filas(INTRUSA, "historial_de_grupo")).toEqual([]);
    expect(await falla(como(null, "select 1 from public.historial_de_grupo"))).toMatch(
      "permission denied",
    );
    for (const sql of [
      viejo("2", "2026-10-02", AGOS, "10", "5"),
      "update public.historial_de_grupo set deuda = 1",
      "delete from public.historial_de_grupo",
    ])
      for (const [u, rol] of [
        [UNA, "authenticated"],
        [OTRA, "authenticated"],
        [INTRUSA, "authenticated"],
        [null, "service_role"],
      ] as const)
        expect(await falla(como(u, sql, [], rol)), sql).toMatch("permission denied");
  });

  prueba("la misma fila no entra dos veces, ni una que no cierra o es de otro grupo", async () => {
    await todo(viejo("1", "2026-10-02", FACU, "1000", "500"));
    for (const [sql, dice] of [
      [viejo("1", "2026-10-02", FACU, "1000", "500"), "duplicate key"],
      [viejo("2", "2026-10-02", FACU, "10", "11"), "historial_deuda_valida"],
      [viejo("2", "2026-10-02", FACU, "10", "0"), "historial_deuda_valida"],
      [viejo("2", "2026-10-02", miembroDe(INTRUSA), "10", "5"), "foreign key"],
    ] as const)
      expect(await falla(como(null, sql, [], "postgres" as Rol)), sql).toMatch(dice);
  });
});

describe("nadie de afuera", () => {
  prueba("no ve nada: ni el grupo, ni sus gastos, ni la actividad", async () => {
    await guardar(UNA);
    await llamar(UNA, "guardar_pago", PAGO, GRUPO, null, AGOS, FACU, "5", "ARS", "2026-12-22");
    for (const t of [
      "grupos",
      "miembros",
      "gastos_de_grupo",
      "partes",
      "pagos_de_grupo",
      "actividad_de_grupo",
      "fichas_de_miembros",
    ]) {
      const col = t === "grupos" ? "id" : "grupo_id";
      const ve = (u: string) =>
        como(u, `select 1 from public.${t}${t[0] === "f" ? "" : ` where ${col} = '${GRUPO}'`}`);
      expect((await ve(UNA)).length, t).toBeGreaterThan(0);
      expect((await ve(OTRA)).length, t).toBeGreaterThan(0);
      expect(await ve(INTRUSA), t).toEqual([]);
      expect(await falla(como(null, `select 1 from public.${t}`)), t).toMatch("permission denied");
    }
    // las fichas son de cada una: qué persona es la otra entre las tuyas no se comparte
    expect(await filas(UNA, "fichas_de_miembros")).toEqual([
      { miembro_id: AGOS, persona_id: idDe(UNA, 1) },
    ]);
  });

  prueba("ninguna función le sirve, aunque sepa los ids", async () => {
    await guardar(UNA);
    await llamar(UNA, "guardar_pago", PAGO, GRUPO, null, AGOS, FACU, "5", "ARS", "2026-12-22");
    await movimiento(INTRUSA, NADIE);
    const antes = await todo("select to_jsonb(m) as m from public.movimientos m order by id");
    const suyas = [miembroDe(INTRUSA), miembroDe(INTRUSA).replace(/21$/, "22")];
    const intentos: [string, Promise<unknown>][] = [];
    const probar = async (que: string, p: () => Promise<unknown>) => {
      const r = await falla(p());
      intentos.push([que, Promise.resolve(r)]);
      return r;
    };
    // en el grupo ajeno
    await probar("guardar", () => guardar(INTRUSA, { version: 1 }));
    await probar("cargar", () => guardar(INTRUSA, { id: SUPER }));
    await probar("ligar", () => guardar(INTRUSA, { id: SUPER, movimiento: NADIE }));
    // con el id de un gasto ajeno desde su propio grupo
    await probar("llevárselo", () =>
      guardar(INTRUSA, { grupo: SU_GRUPO, version: 1, paga: suyas[0], entre: suyas }),
    );
    for (const f of ["borrar_gasto", "sacar_del_grupo"])
      await probar(f, () => llamar(INTRUSA, f, CENA, 1));
    await probar("restaurar_gasto", () => llamar(INTRUSA, "restaurar_gasto", CENA));
    await probar("ligar_pago", () => llamar(INTRUSA, "ligar_pago", CENA, NADIE));
    const pago = (grupo: string, version: number | null, id: string, de?: string, a?: string) =>
      llamar(INTRUSA, "guardar_pago", id, grupo, version, de, a, "9", "ARS", "2026-12-22");
    await probar("pagar", () => pago(GRUPO, null, SUPER, AGOS, FACU));
    await probar("cambiar pago", () => pago(GRUPO, 1, PAGO, AGOS, FACU));
    await probar("llevarse el pago", () => pago(SU_GRUPO, 1, PAGO, suyas[0], suyas[1]));
    await probar("borrar_pago", () => llamar(INTRUSA, "borrar_pago", PAGO, 1));
    await probar("restaurar_pago", () => llamar(INTRUSA, "restaurar_pago", PAGO));
    // lo mismo con algo que no existe: el error no dice si está
    await probar("nada", () => llamar(INTRUSA, "borrar_gasto", SUPER, 1));
    for (const [que, r] of intentos) expect(await r, que).toBe("no_encontrado");
    // meter en su grupo a alguien de afuera
    expect(await falla(pago(SU_GRUPO, null, SUPER, suyas[0], FACU))).toBe("partes");
    expect(await todo("select to_jsonb(m) as m from public.movimientos m order by id")).toEqual(
      antes,
    );
  });

  prueba("sin sesión no se llama nada, y las piezas internas tampoco con sesión", async () => {
    const internas = [
      "entrar_al_grupo",
      "ficha_de",
      "lo_compartido",
      "lo_del_pago",
      "llego_solo",
      "mudar_fila",
      "sincronizar_gasto",
      "soltar_filas",
      "importe_valido",
      "quitar_gasto",
      "cuidar_lo_del_grupo",
    ];
    const publicas = [
      "mis_grupos",
      "crear_grupo",
      "guardar_gasto",
      "borrar_gasto",
      "sacar_del_grupo",
      "restaurar_gasto",
      "ligar_pago",
      "guardar_pago",
      "borrar_pago",
      "restaurar_pago",
    ];
    const pueden = await todo<{ f: string; definer: boolean; anon: boolean; con: boolean }>(
      `select proname::text as f, prosecdef as definer, has_function_privilege('anon', oid, 'execute') as anon,
         has_function_privilege('authenticated', oid, 'execute') as con
       from pg_proc where pronamespace = 'public'::regnamespace and proname = any ($1)`,
      [[...internas, ...publicas]],
    );
    expect(pueden).toHaveLength(internas.length + publicas.length);
    for (const p of pueden) {
      const publica = publicas.includes(p.f);
      expect(p, p.f).toEqual({ f: p.f, definer: publica, anon: false, con: publica });
    }
  });

  prueba("una miembro no puede usar nada de la cuenta de la otra", async () => {
    // el movimiento de la otra: no se liga, no se toca
    await movimiento(OTRA, PAGO);
    expect(await falla(guardar(UNA, { movimiento: PAGO }))).toMatch("duplicate key");
    expect(await falla(guardar(UNA, { medio: idDe(OTRA, 4) }))).toMatch("foreign key");
    expect((await filas(OTRA, "movimientos", `id = '${PAGO}'`))[0]?.gasto_id).toBeNull();
    // ni escribir sus tablas directo, ni sin la función
    await guardar(UNA);
    for (const t of ["grupos", "miembros", "gastos_de_grupo", "partes", "pagos_de_grupo"])
      for (const sql of [`update public.${t} set created_at = now()`, `delete from public.${t}`])
        for (const [u, rol] of [
          [UNA, "authenticated"],
          [null, "service_role"],
        ] as const)
          expect(await falla(como(u, sql, [], rol)), sql).toMatch(
            /permission denied|does not exist/,
          );
    expect(
      await falla(
        como(
          UNA,
          "insert into public.miembros (grupo_id, usuario_id, nombre) values ($1, $2, 'x')",
          [SU_GRUPO, UNA],
        ),
      ),
    ).toMatch("permission denied");
    expect(
      await falla(como(UNA, "update public.fichas_de_miembros set persona_id = persona_id")),
    ).toMatch("permission denied");
  });
});

describe("la fila del grupo no se separa del gasto", () => {
  prueba("directo se cambia solo lo privado; lo demás, borrarla o atar otra, no", async () => {
    await guardar(UNA);
    const con = (cambio: string, u: string | null = UNA, rol?: Rol) =>
      como(
        u,
        `update public.movimientos set ${cambio} where gasto_id = '${CENA}' returning 1`,
        [],
        rol,
      );
    expect(await con(`medio_id = '${idDe(UNA, 4)}', canal = 'modo', nota = 'x'`)).toHaveLength(1);
    for (const c of [
      "monto = 1",
      "mi_parte = 0",
      "gasto_id = null",
      "descripcion = 'x'",
      "estado = 'a_confirmar'",
      "reparto = 'mio', reparto_con = '{}'",
      "mes_impacto = '2027-01'",
      "pagado_por = null, monto = 2",
    ])
      expect(await falla(con(c)), c).toBe(`del_grupo ${CENA}`);
    // el Worker tampoco
    expect(await falla(con("monto = 1", null, "service_role"))).toBe(`del_grupo ${CENA}`);
    expect(
      await falla(como(UNA, "delete from public.movimientos where gasto_id is not null")),
    ).toBe(`del_grupo ${CENA}`);
    expect(
      await falla(
        como(UNA, "update public.movimientos set gasto_id = $1 where id = $2", [
          CENA,
          idDe(UNA, 5),
        ]),
      ),
    ).toBe(`del_grupo ${CENA}`);
    await llamar(UNA, "borrar_gasto", CENA, 1);
    expect(
      await como(
        UNA,
        "update public.movimientos set gasto_id = $1, mi_parte = 1 where id = $2 returning gasto_id, mi_parte",
        [CENA, idDe(UNA, 5)],
      ),
    ).toEqual([{ gasto_id: null, mi_parte: null }]);
  });

  prueba("una fila suelta que se borra vuelve sola, sin meterse de nuevo en el grupo", async () => {
    await movimiento(UNA, PAGO, deMP);
    await guardar(UNA, { movimiento: PAGO });
    await llamar(OTRA, "borrar_gasto", CENA, 1);
    await como(UNA, "delete from public.movimientos where id = $1", [PAGO]);
    await llamar(UNA, "restaurar", "movimientos", PAGO);
    expect(await filas(UNA, "movimientos", `id = '${PAGO}'`)).toMatchObject([
      { gasto_id: null, mi_parte: null, estado: "a_confirmar" },
    ]);
    expect(await mia(OTRA)).toBeUndefined();
  });
});

describe("armar el grupo", () => {
  const invitar = (de: string, a: string) =>
    todo(
      "update public.invitaciones set usuario_id = $1, token = null, usada_at = now() where owner_id = $2",
      [a, de],
    );
  const crear = (u: string, persona = idDe(UNA, 1)) =>
    llamar(u, "crear_grupo", "Casa", persona, "2027-01");

  prueba(
    "con quien creó su cuenta con tu invitación, y cada una queda ligada a su ficha",
    async () => {
      await todo("delete from public.grupos where id = $1", [GRUPO]);
      expect(await falla(crear(UNA))).toBe("sin_cuenta");
      await invitar(UNA, OTRA);
      // la ficha de otra persona no sirve
      expect(await falla(crear(OTRA))).toBe("sin_cuenta");
      const grupo = await crear(UNA);
      for (const u of [UNA, OTRA]) {
        expect(await filas(u, "grupos")).toMatchObject([
          { id: grupo, nombre: "Casa", desde: "2027-01" },
        ]);
        expect(await filas(u, "miembros")).toHaveLength(2);
        expect(await filas(u, "fichas_de_miembros")).toHaveLength(1);
      }
      expect((await filas(UNA, "fichas_de_miembros"))[0]?.persona_id).toBe(idDe(UNA, 1));
      expect(await falla(crear(UNA))).toBe(`ya_hay_grupo ${grupo}`);
      expect(await falla(crear(INTRUSA))).toBe("sin_cuenta");
    },
  );

  prueba("si borra su cuenta, queda su nombre y el historial de la otra no se rompe", async () => {
    await guardar(UNA);
    await todo("delete from auth.users where id = $1", [OTRA]);
    expect(await filas(UNA, "miembros")).toContainEqual(
      expect.objectContaining({ id: AGOS, usuario_id: null, nombre: "Alguien" }),
    );
    expect(await mia(UNA)).toMatchObject({ mi_parte: "50000.00000000" });
    // lo viejo se corrige; algo nuevo con quien ya no está, no
    expect(await guardar(UNA, { version: 1, total: "90000" })).toBe(2);
    expect(await falla(guardar(UNA, { id: SUPER }))).toBe("sin_cuenta");
  });
});
