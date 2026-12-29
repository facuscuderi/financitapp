import { createECDH, createHmac, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { atender as apiDeTablas } from "../../scripts/base/api";
import { supabaseLocal } from "../../scripts/base/auth";
import { CONTROL_DE_GRUPOS } from "../../scripts/base/grupo";
import { baseLocal, comoUsuario } from "../../scripts/base/local";
import { GRUPO, idDe, miembroDe, OTRA, sembrar, UNA } from "../../scripts/base/sembrar";
import { atenderCola, avisoDeLaBase, ESPERA, FALLAS, INTENTOS, type Mensaje } from "./cola";
import type { Aviso } from "./mandar";

/**
 * De punta a punta sobre la base local: guardar con las funciones del grupo, el pedido que arma el trigger, la cola y el envío. UNA
 * hace de Facu y OTRA de Agos.
 */
const FACU = miembroDe(UNA);
const AGOS = miembroDe(OTRA);
const DE_FACU = idDe(UNA, 23);
const SECRETO = `v1,whsec_${randomBytes(32).toString("base64")}`;
const id = (n: number) => `99999999-0000-4000-8000-${String(n).padStart(12, "0")}`;

let db: PGlite;
let env: Env;
let cola: { body: Mensaje; delay?: number }[];
let colaRota = false;
const servicio = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
const alLog = vi.fn();
const sql = async <T = Record<string, unknown>>(q: string, v: unknown[] = []) =>
  (await db.query<T>(q, v)).rows;

beforeAll(async () => {
  db = await baseLocal();
  await sembrar(db);
  await sql("update public.dispositivos set p256dh = $1, auth = $2", [
    createECDH("prime256v1").generateKeys("base64url"),
    randomBytes(16).toString("base64url"),
  ]);
  await sql("update public.personas set nombre = 'Agos' where owner_id = $1", [UNA]);
  await sql("update public.personas set nombre = 'Facu' where owner_id = $1", [OTRA]);
  const { privateKey } = (await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign", "verify"],
  )) as CryptoKeyPair;
  const send = async (body: Mensaje, o?: { delaySeconds?: number }) => {
    if (colaRota) throw new Error("sin cola");
    cola.push({ body, delay: o?.delaySeconds });
  };
  env = {
    SUPABASE_URL: "https://base.test",
    SUPABASE_SECRET_KEY: "sb_secret_prueba",
    VAPID_CLAVE: JSON.stringify(await crypto.subtle.exportKey("jwk", privateKey)),
    AVISOS_SECRET: SECRETO,
    AVISOS: {
      send,
      sendBatch: async (ms: { body: Mensaje }[]) => {
        for (const m of ms) await send(m.body);
      },
    },
  } as unknown as Env;
}, 60_000);
afterAll(() => db.close());

beforeEach(async () => {
  cola = [];
  colaRota = false;
  servicio.mockReset().mockResolvedValue(new Response(null, { status: 201 }));
  alLog.mockReset();
  const local = supabaseLocal(db);
  vi.stubGlobal("fetch", (a: string, b: RequestInit) =>
    a.startsWith("https://base.test") ? local(a, b) : servicio(a, b),
  );
  vi.spyOn(console, "warn").mockImplementation(alLog);
  vi.spyOn(console, "error").mockImplementation(alLog);
  await db.exec(`
    delete from public.movimientos where gasto_id is not null;
    delete from public.planes_de_cuotas where gasto_id is not null;
    delete from public.actividad_de_grupo; delete from public.gastos_de_grupo;
    delete from public.pagos_de_grupo where borrado_at is null or id::text like '9999%';
    delete from public.procesos; delete from net.pedidos; delete from public.preferencias_de_avisos; delete from vault.decrypted_secrets;
    update public.dispositivos set created_at = now() - interval '1 day', ultimo_at = null;`);
  await sql("insert into vault.decrypted_secrets values ('avisos_firma', $1)", [SECRETO]);
});

/** Como lo hace la app: con la sesión de esa persona, y queda guardado. */
async function como(usuario: string, f: string, args: unknown[]) {
  return db.transaction(async (tx) => {
    await tx.query("select set_config('request.jwt.claims', $1, true)", [
      JSON.stringify({ sub: usuario }),
    ]);
    await tx.exec("set local role authenticated");
    const { rows } = await tx.query<{ v: number }>(
      `select public.${f}(${args.map((_, i) => `$${i + 1}`).join(", ")}) as v`,
      args,
    );
    return rows[0]?.v as number;
  });
}
interface Gasto {
  version: number | null;
  que: string;
  fecha: string;
  total: string;
  moneda: string;
  paga: string;
  facu: string;
  agos: string;
  nota: string;
  cuotas: number;
}
/** Un gasto de los dos. Sin decir nada: Merienda, $ 20.000 a medias, pagada por Agos. */
function gasto(usuario: string, n: number, g: Partial<Gasto> = {}) {
  const x = {
    ...{ version: null, que: "Merienda en Las Violetas", fecha: "2026-12-20", moneda: "ARS" },
    ...{ total: "20000", facu: "10000", agos: "10000", paga: AGOS, nota: "Mi nota", cuotas: 1 },
    ...g,
  };
  const partes = [
    { miembro: FACU, monto: x.facu, solo: null },
    { miembro: AGOS, monto: x.agos, solo: null },
  ].filter((p) => p.monto !== "0");
  return como(usuario, "guardar_gasto", [
    ...[id(n), GRUPO, x.version, x.que, x.fecha, "17:00", x.total, x.moneda, x.paga, "2026-12"],
    ...[x.cuotas === 1, JSON.stringify(partes), null, null, null, x.nota, true, x.cuotas],
  ]);
}
const pago = (
  usuario: string,
  n: number,
  monto: string,
  version: number | null = null,
  de = AGOS,
) =>
  como(usuario, "guardar_pago", [
    ...[
      id(n),
      GRUPO,
      version,
      de,
      de === AGOS ? FACU : AGOS,
      monto,
      "ARS",
      "2026-12-22",
      "Secreta",
    ],
  ]);

