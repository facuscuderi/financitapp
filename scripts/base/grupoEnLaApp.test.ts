/**
 * El grupo como lo usa la app: las funciones de `src/data/grupo.ts` y la papelera, con la cache de verdad y el cliente de
 * Supabase contra la base local. Y lo que hace el Worker con un pago que ya estaba en el grupo.
 */
import type { PGlite } from "@electric-sql/pglite";
import { PostgrestClient } from "@supabase/postgrest-js";
import { QueryClient } from "@tanstack/react-query";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const base = vi.hoisted(() => ({
  supabase: null as unknown,
}));
vi.mock("../../src/data/supabase", () => ({
  get supabase() {
    return base.supabase;
  },
}));

import { nuevaId } from "../../src/data/cambios";
import { consultas } from "../../src/data/consultas";
import {
  borrarGasto,
  borrarPago,
  type ContextoDelGasto,
  cambiosDeGasto,
  crearGrupo,
  type FallaDeGrupo,
  type GastoAGuardar,
  guardarGasto,
  guardarPago,
  ligarPago,
  miFilaDe,
  miMiembro,
  restaurarGasto,
  sacarDelGrupo,
} from "../../src/data/grupo";
import { lista } from "../../src/data/lista";
import { enGrupo } from "../../src/data/motor";
import { papelera, recuperar } from "../../src/data/papelera";
import type { Fila } from "../../src/data/tablas";
import { dividirEnGrupo, money } from "../../src/domain";
import type { Salida } from "../../worker/mercadopago/pagos";
import { procesarSalidas } from "../../worker/salidas";
import { supabaseLocal, tokenDe } from "./auth";
import { CONTROL_DE_GRUPOS } from "./grupo";
import { baseLocal } from "./local";
import { GRUPO, idDe, miembroDe, OTRA, sembrar, UNA } from "./sembrar";

const URL_LOCAL = "https://base.test";
const FACU = miembroDe(UNA);
const AGOS = miembroDe(OTRA);
const ars = (v: string) => money(v, "ARS");

let db: PGlite;
let qc: QueryClient;
let fichas: Fila<"fichas_de_miembros">[];

const local: typeof fetch = (a, b) => supabaseLocal(db)(String(a), b);
/** Desde acá, la app está abierta con la cuenta de esa persona. */
async function entrar(usuario: string) {
  const c = new PostgrestClient(`${URL_LOCAL}/rest/v1`, {
    headers: { authorization: `Bearer ${tokenDe(usuario)}` },
    fetch: local,
  });
  base.supabase = { from: c.from.bind(c), rpc: c.rpc.bind(c) };
  qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  fichas = await qc.fetchQuery(consultas.fichasDeMiembros());
}

beforeAll(async () => {
  db = await baseLocal();
  await sembrar(db);
}, 60_000);
afterAll(() => db.close());
beforeEach(async () => {
  vi.stubGlobal("fetch", local);
  await entrar(UNA);
});
afterEach(async () => {
  expect((await db.query(CONTROL_DE_GRUPOS)).rows).toEqual([]);
  vi.unstubAllGlobals();
  await db.exec(`delete from public.actividad_de_grupo; 
    delete from public.planes_de_cuotas where gasto_id is not null;
    delete from public.movimientos where gasto_id is not null or origen = 'mercado_pago';
    delete from public.gastos_de_grupo; delete from public.pagos_de_grupo; delete from public.papelera;
    delete from public.pagos_mp where id like 'pago:%'`);
});

