import type { Resultado } from "./precios/tareas";
import { configSupabase, upsert } from "./supabase";

/**
 * Las tareas que dejan su última pasada en `procesos`. Binance no: ya la deja en `sincronizaciones`. Las notificaciones, con
 * `anotar_notificacion` (`worker/avisos/cola.ts`): no corren por hora sino cuando alguien carga algo.
 */
export type Proceso = "precios" | "cierre" | "nexo" | "mercado_pago";

/** Lo que se guarda de una pasada. Con fallas no se manda `ultima_ok_at`: en la base queda la de la última buena. */
export function filaDe(nombre: Proceso, r: Resultado, ahora: Date) {
  const hora = ahora.toISOString();
  return {
    nombre,
    ultima_at: hora,
    fallas: r.fallas,
    ...(r.fallas.length ? {} : { ultima_ok_at: hora }),
  };
}

/**
 * Corre una tarea y deja cómo salió, para el panel de administración. Una tarea que revienta también queda anotada
 * (antes solo iba a los logs), y no poder anotarla nunca la hace fallar.
 */
export async function conRegistro(
  nombre: Proceso,
  tarea: (env: Env) => Promise<Resultado>,
  env: Env,
  ahora = new Date(),
): Promise<Resultado> {
  const r = await tarea(env).catch(
    (e: unknown): Resultado => ({
      ok: [],
      fallas: [e instanceof Error ? e.message : String(e)],
    }),
  );
  const cfg = configSupabase(env);
  if (cfg)
    await upsert(cfg, "procesos", [filaDe(nombre, r, ahora)], "nombre").catch((e: unknown) =>
      console.warn("procesos", nombre, String(e)),
    );
  return r;
}