/** Los pedidos que la base le hizo al Worker, tal como los mandaría `pg_net`. */
async function llegan() {
  const pedidos = await sql<{ url: string; cuerpo: string; headers: Record<string, string> }>(
    "select url, body::text as cuerpo, headers from net.pedidos order by id",
  );
  await sql("delete from net.pedidos");
  for (const p of pedidos) {
    const r = await avisoDeLaBase(
      new Request(p.url, { method: "POST", headers: p.headers, body: p.cuerpo }),
      env,
    );
    expect(r.status).toBe(202);
  }
  return pedidos;
}
/** Atiende un mensaje y dice qué hizo la cola con él: `listo`, o en cuántos segundos vuelve. */
async function atender(body: Mensaje, attempts = 1): Promise<"listo" | number> {
  let r: "listo" | number = "listo";
  const m = {
    body,
    attempts,
    ack: () => undefined,
    retry: (o: { delaySeconds: number }) => {
      r = o.delaySeconds;
    },
  };
  await atenderCola({ messages: [m] } as unknown as MessageBatch<Mensaje>, env);
  return r;
}
/** Pasa el minuto: la cola junta lo pendiente. Devuelve lo que sale para cada dispositivo. */
async function pasaUnMinuto() {
  await llegan();
  const juntar = cola.splice(0);
  for (const m of juntar) expect(await atender(m.body)).toBe("listo");
  return cola.map((m) => m.body).filter((m) => m.que === "mandar");
}
/** Los avisos de ese rato, como los lee la persona. */
const leidos = async () =>
  (await pasaUnMinuto()).map(({ aviso }) => [aviso.titulo, aviso.texto].map(sinDuros));
const sinDuros = (s: string) => s.replaceAll("\u00a0", " ");
const uno = async (): Promise<Aviso> => {
  const ms = await pasaUnMinuto();
  expect(ms).toHaveLength(1);
  const { aviso } = ms[0] as Extract<Mensaje, { que: "mandar" }>;
  return { ...aviso, titulo: sinDuros(aviso.titulo), texto: sinDuros(aviso.texto) };
};
const nuevoRato = () => {
  cola = [];
};

