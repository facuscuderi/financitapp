/**
 * Cron del devengo de Nexo (06:05 UTC, apenas después de que Nexo paga): lee de Supabase las operaciones y los
 * plazos fijos de Nexo, arma los intereses que faltan con `devengoPendiente` y los inserta sin pisar nada.
 *
 * Precio para pasar a NEXO el interés de cada día: el de ahora (cache de precios en vivo) para hoy y, para un
 * día que quedó atrás, el cierre del día anterior (es el que más se acerca al de Nexo a las 06 UTC).
 */
import type { Op } from "../../src/app/inversiones";
import { type Fila, selectDe } from "../../src/data/tablas";
import { type Fecha, sumarDias } from "../../src/domain";
import { leer } from "../precios/cache";
import type { Resultado } from "../precios/tareas";
import { configSupabase, insertarNuevas, seleccionar, seleccionarTodo } from "../supabase";
import { devengoPendiente } from "./devengo";

const MAX_DIAS = 31;

export async function devengoNexo(env: Env, ahora = new Date()): Promise<Resultado> {
  const cfg = configSupabase(env);
  if (!cfg) return { ok: [], fallas: ["sin SUPABASE_SECRET_KEY: no se registra el devengo"] };
  const dueno = env.DUENO_ID;
  const hoy: Fecha = ahora.toISOString().slice(0, 10);

  const [plataforma] = await seleccionar<{ id: string }>(
    cfg,
    `plataformas?select=id&owner_id=eq.${dueno}&nombre=eq.Nexo&borrada_at=is.null`,
  );
  if (!plataforma) return { ok: [], fallas: ["no hay plataforma Nexo"] };
  const activos = await seleccionar<{ id: string; ticker: string }>(
    cfg,
    "activos?select=id,ticker&ticker=in.(NEXO,USDT)",
  );
  const ids = new Map(activos.map((a) => [a.ticker, a.id]));
  const nexo = ids.get("NEXO");
  if (!nexo) return { ok: [], fallas: ["no hay NEXO en el catálogo"] };

  const p = plataforma.id;
  const [ops, plazos] = await Promise.all([
    seleccionarTodo<Op>(
      cfg,
      `operaciones?select=${selectDe("operaciones")}&owner_id=eq.${dueno}&or=(plataforma_id.eq.${p},plataforma_destino_id.eq.${p})&order=fecha,id`,
    ),
    seleccionar<Fila<"plazos_fijos">>(
      cfg,
      `plazos_fijos?select=${selectDe("plazos_fijos")}&owner_id=eq.${dueno}&plataforma_id=eq.${p}`,
    ),
  ]);

  // cierres de NEXO desde el plazo más viejo que vence en la ventana (o desde la ventana)
  const ventana = sumarDias(hoy, -MAX_DIAS);
  const desde =
    [
      ventana,
      ...plazos.filter((x) => x.hasta >= ventana && x.hasta <= hoy).map((x) => x.desde),
    ].sort()[0] ?? ventana;
  const cierres = await seleccionar<{ fecha: Fecha; precio: string }>(
    cfg,
    `precios?select=fecha,precio::text&activo_id=eq.${nexo}&fecha=gte.${desde}&order=fecha`,
  );
  const cierre = new Map(cierres.map((c) => [c.fecha, c.precio]));
  const vivo = (await leer(env.PRECIOS, "cripto"))?.datos.nexo?.usd ?? null;

  const r = devengoPendiente({
    hoy,
    ops,
    plataformaId: p,
    activos: ids,
    plazos,
    precioNexo: (d) =>
      (d === hoy ? vivo : null) ?? cierre.get(sumarDias(d, -1)) ?? cierre.get(d) ?? null,
    cierresNexo: cierres,
    maxDias: MAX_DIAS,
  });

  const filas = r.intereses.map((i) => ({
    ...i,
    owner_id: dueno,
    plataforma_id: p,
    tipo: "interes",
  }));
  const nuevas = await insertarNuevas<{ id: string }>(
    cfg,
    "operaciones",
    filas,
    "owner_id,origen,origen_ref",
  );
  return {
    ok: [`nexo: ${nuevas.length} intereses nuevos (${r.dias.join(", ") || "al día"})`],
    fallas: r.avisos,
  };
}