const gasto = (cambios: Partial<GastoAGuardar> = {}): GastoAGuardar => {
  const total = cambios.total ?? ars("100000");
  const pagadoPor = cambios.pagadoPor ?? FACU;
  return {
    id: nuevaId(),
    grupo: GRUPO,
    descripcion: "Fábrica de pastas",
    fecha: "2026-12-20",
    hora: "21:30:00",
    total,
    pagadoPor,
    mes: "2026-12",
    esDaily: true,
    cuotas: 1,
    partes: dividirEnGrupo(total, pagadoPor, [FACU, AGOS]),
    medio: null,
    canal: null,
    nota: null,
    ...cambios,
  };
};
const leer = async <T extends "gastos_de_grupo" | "partes" | "movimientos" | "planes_de_cuotas">(
  t: T,
  id: string,
) => {
  const col = t === "gastos_de_grupo" ? "id" : "gasto_id";
  return qc.fetchQuery({ ...lista(t, { eq: { [col]: id } as never }), staleTime: 0 }) as Promise<
    Fila<T>[]
  >;
};
/** Todo lo de un gasto, para editarlo como lo haría un panel. */
async function abrir(
  id: string,
  yo = FACU,
): Promise<ContextoDelGasto & { gasto: Fila<"gastos_de_grupo"> }> {
  const [g] = await leer("gastos_de_grupo", id);
  if (!g) throw new Error("No está");
  const [mov] = await leer("movimientos", id);
  const [plan] = await leer("planes_de_cuotas", id);
  return {
    yo,
    fichas,
    antes: { gasto: g, partes: await leer("partes", id) },
    mia: mov ?? plan,
    gasto: g,
  };
}
const enVivo = <T>(clave: readonly unknown[]) => qc.getQueryData<T[]>(clave) ?? [];
const plata = (f: object) =>
  Object.fromEntries(
    Object.entries(f)
      .filter(([k]) => !["created_at", "id"].includes(k))
      .map(([k, v]) => [
        k,
        ["monto", "mi_parte", "solo_mio", "total", "solo"].includes(k) && v !== null
          ? Number(v).toFixed(2)
          : v,
      ]),
  );