describe("qué dice cada aviso", () => {
  it("cargó", async () => {
    await gasto(OTRA, 1);
    expect(await uno()).toEqual({
      titulo: "Agos cargó Merienda en Las Violetas",
      texto: "$ 20.000, tu parte es $ 10.000",
      abre: `https://financitapp.com/compartido/agos#gasto=${id(1)}`,
      tag: id(1),
    });
  });

  it("cargó uno que pagaste vos", async () => {
    await gasto(OTRA, 1, {
      que: "Cena",
      total: "100000",
      facu: "50000",
      agos: "50000",
      paga: FACU,
    });
    expect(await leidos()).toEqual([
      ["Agos cargó Cena", "$ 100.000, los pagaste vos. Tu parte es $ 50.000"],
    ]);
  });

  it("cargó uno todo de Agos que pagaste vos, o uno todo tuyo", async () => {
    await gasto(OTRA, 1, { que: "Remera", facu: "0", agos: "20000", paga: FACU });
    expect(await leidos()).toEqual([["Agos cargó Remera", "$ 20.000, los pagaste vos"]]);
    nuevoRato();
    await gasto(OTRA, 2, { que: "Libro", facu: "20000", agos: "0" });
    expect(await leidos()).toEqual([["Agos cargó Libro", "$ 20.000, tu parte es $ 20.000"]]);
  });

  it("cargó en cuotas, en dólares y con centavos", async () => {
    await gasto(OTRA, 1, { que: "Heladera", cuotas: 6 });
    expect(await leidos()).toEqual([
      ["Agos cargó Heladera", "$ 20.000 en 6 cuotas, tu parte es $ 10.000"],
    ]);
    nuevoRato();
    await gasto(OTRA, 2, {
      que: "Netflix",
      moneda: "USD",
      total: "11.17",
      facu: "5.58",
      agos: "5.59",
    });
    expect(await leidos()).toEqual([["Agos cargó Netflix", "US$ 11,17, tu parte es US$ 5,58"]]);
  });

  it("cambió tu parte", async () => {
    await gasto(OTRA, 1);
    await pasaUnMinuto();
    nuevoRato();
    await gasto(OTRA, 1, { version: 1, total: "24000", facu: "12000", agos: "12000" });
    expect(await uno()).toMatchObject({
      titulo: "Agos cambió Merienda en Las Violetas",
      texto: "Tu parte pasó de $ 10.000 a $ 12.000",
      abre: `https://financitapp.com/compartido/agos#gasto=${id(1)}`,
    });
  });

  it("cambió quién pagó, aunque tu parte sea igual", async () => {
    await gasto(OTRA, 1);
    await pasaUnMinuto();
    nuevoRato();
    await gasto(OTRA, 1, { version: 1, paga: FACU });
    expect(await leidos()).toEqual([
      ["Agos cambió Merienda en Las Violetas", "Ahora figura que pagaste vos"],
    ]);
    nuevoRato();
    await gasto(OTRA, 1, { version: 2, facu: "5000", agos: "15000" });
    expect(await leidos()).toEqual([
      [
        "Agos cambió Merienda en Las Violetas",
        "Tu parte pasó de $ 10.000 a $ 5.000. Ahora figura que pagó Agos",
      ],
    ]);
  });

  it("cambió el total de uno que pagaste, o las cuotas: tu parte es igual y el saldo no", async () => {
    await gasto(OTRA, 1, { paga: FACU });
    await pasaUnMinuto();
    nuevoRato();
    await gasto(OTRA, 1, { version: 1, paga: FACU, total: "25000", agos: "15000" });
    expect((await leidos())[0]?.[1]).toBe("El total pasó de $ 20.000 a $ 25.000");
    nuevoRato();
    await gasto(OTRA, 1, { version: 2, paga: FACU, total: "25000", agos: "15000", cuotas: 3 });
    expect((await leidos())[0]?.[1]).toBe("Ahora va en 3 cuotas");
    nuevoRato();
    await gasto(OTRA, 1, { version: 3, paga: FACU, total: "25000", agos: "15000" });
    expect((await leidos())[0]?.[1]).toBe("Ahora va en un solo pago");
  });

  it("borró, recuperó y sacó del grupo", async () => {
    await gasto(OTRA, 1);
    await pasaUnMinuto();
    nuevoRato();
    await como(OTRA, "borrar_gasto", [id(1), 1]);
    expect(await leidos()).toEqual([
      [
        "Agos borró Merienda en Las Violetas",
        "Tu parte era $ 10.000. Lo podés recuperar por 7 días",
      ],
    ]);
    nuevoRato();
    await como(OTRA, "restaurar_gasto", [id(1)]);
    expect(await leidos()).toEqual([
      ["Agos recuperó Merienda en Las Violetas", "Tu parte vuelve a ser $ 10.000"],
    ]);
    nuevoRato();
    await como(OTRA, "sacar_del_grupo", [id(1), 3]);
    expect(await leidos()).toEqual([
      ["Agos sacó Merienda en Las Violetas del grupo", "Tu parte era $ 10.000"],
    ]);
  });

  it("un pago: te pasó, le pasaste, lo cambió, lo borró y lo recuperó", async () => {
    await pago(OTRA, 1, "59200");
    expect(await uno()).toEqual({
      titulo: "Agos te pasó $ 59.200",
      texto: "Ya está anotado en lo que comparten",
      abre: "https://financitapp.com/compartido/agos",
      tag: id(1),
    });
    nuevoRato();
    await pago(OTRA, 1, "60000", 1);
    expect(await leidos()).toEqual([
      ["Agos cambió un pago", "Ahora figura que Agos te pasó $ 60.000"],
    ]);
    nuevoRato();
    await como(OTRA, "borrar_pago", [id(1), 2]);
    expect(await uno()).toMatchObject({
      titulo: "Agos borró un pago de $ 60.000",
      texto: "Lo podés recuperar por 7 días",
      abre: "https://financitapp.com/compartido/agos#actividad",
    });
    nuevoRato();
    await como(OTRA, "restaurar_pago", [id(1)]);
    expect(await leidos()).toEqual([
      ["Agos recuperó un pago de $ 60.000", "Vuelve a contar en lo que comparten"],
    ]);
    nuevoRato();
    await pago(OTRA, 2, "59200", null, FACU);
    expect(await leidos()).toEqual([
      ["Agos anotó que le pasaste $ 59.200", "Ya está anotado en lo que comparten"],
    ]);
  });

  it("varios: cuántos y cuánto suman, sin mezclar pesos con dólares", async () => {
    for (const n of [1, 2, 3, 4]) await gasto(OTRA, n);
    expect(await uno()).toEqual({
      titulo: "Agos cargó 4 gastos",
      texto: "Suman $ 80.000, tu parte es $ 40.000",
      abre: "https://financitapp.com/compartido/agos",
      tag: GRUPO,
    });
    nuevoRato();
    await gasto(OTRA, 5);
    await gasto(OTRA, 6, { moneda: "USD", total: "40", facu: "20", agos: "20" });
    expect(await leidos()).toEqual([
      ["Agos cargó 2 gastos", "Suman $ 20.000 y US$ 40, tu parte es $ 10.000 y US$ 20"],
    ]);
  });

  it("varias cosas distintas en el mismo rato", async () => {
    await gasto(OTRA, 1);
    await gasto(OTRA, 2);
    await pasaUnMinuto();
    nuevoRato();
    await gasto(OTRA, 3);
    await gasto(OTRA, 4);
    await gasto(OTRA, 1, { version: 1, facu: "5000", agos: "15000" });
    await pago(OTRA, 5, "100");
    expect(await leidos()).toEqual([
      [
        "Agos hizo 4 cambios en lo que comparten",
        "Cargó 2 gastos, cambió un gasto y anotó un pago",
      ],
    ]);
    nuevoRato();
    await como(OTRA, "borrar_gasto", [id(3), 1]);
    await como(OTRA, "borrar_gasto", [id(4), 1]);
    expect(await leidos()).toEqual([["Agos borró 2 gastos", "Los podés recuperar por 7 días"]]);
  });

  it("armó el grupo", async () => {
    await sql(
      "insert into public.actividad_de_grupo (grupo_id, miembro_id, que) values ($1, $2, 'creo')",
      [GRUPO, FACU],
    );
    expect(await uno()).toEqual({
      titulo: "Facu armó un grupo con vos",
      texto: "Lo que cargue cualquiera de los dos lo ven los dos",
      abre: "https://financitapp.com/compartido/facu",
      tag: GRUPO,
    });
  });

  it("con los montos ocultos no va ningún número", async () => {
    await sql("insert into public.preferencias_de_avisos (owner_id, montos) values ($1, false)", [
      UNA,
    ]);
    const ver = "Abrí Financitapp para ver tu parte";
    const pasos: [() => Promise<unknown>, string, string][] = [
      [() => gasto(OTRA, 1, { que: "Cena" }), "Agos cargó Cena", ver],
      [
        () => gasto(OTRA, 1, { que: "Cena", version: 1, facu: "5000", agos: "15000" }),
        "Agos cambió Cena",
        ver,
      ],
      [
        () => gasto(OTRA, 1, { que: "Cena", version: 2, facu: "5000", agos: "15000", paga: FACU }),
        "Agos cambió Cena",
        "Ahora figura que pagaste vos",
      ],
      [
        () => como(OTRA, "borrar_gasto", [id(1), 3]),
        "Agos borró Cena",
        "Lo podés recuperar por 7 días",
      ],
      [() => como(OTRA, "restaurar_gasto", [id(1)]), "Agos recuperó Cena", ver],
      [() => como(OTRA, "sacar_del_grupo", [id(1), 5]), "Agos sacó Cena del grupo", ver],
      [() => pago(OTRA, 2, "59200"), "Agos te pasó plata", "Abrí Financitapp para ver cuánto"],
      [() => pago(OTRA, 2, "100", 1), "Agos cambió un pago", "Abrí Financitapp para ver cuánto"],
      [
        () => como(OTRA, "borrar_pago", [id(2), 2]),
        "Agos borró un pago",
        "Lo podés recuperar por 7 días",
      ],
      [
        () => pago(OTRA, 3, "59200", null, FACU),
        "Agos anotó que le pasaste plata",
        "Abrí Financitapp para ver cuánto",
      ],
      [() => Promise.all([gasto(OTRA, 4), gasto(OTRA, 5)]), "Agos cargó 2 gastos", ver],
    ];
    for (const [hacer, titulo, texto] of pasos) {
      nuevoRato();
      await hacer();
      expect(await leidos()).toEqual([[titulo, texto]]);
      expect(JSON.stringify(cola)).not.toMatch(/\$|10\.?000|59\.?200/);
    }
  });

  it("nunca lleva la nota de nadie", async () => {
    await gasto(OTRA, 1, { nota: "Regalo sorpresa" });
    await pago(OTRA, 2, "100");
    // una actividad de cuando la nota iba en el pago
    await sql(
      `update public.actividad_de_grupo set despues = despues || '{"nota": "Secreta"}' where pago_id is not null`,
    );
    await llegan();
    const ultimo = cola.at(-1)?.body as Extract<Mensaje, { que: "juntar" }>;
    const [t] = await sql<{ t: string }>("select public.tomar_avisos($1)::text as t", [
      ultimo.actividad,
    ]);
    expect(t?.t).toContain("Merienda");
    expect(t?.t).not.toMatch(/nota|Secreta|sorpresa/);
  });
});

