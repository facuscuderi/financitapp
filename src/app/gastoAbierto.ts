/** Un gasto del grupo con todo lo que hace falta para abrirlo, cambiarlo y deshacer lo que se le hizo. */
import type { QueryClient } from "@tanstack/react-query";
import {
  aplicar,
  borrar,
  borrarGasto,
  type ContextoDelGasto,
  claveDeTabla,
  crear,
  dinero,
  editar,
  esPlan,
  type Fila,
  type GastoAGuardar,
  guardarGasto,
  lista,
  type MiFila,
  sacarDelGrupo,
  type Tabla,
} from "../data";
import { type Currency, sum } from "../domain";

export interface GastoAbierto {
  gasto: Fila<"gastos_de_grupo">;
  partes: readonly Fila<"partes">[];
  /** Tu fila; no hay si no pagaste ni te toca nada. */
  mia?: MiFila;
  /** Quién lo cargó y cuándo. */
  cargo: Pick<Fila<"actividad_de_grupo">, "miembro_id" | "created_at"> | null;
}

/** Lo trae de la cache si es reciente; con `fresco`, siempre de la base. Null si no está (o si no es tuyo). */
export async function leerGasto(
  qc: QueryClient,
  id: string,
  fresco = false,
): Promise<GastoAbierto | null> {
  const staleTime = fresco ? 0 : 60_000;
  const [gastos, partes, movs, planes, cargo] = await Promise.all([
    qc.fetchQuery({ ...lista("gastos_de_grupo", { eq: { id } }), staleTime }),
    qc.fetchQuery({ ...lista("partes", { eq: { gasto_id: id } }), staleTime }),
    qc.fetchQuery({ ...lista("movimientos", { eq: { gasto_id: id } }), staleTime }),
    qc.fetchQuery({ ...lista("planes_de_cuotas", { eq: { gasto_id: id } }), staleTime }),
    qc.fetchQuery({
      ...lista("actividad_de_grupo", { eq: { gasto_id: id, que: "cargo" } }),
      staleTime,
    }),
  ]);
  const gasto = gastos[0];
  return gasto ? { gasto, partes, mia: movs[0] ?? planes[0], cargo: cargo[0] ?? null } : null;
}

/**
 * Lo mismo, con lo que ya está en la cache: abre el panel en el acto. Null si falta algo tuyo, porque guardar sin tu fila borraría
 * con qué pagaste y tu nota.
 */
export function gastoEnCache(qc: QueryClient, id: string, yo: string): GastoAbierto | null {
  const buscar = <T extends Tabla>(t: T, cual: (f: Fila<T>) => boolean): Fila<T>[] => {
    for (const [, filas] of qc.getQueriesData<Fila<T>[]>({ queryKey: claveDeTabla(t) })) {
      const suyas = Array.isArray(filas) ? filas.filter(cual) : [];
      if (suyas.length) return suyas;
    }
    return [];
  };
  const [gasto] = buscar("gastos_de_grupo", (f) => f.id === id);
  if (!gasto || gasto.borrado_at) return null;
  const partes = buscar("partes", (f) => f.gasto_id === id);
  const suma = sum(
    partes.map((p) => dinero(p.monto, gasto.moneda)),
    gasto.moneda as Currency,
  );
  if (suma.amount !== dinero(gasto.total, gasto.moneda).amount) return null;
  const [mia] =
    gasto.cantidad > 1
      ? buscar("planes_de_cuotas", (f) => f.gasto_id === id && f.mi_parte !== null)
      : buscar("movimientos", (f) => f.gasto_id === id && f.mi_parte !== null);
  const tengo = gasto.pagado_por === yo || partes.some((p) => p.miembro_id === yo);
  if (tengo && !mia) return null;
  const [cargo] = buscar("actividad_de_grupo", (f) => f.gasto_id === id && f.que === "cargo");
  return { gasto, partes, mia, cargo: cargo ?? null };
}

/** El gasto como está, listo para volver a guardarlo igual. */
export function comoEsta(a: Pick<GastoAbierto, "gasto" | "partes" | "mia">): GastoAGuardar {
  const { gasto: g, partes, mia } = a;
  return {
    id: g.id,
    grupo: g.grupo_id,
    descripcion: g.descripcion,
    fecha: g.fecha,
    hora: g.hora,
    total: dinero(g.total, g.moneda),
    pagadoPor: g.pagado_por,
    mes: g.mes,
    esDaily: g.es_daily,
    cuotas: g.cantidad,
    partes: partes.map((p) => ({
      miembro: p.miembro_id,
      monto: dinero(p.monto, g.moneda),
      solo: p.solo === null ? null : dinero(p.solo, g.moneda),
    })),
    medio: mia?.medio_id ?? null,
    canal: mia?.canal ?? null,
    nota: mia?.nota ?? null,
  };
}

/** Tu fila vuelve a ser la que era antes de entrar al grupo, con lo que tenía. */
async function volverAComoEra(qc: QueryClient, era: MiFila) {
  const traer = <T extends "movimientos" | "planes_de_cuotas">(t: T) =>
    qc.fetchQuery({ ...lista(t, { eq: { id: era.id } as never }), staleTime: 0 });
  const [mov] = await traer("movimientos");
  const [plan] = await traer("planes_de_cuotas");
  // lo que ata una fila al grupo lo maneja la base
  const { gasto_id: _g, mi_parte: _p, ...lo } = era;
  if (esPlan(era)) {
    if (plan) return aplicar(qc, [editar("planes_de_cuotas", plan, lo as Partial<typeof era>)]);
    const nueva = crear("planes_de_cuotas", { ...era, gasto_id: null, mi_parte: null });
    return aplicar(qc, mov ? [borrar("movimientos", mov), nueva] : [nueva]);
  }
  if (mov) return aplicar(qc, [editar("movimientos", mov, lo as Partial<typeof era>)]);
  const nueva = crear("movimientos", { ...era, gasto_id: null, mi_parte: null });
  return aplicar(qc, plan ? [borrar("planes_de_cuotas", plan), nueva] : [nueva]);
}

/**
 * Deshace lo que hizo `guardarGasto(x, en)`, que dejó la versión `version`: un cambio se vuelve a guardar como estaba, lo nuevo se
 * borra y un movimiento tuyo que había pasado al grupo sale y queda como antes. Si la otra persona lo cambió en el medio, la base
 * lo rechaza.
 */
export async function deshacerGuardado(
  qc: QueryClient,
  x: GastoAGuardar,
  en: ContextoDelGasto,
  version: number,
): Promise<unknown> {
  const ahora = await leerGasto(qc, x.id, true);
  if (!ahora) return;
  const gasto = { ...ahora.gasto, version };
  if (en.antes)
    return guardarGasto(qc, comoEsta({ ...en.antes, mia: en.mia }), {
      ...en,
      antes: { gasto, partes: ahora.partes },
      mia: ahora.mia,
    });
  const { mia } = en;
  // lo que estaba por confirmar vuelve solo a Confirmaciones
  const porConfirmar = mia && !esPlan(mia) && mia.estado === "a_confirmar";
  if (!mia || porConfirmar) return borrarGasto(qc, gasto, ahora.mia);
  await sacarDelGrupo(qc, gasto, ahora.mia);
  return volverAComoEra(qc, mia);
}