describe("guardar", () => {
  it("lo que se ve en el acto es lo mismo que deja la base, en todos los repartos", async () => {
    const casos: [string, string, Partial<GastoAGuardar>][] = [
      ["a medias, pagué yo", FACU, { medio: idDe(UNA, 4), canal: "modo", nota: "x" }],
      ["a medias, pagó la otra", FACU, { pagadoPor: AGOS, medio: idDe(UNA, 4) }],
      ["todo de la otra", FACU, { partes: dividirEnGrupo(ars("100000"), FACU, [AGOS]) }],
      [
        "todo mío, pagó la otra",
        FACU,
        { pagadoPor: AGOS, partes: dividirEnGrupo(ars("100000"), AGOS, [FACU]) },
      ],
      [
        "con «Solo mío» y centavos",
        FACU,
        {
          total: ars("100.01"),
          partes: dividirEnGrupo(ars("100.01"), FACU, [FACU, AGOS], new Map([[FACU, ars("20")]])),
        },
      ],
      [
        "en cuotas, pagué yo",
        FACU,
        { esDaily: false, cuotas: 3, mes: "2027-01", medio: idDe(UNA, 4) },
      ],
      [
        "en cuotas, pagó la otra",
        FACU,
        { esDaily: false, cuotas: 6, mes: "2027-01", pagadoPor: AGOS },
      ],
    ];
    for (const [que, yo, c] of casos) {
      const tabla = (c.cuotas ?? 1) > 1 ? "planes_de_cuotas" : "movimientos";
      const x = gasto(c);
      const en = { yo, fichas };
      const cambios = cambiosDeGasto(x, en);
      await guardarGasto(qc, x, en, true);
      const [g] = await leer("gastos_de_grupo", x.id);
      const [m] = await leer(tabla, x.id);
      const partes = await leer("partes", x.id);
      const de = (t: string) =>
        cambios.flatMap((k) => (k.tabla === t && k.tipo === "crear" ? [plata(k.fila)] : []));
      expect(de("gastos_de_grupo"), que).toEqual([plata(g ?? {})]);
      expect(de(tabla), que).toEqual([plata(m ?? {})]);
      expect(de("partes"), que).toEqual(expect.arrayContaining(partes.map(plata)));
      expect(m && enGrupo(m), que).toBe(true);
    }
  });

  it("aparece en el acto con el mismo id que en la base, y si la base rechaza vuelve atrás", async () => {
    const mes = consultas.movimientosDelMes("2026-12");
    const gastos = consultas.gastosDeGrupo(GRUPO);
    await qc.fetchQuery(mes);
    await qc.fetchQuery(gastos);
    const x = gasto();
    const guardado = guardarGasto(qc, x, { yo: FACU, fichas });
    await vi.waitFor(() =>
      expect(enVivo<Fila<"movimientos">>(mes.queryKey).filter((m) => m.gasto_id)).toHaveLength(1),
    );
    const [optimista] = enVivo<Fila<"movimientos">>(mes.queryKey).filter((m) => m.gasto_id);
    expect(await guardado).toBe(1);
    const [real] = await leer("movimientos", x.id);
    expect(real?.id).toBe(optimista?.id);

    await qc.fetchQuery({ ...gastos, staleTime: 0 });
    const antes = enVivo(gastos.queryKey);
    const otro = gasto({ descripcion: "Lo mismo" });
    const error = await guardarGasto(qc, otro, { yo: FACU, fichas }).catch((e) => e);
    expect(error).toMatchObject({
      codigo: "repetido",
      detalle: x.id,
    } satisfies Partial<FallaDeGrupo>);
    expect(enVivo(gastos.queryKey)).toEqual(antes);
    expect(await guardarGasto(qc, otro, { yo: FACU, fichas }, true)).toBe(1);
  });

  it("editar desde la otra cuenta, y una versión vieja avisa cuál hay", async () => {
    const x = gasto();
    await guardarGasto(qc, x, { yo: FACU, fichas });
    const vieja = await abrir(x.id);
    await entrar(OTRA);
    const total = ars("80000");
    const nuevo = { ...x, total, partes: dividirEnGrupo(total, FACU, [FACU, AGOS]) };
    const en = await abrir(x.id, AGOS);
    expect(await guardarGasto(qc, nuevo, en)).toBe(2);
    const [m] = await leer("movimientos", x.id);
    expect(plata(m ?? {})).toEqual(plata(miFilaDe(nuevo, en) ?? {}));
    await entrar(UNA);
    expect(await guardarGasto(qc, x, vieja).catch((e) => e)).toMatchObject({
      codigo: "version",
      detalle: "2",
    });
    expect((await leer("movimientos", x.id))[0]?.monto).toBe("80000.00000000");
  });

  it("borrar, la Papelera con su Deshacer, sacar del grupo y restaurar", async () => {
    const x = gasto();
    await guardarGasto(qc, x, { yo: FACU, fichas });
    let g = await abrir(x.id);
    expect(await borrarGasto(qc, g.gasto, g.mia)).toBe(2);
    await entrar(OTRA);
    const [b] = await qc.fetchQuery(papelera());
    expect(b).toMatchObject({ tabla: "movimientos", gasto_id: x.id, monto: "100000.00000000" });
    if (!b) return;
    await recuperar(qc, b);
    expect(await leer("movimientos", x.id)).toHaveLength(1);
    await recuperar(qc, b, true);
    expect(await leer("movimientos", x.id)).toEqual([]);
    expect(await restaurarGasto(qc, x.id)).toBe(5);
    await entrar(UNA);
    g = await abrir(x.id);
    await sacarDelGrupo(qc, g.gasto, g.mia);
    const [m] = await leer("movimientos", x.id);
    expect(m).toMatchObject({ reparto: "mio", mi_parte: null });
    expect(m && enGrupo(m)).toBe(false);
  });

  it("un pago entre las dos: guardar, cambiar, borrar y la Papelera", async () => {
    const pagos = () => qc.fetchQuery({ ...consultas.pagosDeGrupo(GRUPO), staleTime: 0 });
    const x = {
      ...{ id: nuevaId(), grupo: GRUPO, de: AGOS, a: FACU },
      ...{ monto: ars("40000.50"), fecha: "2026-12-22", medio: idDe(UNA, 4), nota: "mía" },
    };
    const tuyo = async () =>
      (await qc.fetchQuery({ ...consultas.misPagosDeGrupo(), staleTime: 0 })).filter(
        (p) => p.pago_id === x.id,
      );
    await tuyo();
    const guardando = guardarPago(qc, x);
    await vi.waitFor(() =>
      expect(
        enVivo<Fila<"mis_pagos_de_grupo">>(consultas.misPagosDeGrupo().queryKey).filter(
          (p) => p.pago_id === x.id,
        ),
      ).toMatchObject([{ medio_id: idDe(UNA, 4), nota: "mía" }]),
    );
    expect(await guardando).toBe(1);
    expect(await tuyo()).toMatchObject([{ medio_id: idDe(UNA, 4), nota: "mía" }]);
    // solo cambia lo tuyo: el pago queda en la misma versión
    const otraNota = { ...x, nota: "otra" };
    expect(await guardarPago(qc, otraNota, (await pagos())[0], (await tuyo())[0])).toBe(1);
    expect(await tuyo()).toMatchObject([{ nota: "otra" }]);
    const sinNada = { ...x, medio: null, nota: " " };
    expect(await guardarPago(qc, sinNada, (await pagos())[0], (await tuyo())[0])).toBe(1);
    expect(await tuyo()).toEqual([]);
    expect(await guardarPago(qc, { ...x, monto: ars("9") }, (await pagos())[0])).toBe(2);
    const [p] = await pagos();
    expect(p).toMatchObject({ monto: "9.00000000", version: 2 });
    if (!p) return;
    await borrarPago(qc, p);
    expect(await pagos()).toEqual([]);
    const [b] = await qc.fetchQuery(papelera());
    expect(b).toMatchObject({ tabla: "pagos_de_grupo", sentido: "me_paso", monto: "9.00000000" });
    if (!b) return;
    await recuperar(qc, b);
    expect(await pagos()).toHaveLength(1);
    await recuperar(qc, b, true);
    expect(await pagos()).toEqual([]);
  });

  it("tu lugar en el grupo, y sin invitación aceptada no hay grupo", async () => {
    expect(miMiembro(await qc.fetchQuery(consultas.miembros()), GRUPO, UNA)).toBe(FACU);
    expect(await crearGrupo(qc, "Casa", idDe(UNA, 1), "2027-01").catch((e) => e)).toMatchObject({
      codigo: "sin_cuenta",
    });
  });
});