describe("varios seguidos, editados o borrados", () => {
  const nada = async () => expect(await leidos()).toEqual([]);

  it("cargó y corrigió: un «cargó» con los números de ahora", async () => {
    await gasto(OTRA, 1);
    await gasto(OTRA, 1, {
      version: 1,
      que: "Merienda",
      total: "30000",
      facu: "15000",
      agos: "15000",
    });
    expect(await leidos()).toEqual([["Agos cargó Merienda", "$ 30.000, tu parte es $ 15.000"]]);
  });

  it("cargó y borró: nada", async () => {
    await gasto(OTRA, 1);
    await como(OTRA, "borrar_gasto", [id(1), 1]);
    await nada();
  });

  it("borró y recuperó, o recuperó y borró: nada", async () => {
    await gasto(OTRA, 1);
    await pasaUnMinuto();
    nuevoRato();
    await como(OTRA, "borrar_gasto", [id(1), 1]);
    await como(OTRA, "restaurar_gasto", [id(1)]);
    await nada();
    nuevoRato();
    await como(OTRA, "borrar_gasto", [id(1), 3]);
    await pasaUnMinuto();
    nuevoRato();
    await como(OTRA, "restaurar_gasto", [id(1)]);
    await como(OTRA, "borrar_gasto", [id(1), 5]);
    await nada();
  });

  it("cambió el nombre, la fecha o la nota: nada", async () => {
    await gasto(OTRA, 1);
    await pasaUnMinuto();
    nuevoRato();
    await gasto(OTRA, 1, { version: 1, que: "Otro nombre", fecha: "2026-12-21", nota: "Otra" });
    await nada();
  });

  it("espera un minuto, y si en ese rato hizo algo más lo lleva el último", async () => {
    await gasto(OTRA, 1);
    await gasto(OTRA, 2);
    await llegan();
    expect(cola.map((m) => m.delay)).toEqual([ESPERA, ESPERA]);
    const [primero, segundo] = cola.splice(0);
    await atender(primero?.body as Mensaje);
    expect(cola).toEqual([]);
    await atender(segundo?.body as Mensaje);
    expect(cola).toHaveLength(1);
  });

  it("a los cinco minutos del más viejo sale igual, y lo que ya salió no se repite", async () => {
    await gasto(OTRA, 1);
    await gasto(OTRA, 2);
    await gasto(OTRA, 3);
    await sql(
      `update public.avisos_pendientes p set created_at = now() - interval '6 minutes'
       from public.actividad_de_grupo a where a.id = p.actividad_id and a.gasto_id = $1`,
      [id(1)],
    );
    await llegan();
    const [, segundo, tercero] = cola.splice(0);
    await atender(segundo?.body as Mensaje);
    expect(cola.map((m) => (m.body as { aviso: Aviso }).aviso.titulo)).toEqual([
      "Agos cargó 3 gastos",
    ]);
    nuevoRato();
    await atender(tercero?.body as Mensaje);
    await atender(segundo?.body as Mensaje);
    expect(cola).toEqual([]);
  });

  it("lo que se perdió sale con el próximo, hasta un día después", async () => {
    await gasto(OTRA, 1);
    await gasto(OTRA, 2);
    await sql("delete from net.pedidos"); // el Worker no contestó
    await sql(
      `update public.avisos_pendientes p set created_at = now() - case a.gasto_id when $1 then interval '25 hours' else interval '3 hours' end
       from public.actividad_de_grupo a where a.id = p.actividad_id`,
      [id(1)],
    );
    await gasto(OTRA, 3);
    expect((await leidos())[0]?.[0]).toBe("Agos cargó 2 gastos");
  });

  it("lo que hace cada uno va aparte: a vos te llega solo lo del otro", async () => {
    await gasto(OTRA, 1, { que: "De Agos" });
    await gasto(UNA, 2, { que: "De Facu" });
    const ms = await pasaUnMinuto();
    expect(ms.map((m) => [m.dispositivo, m.aviso.titulo])).toEqual([
      [DE_FACU, "Agos cargó De Agos"],
      [idDe(OTRA, 23), "Facu cargó De Facu"],
    ]);
  });
});

describe("a quién le llega", () => {
  it("a cada dispositivo de quien lo quiere recibir", async () => {
    await sql(
      `insert into public.dispositivos (owner_id, endpoint, p256dh, auth, nombre)
       select owner_id, 'https://fcm.googleapis.com/fcm/send/otro', p256dh, auth, 'Chrome' from public.dispositivos where id = $1`,
      [DE_FACU],
    );
    await gasto(OTRA, 1);
    expect(await pasaUnMinuto()).toHaveLength(2);
    await sql("delete from public.dispositivos where nombre = 'Chrome'");
  });

  describe("cada preferencia apaga solo lo suyo", () => {
    /** El mismo pedido que hace la app (`guardarPreferencia`), con su sesión: solo esa, y lo demás queda como estaba. */
    const apagar = async (que: string) => {
      const url = new URL("https://base.test/rest/v1/preferencias_de_avisos?on_conflict=owner_id");
      const r = await apiDeTablas(db, UNA, "POST", url, JSON.stringify({ [que]: false }));
      expect(r.status).toBe(201);
    };
    let mandado = "";
    /** Todo lo que puede pasar, cada cosa en su rato: qué títulos llegaron. */
    const todo = async () => {
      const pasos = [
        () => gasto(OTRA, 1, { que: "Cena" }),
        () => gasto(OTRA, 1, { que: "Cena", version: 1, facu: "5000", agos: "15000" }),
        () => como(OTRA, "borrar_gasto", [id(1), 2]),
        () => como(OTRA, "restaurar_gasto", [id(1)]),
        () => pago(OTRA, 50, "10"),
        () =>
          sql(
            "insert into public.actividad_de_grupo (grupo_id, miembro_id, que) values ($1, $2, 'creo')",
            [GRUPO, AGOS],
          ),
      ];
      const llegaron: string[] = [];
      mandado = "";
      for (const hacer of pasos) {
        nuevoRato();
        await hacer();
        llegaron.push(...(await leidos()).map(([titulo]) => titulo as string));
        mandado += JSON.stringify(cola);
      }
      return llegaron;
    };
    const GASTOS = ["Agos cargó Cena", "Agos armó un grupo con vos"];
    const CAMBIOS = ["Agos cambió Cena", "Agos borró Cena", "Agos recuperó Cena"];
    const PAGOS = ["Agos te pasó $ 10"];
    const ordenados = (xs: string[]) => [...xs].sort();

    it("sin elegir nada, llega todo", async () => {
      expect(ordenados(await todo())).toEqual(ordenados([...GASTOS, ...CAMBIOS, ...PAGOS]));
    });
    it("«Un gasto nuevo»", async () => {
      await apagar("gastos");
      expect(ordenados(await todo())).toEqual(ordenados([...CAMBIOS, ...PAGOS]));
    });
    it("«Un cambio en tu parte»", async () => {
      await apagar("cambios");
      expect(ordenados(await todo())).toEqual(ordenados([...GASTOS, ...PAGOS]));
    });
    it("«Plata que se pasan»", async () => {
      await apagar("pagos");
      expect(ordenados(await todo())).toEqual(ordenados([...GASTOS, ...CAMBIOS]));
    });
    it("«Mostrar los montos»: llega todo, sin ningún número", async () => {
      await apagar("montos");
      expect(ordenados(await todo())).toEqual(
        ordenados([...GASTOS, ...CAMBIOS, "Agos te pasó plata"]),
      );
      expect(mandado).not.toContain("$");
    });
    it("dos apagadas, una después de la otra", async () => {
      await apagar("gastos");
      await apagar("pagos");
      expect(ordenados(await todo())).toEqual(ordenados(CAMBIOS));
    });
    it("lo que apaga una persona no le apaga nada a la otra", async () => {
      await sql("insert into public.preferencias_de_avisos (owner_id, gastos) values ($1, false)", [
        OTRA,
      ]);
      expect(await todo()).toHaveLength(6);
    });
  });

  it("si nadie más tiene un dispositivo, la base ni llama", async () => {
    await db.exec("begin");
    try {
      await sql("delete from public.dispositivos where owner_id = $1", [UNA]);
      await sql(
        "insert into public.actividad_de_grupo (grupo_id, miembro_id, que) values ($1, $2, 'creo')",
        [GRUPO, AGOS],
      );
      expect(await sql("select 1 from net.pedidos")).toEqual([]);
      expect(await sql("select 1 from public.avisos_pendientes")).toEqual([]);
    } finally {
      await db.exec("rollback");
    }
  });
});