describe("cuotas", () => {
  const enCuotas = { esDaily: false, cuotas: 3, mes: "2027-01" };
  it("de una vez a cuotas y al revés: tu fila se muda en el acto con su id y lo suyo", async () => {
    const x = gasto({ medio: idDe(UNA, 4), nota: "x" });
    await guardarGasto(qc, x, { yo: FACU, fichas });
    const antes = await abrir(x.id);
    const planes = lista("planes_de_cuotas", { eq: { gasto_id: x.id } as never });
    await qc.fetchQuery(planes);
    const cambio = guardarGasto(qc, { ...x, ...enCuotas }, antes);
    await vi.waitFor(() => expect(enVivo(planes.queryKey)).toHaveLength(1));
    const [optimista] = enVivo<Fila<"planes_de_cuotas">>(planes.queryKey);
    expect(await cambio).toBe(2);
    const [plan] = await leer("planes_de_cuotas", x.id);
    expect(plata(plan ?? {})).toEqual(plata(optimista ?? {}));
    expect(plan).toMatchObject({ id: antes.mia?.id, medio_id: idDe(UNA, 4), nota: "x" });
    expect(await leer("movimientos", x.id)).toEqual([]);
    expect(await guardarGasto(qc, x, await abrir(x.id))).toBe(3);
    expect(await leer("planes_de_cuotas", x.id)).toEqual([]);
    expect((await leer("movimientos", x.id))[0]?.id).toBe(antes.mia?.id);
  });

  it("borrar, la Papelera con su Deshacer, sacar y restaurar", async () => {
    const x = gasto(enCuotas);
    await guardarGasto(qc, x, { yo: FACU, fichas });
    let g = await abrir(x.id);
    expect(await borrarGasto(qc, g.gasto, g.mia)).toBe(2);
    const [b] = await qc.fetchQuery(papelera());
    expect(b).toMatchObject({ tabla: "planes_de_cuotas", gasto_id: x.id });
    if (!b) return;
    await recuperar(qc, b);
    expect(await leer("planes_de_cuotas", x.id)).toHaveLength(1);
    await recuperar(qc, b, true);
    expect(await leer("planes_de_cuotas", x.id)).toEqual([]);
    await restaurarGasto(qc, x.id);
    g = await abrir(x.id);
    await sacarDelGrupo(qc, g.gasto, g.mia);
    const [p] = await leer("planes_de_cuotas", x.id);
    expect(p).toMatchObject({ reparto: "mio", mi_parte: null });
    expect(p && enGrupo(p)).toBe(false);
  });
});