describe("nunca frena un gasto", () => {
  const seGuarda = async () => {
    expect(await gasto(OTRA, 1)).toBe(1);
    expect(await sql("select 1 from public.gastos_de_grupo where id = $1", [id(1)])).toHaveLength(
      1,
    );
    expect(await sql("select 1 from public.actividad_de_grupo")).toHaveLength(1);
    expect(await sql(CONTROL_DE_GRUPOS)).toEqual([]);
  };
  /** Rompe algo de la base, prueba y lo deja como estaba. */
  const roto = async (romper: string, arreglar: string) => {
    await db.exec(romper);
    try {
      await seGuarda();
    } finally {
      await db.exec(arreglar);
    }
  };

  it("sin el secreto: apagado, y no queda nada pendiente", async () => {
    await sql("delete from vault.decrypted_secrets");
    await seGuarda();
    expect(await sql("select 1 from net.pedidos")).toEqual([]);
    expect(await sql("select 1 from public.avisos_pendientes")).toEqual([]);
  });
  it("con un secreto mal cargado", async () => {
    await sql("update vault.decrypted_secrets set decrypted_secret = 'v1,whsec_no es base64!'");
    await seGuarda();
  });
  it("sin pg_net", () =>
    roto("alter schema net rename to net_no", "alter schema net_no rename to net"));
  it("sin Vault", () =>
    roto("alter schema vault rename to vault_no", "alter schema vault_no rename to vault"));
  it("sin las tablas de los avisos", () =>
    roto(
      "alter table public.avisos_pendientes rename to no_esta",
      "alter table public.no_esta rename to avisos_pendientes",
    ));
});

describe("el pedido de la base", () => {
  const pedir = (
    cuerpo: string,
    cambios: Record<string, string> = {},
    con = env,
    metodo = "POST",
  ) => {
    const cuando = String(Math.floor(Date.now() / 1000));
    const firma = (t: string) =>
      createHmac("sha256", Buffer.from(SECRETO.replace("v1,whsec_", ""), "base64"))
        .update(`uno.${t}.${cuerpo}`)
        .digest("base64");
    const t = cambios["webhook-timestamp"] ?? cuando;
    return avisoDeLaBase(
      new Request("https://financitapp.com/api/avisos", {
        method: metodo,
        body: metodo === "GET" ? undefined : cuerpo,
        headers: {
          "webhook-id": "uno",
          "webhook-timestamp": t,
          "webhook-signature": `v1,${firma(t)}`,
          ...cambios,
        },
      }),
      con,
    ).then((r) => r.status);
  };
  const bueno = JSON.stringify({ id: id(1) });

  it("lleva solo el id de la actividad", async () => {
    await gasto(OTRA, 1);
    const [p] = await llegan();
    const [a] = await sql<{ id: string }>("select id from public.actividad_de_grupo");
    expect(JSON.parse(p?.cuerpo ?? "")).toEqual({ id: a?.id });
    expect(JSON.stringify(p?.headers)).not.toMatch(/Merienda|20000|whsec/);
  });
  it("bien firmado, encola; con otra firma, viejo o repetido con otro cuerpo, no", async () => {
    expect(await pedir(bueno)).toBe(202);
    expect(cola).toHaveLength(1);
    const viejo = String(Math.floor(Date.now() / 1000) - 301);
    expect(await pedir(bueno, { "webhook-timestamp": viejo })).toBe(401);
    expect(await pedir(bueno, { "webhook-signature": `v1,${"A".repeat(43)}=` })).toBe(401);
    expect(await pedir(bueno, { "webhook-signature": "" })).toBe(401);
    expect(await pedir(bueno, { "webhook-id": "dos" })).toBe(401);
    expect(cola).toHaveLength(1);
  });
  it("firmado pero sin un id: 400; con otro método, 405; sin configurar, 503", async () => {
    for (const mal of ["", "null", "{}", '{"id":"1"}', `{"id":["${id(1)}"]}`])
      expect(await pedir(mal), mal).toBe(400);
    expect(await pedir(bueno, {}, env, "GET")).toBe(405);
    for (const falta of ["AVISOS_SECRET", "AVISOS", "VAPID_CLAVE"])
      expect(await pedir(bueno, {}, { ...env, [falta]: undefined } as Env), falta).toBe(503);
    expect(cola).toEqual([]);
  });
});

describe("la entrega", () => {
  const listo = async () => {
    await gasto(OTRA, 1);
    const [m] = await pasaUnMinuto();
    nuevoRato();
    return m as Mensaje;
  };
  const dispositivo = async () =>
    (
      await sql<{ ultimo_at: string | null }>(
        "select ultimo_at from public.dispositivos where id = $1",
        [DE_FACU],
      )
    )[0];
  /** Contesta eso el servicio y mira cómo queda, dejando el dispositivo como estaba. */
  const contesta = async (status: number, m: Mensaje, intento = 1) => {
    servicio.mockResolvedValue(new Response(null, { status }));
    return atender(m, intento);
  };

  it("sale cifrada al servicio del navegador y anota cuándo", async () => {
    expect(await contesta(201, await listo())).toBe("listo");
    expect(servicio.mock.calls[0]?.[0]).toBe("https://web.push.apple.com/aaaaaaaa");
    const cuerpo = Buffer.from(servicio.mock.calls[0]?.[1].body as Uint8Array).toString("latin1");
    expect(cuerpo).not.toContain("Merienda");
    expect((await dispositivo())?.ultimo_at).toBeTruthy();
  });
  it("con 429 o 500 vuelve, cada vez más tarde; con otro rechazo, no", async () => {
    const m = await listo();
    expect(await contesta(429, m)).toBe(30);
    expect(await contesta(500, m, 2)).toBe(60);
    expect(await contesta(503, m, 5)).toBe(480);
    expect(await contesta(400, m)).toBe("listo");
    expect(await dispositivo()).toEqual({ ultimo_at: null });
    servicio.mockRejectedValue(new Error("sin red"));
    expect(await atender(m)).toBe(30);
  });
  it("con 404 o 410 borra el dispositivo, salvo recién dado de alta: ahí vuelve", async () => {
    const m = await listo();
    await sql("update public.dispositivos set created_at = now()");
    expect(await contesta(410, m)).toBe(30);
    expect(await dispositivo()).toBeTruthy();
    const [antes] = await sql<{ f: string }>(
      "select to_jsonb(d)::text as f from public.dispositivos d where id = $1",
      [DE_FACU],
    );
    await sql("update public.dispositivos set created_at = now() - interval '11 minutes'");
    expect(await contesta(410, m)).toBe("listo");
    expect(await dispositivo()).toBeUndefined();
    // ya no está: no se le manda nada
    servicio.mockClear();
    expect(await atender(m)).toBe("listo");
    expect(servicio).not.toHaveBeenCalled();
    await sql(
      "insert into public.dispositivos select * from jsonb_populate_record(null::public.dispositivos, $1::text::jsonb)",
      [antes?.f],
    );
  });
  it("si la cola no recibe los avisos, se sueltan y salen con el reintento", async () => {
    await gasto(OTRA, 1);
    await llegan();
    const [m] = cola.splice(0);
    colaRota = true;
    expect(await atender(m?.body as Mensaje)).toBe(30);
    colaRota = false;
    expect(await atender(m?.body as Mensaje, 2)).toBe("listo");
    expect(cola).toHaveLength(1);
  });
  it("si la base no contesta, vuelve", async () => {
    const m = await listo();
    vi.stubGlobal("fetch", async () => new Response("caída", { status: 503 }));
    expect(await atender(m)).toBe(30);
    expect(await atender({ que: "juntar", actividad: id(1), origen: "https://x.test" })).toBe(30);
  });
  it("con los avisos apagados, lo encolado no sale", async () => {
    const m = await listo();
    const { VAPID_CLAVE } = env;
    env.VAPID_CLAVE = undefined;
    expect(await atender(m)).toBe("listo");
    env.VAPID_CLAVE = VAPID_CLAVE;
    expect(servicio).not.toHaveBeenCalled();
  });
  it("a los logs no van nombres, montos ni direcciones", async () => {
    const m = await listo();
    await contesta(500, m);
    await contesta(400, m);
    vi.stubGlobal("fetch", async () => new Response("caída", { status: 503 }));
    await atender(m);
    expect(alLog).toHaveBeenCalled();
    expect(JSON.stringify(alLog.mock.calls)).not.toMatch(
      /Merienda|Agos|20\.000|aaaaaaaa"|sb_secret/,
    );
  });
});