describe("lo que llega solo (worker/salidas.ts)", () => {
  const cfg = { url: URL_LOCAL, clave: "sb_secret_prueba" };
  const salida = (id: string): Salida => ({
    id,
    fecha: "2026-12-20",
    hora: "21:35",
    monto: "100000.00",
    moneda: "ARS",
    claves: ["nombre:pastas"],
    nombre: "Pastas",
    medio: "Mercado Pago",
    cuotas: 1,
  });
  const llegan = (dueno: string, ...ids: string[]) =>
    procesarSalidas(cfg, dueno, ids.map(salida), {
      origen: "mercado_pago",
      nombreDe: () => "Transferencia",
    });

  it("si la otra ya cargó lo que pagaste, tu pago es repetido; a ella no le cuenta como suyo", async () => {
    await entrar(OTRA);
    const x = gasto();
    await guardarGasto(qc, x, { yo: AGOS, fichas });
    expect(await llegan(UNA, "pago:1")).toMatchObject({ repetido: 1, a_confirmar: 0 });
    // un segundo pago igual es otro gasto
    expect(await llegan(UNA, "pago:2")).toMatchObject({ repetido: 0, a_confirmar: 1 });
    // la fila de Agos la pagó Facu: un pago de ella por lo mismo es otra cosa
    expect(await llegan(OTRA, "pago:3")).toMatchObject({ repetido: 0, a_confirmar: 1 });
  });

  it("un pago ya ligado al grupo no hace pasar por repetido a otro igual", async () => {
    await llegan(UNA, "pago:1");
    const pendientes = () => qc.fetchQuery({ ...consultas.aConfirmar(), staleTime: 0 });
    const [llego] = await pendientes();
    const x = gasto();
    await guardarGasto(qc, x, { yo: FACU, fichas, mia: llego });
    expect(await pendientes()).toEqual([]);
    expect(await llegan(UNA, "pago:1", "pago:2")).toMatchObject({ repetido: 0, a_confirmar: 1 });
  });

  it("si el pago llegó antes de que la otra lo cargue, se liga y queda uno", async () => {
    await llegan(UNA, "pago:1");
    const [llego] = await qc.fetchQuery(consultas.aConfirmar());
    await entrar(OTRA);
    const x = gasto();
    await guardarGasto(qc, x, { yo: AGOS, fichas });
    await entrar(UNA);
    const [era] = await leer("movimientos", x.id);
    if (!era || !llego) throw new Error("Falta una fila");
    await ligarPago(qc, era, llego);
    expect(await leer("movimientos", x.id)).toMatchObject([
      { id: llego.id, origen: "mercado_pago", estado: "confirmado", mi_parte: "50000.00000000" },
    ]);
    expect(await qc.fetchQuery({ ...consultas.aConfirmar(), staleTime: 0 })).toEqual([]);
  });
});