describe("lo que ve el panel de administración", () => {
  const listo = async () => {
    await gasto(OTRA, 1, { que: "Farmacia" });
    const [m] = await pasaUnMinuto();
    return m as Mensaje;
  };
  const anotado = async () =>
    (
      await sql<{ fallas: string[]; ok: boolean; nueva: boolean }>(
        "select fallas, ultima_ok_at is not null as ok, ultima_at > now() - interval '1 minute' as nueva from public.procesos where nombre = 'notificaciones'",
      )
    )[0];
  const contesta = (status: number, m: Mensaje, intento = 1) => {
    servicio.mockResolvedValue(new Response(null, { status }));
    return atender(m, intento);
  };

  it("los intentos son los de la cola", () => {
    const { max_retries } = JSON.parse(
      `{${/"max_retries": \d+/.exec(readFileSync("wrangler.jsonc", "utf8"))?.[0]}}`,
    );
    expect(INTENTOS).toBe(max_retries + 1);
  });
  it("encolar no es una pasada: cuenta cuando sale", async () => {
    const m = await listo();
    expect(await anotado()).toBeUndefined();
    await contesta(201, m);
    expect(await anotado()).toEqual({ fallas: [], ok: true, nueva: true });
  });
  it("lo que no había que mandar también es una pasada buena", async () => {
    await sql("insert into public.preferencias_de_avisos (owner_id, gastos) values ($1, false)", [
      UNA,
    ]);
    expect(await listo()).toBeUndefined();
    expect(await anotado()).toMatchObject({ fallas: [], ok: true });
  });
  it("lo que vuelve no es una falla hasta el último intento", async () => {
    const m = await listo();
    for (let i = 1; i < INTENTOS; i++) await contesta(500, m, i);
    expect(await anotado()).toBeUndefined();
    await contesta(500, m, INTENTOS);
    expect(await anotado()).toEqual({ fallas: [FALLAS.mandar], ok: false, nueva: true });
  });
  it("un rechazo es una falla; un dispositivo que ya no está, no", async () => {
    const m = await listo();
    await contesta(403, m);
    expect((await anotado())?.fallas).toEqual([FALLAS.no]);
    await sql("delete from public.procesos");
    const otro = { ...m, dispositivo: id(404) } as Mensaje;
    await contesta(201, otro);
    expect((await anotado())?.fallas).toEqual([]);
  });
  it("si no se pudo preparar, también", async () => {
    await gasto(OTRA, 1);
    await llegan();
    const [m] = cola.splice(0);
    colaRota = true;
    await atender(m?.body as Mensaje, INTENTOS);
    expect((await anotado())?.fallas).toEqual([FALLAS.juntar]);
  });
  it("la que anda no tapa a la que falló, hasta el día siguiente", async () => {
    const m = await listo();
    await contesta(403, m);
    await contesta(201, m);
    expect(await anotado()).toEqual({ fallas: [FALLAS.no], ok: true, nueva: true });
    await sql("update public.procesos set ultima_at = now() - interval '25 hours'");
    await contesta(201, m);
    expect(await anotado()).toEqual({ fallas: [], ok: true, nueva: true });
  });
  it("no dice de quién, qué era ni cuánto", async () => {
    const m = await listo();
    await contesta(403, m);
    const [fila] = await sql("select * from public.procesos");
    expect(Object.keys(fila ?? {}).sort()).toEqual([
      "fallas",
      "nombre",
      "ultima_at",
      "ultima_ok_at",
    ]);
    expect(JSON.stringify(fila)).not.toMatch(/Agos|Facu|Farmacia|\$|push\.apple|[0-9a-f]{8}-/);
  });
  it("si no se puede anotar, sale igual y una sola vez", async () => {
    const m = await listo();
    const local = globalThis.fetch;
    vi.stubGlobal("fetch", (a: string, b: RequestInit) =>
      a.includes("anotar_notificacion")
        ? Promise.resolve(new Response("caída", { status: 503 }))
        : local(a, b),
    );
    expect(await contesta(201, m)).toBe("listo");
    expect(servicio).toHaveBeenCalledTimes(1);
  });
  it("anotar es solo del Worker", async () => {
    for (const quien of [UNA, null])
      await expect(
        comoUsuario(db, quien, (s) => s("select public.anotar_notificacion('x')")),
      ).rejects.toThrow("permission denied");
  });
});

describe("permisos", () => {
  it("tomar los avisos y ver lo pendiente es solo del Worker", async () => {
    await gasto(OTRA, 1);
    for (const quien of [UNA, OTRA, null]) {
      for (const q of [
        `select public.tomar_avisos('${id(1)}')`,
        "select 1 from public.avisos_pendientes",
        "delete from public.avisos_pendientes",
      ])
        await expect(
          comoUsuario(db, quien, (s) => s(q)),
          q,
        ).rejects.toThrow("permission denied");
    }
  });
  it("cada persona ve y cambia solo sus preferencias", async () => {
    await sql("insert into public.preferencias_de_avisos (owner_id) values ($1), ($2)", [
      UNA,
      OTRA,
    ]);
    await comoUsuario(db, UNA, async (s) => {
      expect(await s("select owner_id from public.preferencias_de_avisos")).toEqual([
        { owner_id: UNA },
      ]);
      expect(
        await s("update public.preferencias_de_avisos set montos = false returning owner_id"),
      ).toEqual([{ owner_id: UNA }]);
    });
    await expect(
      comoUsuario(db, UNA, (s) =>
        s("insert into public.preferencias_de_avisos (owner_id, gastos) values ($1, false)", [
          OTRA,
        ]),
      ),
    ).rejects.toThrow("row-level security");
  });
});
