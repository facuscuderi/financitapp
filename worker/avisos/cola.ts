/**
 * Los avisos del grupo (docs/plan-avisos.md, etapa 2). La base avisa que alguien hizo algo; acá se espera un minuto, se junta lo que
 * haya y sale un mensaje por dispositivo: cada uno cifra y firma, y el plan gratis da 10 ms de CPU por vez.
 *
 *   POST /api/avisos   { id }   lo llama solo la base (`avisar_lo_del_grupo`), firmado; contesta 202 y encola
 *
 * Sin `AVISOS_SECRET`, sin la cola o sin `VAPID_CLAVE` contesta 503. Lo que no se pudo tomar sale con el próximo aviso, hasta un día
 * después. A los logs van códigos: nunca un nombre, un monto ni una dirección.
 */
import { firmado } from "../entrada";
import {
  actualizar,
  borrarFilas,
  type ConfigSupabase,
  configSupabase,
  llamar,
  seleccionar,
} from "../supabase";
import { leerVapid } from "./cifrado";
import { type Aviso, type Destino, mandar } from "./mandar";
import { RECIEN } from "./rutas";
import { avisoPara, type Tomado } from "./textos";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** Lo que se espera por si la misma persona corrige o carga otro. */
export const ESPERA = 60;

export type Mensaje =
  | { que: "juntar"; actividad: string; origen: string }
  | { que: "mandar"; dispositivo: string; aviso: Aviso };

const responder = (cuerpo: unknown, status: number) =>
  Response.json(cuerpo, { status, headers: { "cache-control": "no-store" } });
const falla = (error: string, status: number) => responder({ error }, status);

export async function avisoDeLaBase(request: Request, env: Env): Promise<Response> {
  if (request.method !== "POST") return falla("method_not_allowed", 405);
  if (!env.AVISOS_SECRET || !env.AVISOS || !env.VAPID_CLAVE) return falla("sin_configurar", 503);
  const cuerpo = await request.text();
  if (!(await firmado(request.headers, cuerpo, env.AVISOS_SECRET))) return falla("firma", 401);
  let id: unknown;
  try {
    id = (JSON.parse(cuerpo) as { id?: unknown } | null)?.id;
  } catch {
    // no es JSON: cae abajo
  }
  if (typeof id !== "string" || !UUID.test(id)) return falla("actividad", 400);
  const { origin } = new URL(request.url);
  await env.AVISOS.send({ que: "juntar", actividad: id, origen: origin }, { delaySeconds: ESPERA });
  return responder({ ok: true }, 202);
}

/** Los reintentos de `wrangler.jsonc` (`max_retries`) más la primera vez: después de este, el mensaje se pierde. */
export const INTENTOS = 6;

/** Qué falló, para el panel de administración: nunca de quién, qué decía ni a dónde iba. */
export const FALLAS = {
  juntar: "Un grupo de cambios no se pudo preparar",
  mandar: "Una no salió después de seis intentos",
  no: "El servicio del teléfono o el navegador rechazó una",
} as const;

/** Deja cómo salió, para el panel de administración. No poder anotarlo nunca hace mandar algo de nuevo. */
async function anotar(cfg: ConfigSupabase, p_falla: string | null) {
  await llamar(cfg, "anotar_notificacion", { p_falla }).catch(() =>
    console.warn("aviso: no se pudo anotar la pasada"),
  );
}

/** Toma lo pendiente y encola un mensaje por dispositivo. Si la cola no los recibe, lo suelta: lo toma el reintento. */
async function juntar(
  m: Extract<Mensaje, { que: "juntar" }>,
  cfg: ConfigSupabase,
  cola: Queue<Mensaje>,
): Promise<"listo" | "encolado"> {
  const t = await llamar<Tomado>(cfg, "tomar_avisos", { p_actividad: m.actividad });
  try {
    const mensajes = t.para.flatMap((d) => {
      const aviso = avisoPara(t, d, m.origen);
      return aviso
        ? d.dispositivos.map((dispositivo) => ({
            body: { que: "mandar" as const, dispositivo, aviso },
          }))
        : [];
    });
    if (mensajes.length) {
      await cola.sendBatch(mensajes);
      return "encolado";
    }
  } catch (e) {
    await actualizar(cfg, `avisos_pendientes?tomado_por=eq.${m.actividad}`, {
      tomado_at: null,
      tomado_por: null,
    });
    throw e;
  }
  return "listo";
}

/** Se lo manda a un dispositivo. La dirección se lee recién acá: si en el medio lo apagó o entró otra cuenta, ese id ya no está. */
async function entregar(
  m: Extract<Mensaje, { que: "mandar" }>,
  cfg: ConfigSupabase,
  clave: string,
): Promise<"listo" | "despues" | "no"> {
  const fila = `dispositivos?id=eq.${m.dispositivo}`;
  const [destino] = await seleccionar<Destino & { created_at: string }>(
    cfg,
    `${fila}&select=endpoint,p256dh,auth,created_at`,
  );
  if (!destino) return "listo";
  const r = await mandar(destino, m.aviso, await leerVapid(clave));
  if (r === "vencido") {
    // recién dado de alta, Google puede contestar que no existe y aceptarlo un rato después
    if (Date.now() - Date.parse(destino.created_at) < RECIEN) return "despues";
    await borrarFilas(cfg, fila);
  } else if (r === "salio") {
    // ya salió: si no se pudo anotar, reintentar lo mandaría de nuevo
    await actualizar(cfg, fila, { ultimo_at: new Date().toISOString() }).catch(() =>
      console.warn("aviso: salió y no se pudo anotar"),
    );
  }
  // un dispositivo que ya no está se borra y listo: no es una falla
  return r === "despues" || r === "no" ? r : "listo";
}

/** Lo que atiende la cola: de a un mensaje. Lo que falla vuelve a los 30 segundos, al minuto, a los 2, a los 4 y a los 8. */
export async function atenderCola(batch: MessageBatch<Mensaje>, env: Env): Promise<void> {
  const cfg = configSupabase(env);
  for (const m of batch.messages) {
    // apagados: lo encolado no sale
    if (!cfg || !env.VAPID_CLAVE) {
      m.ack();
      continue;
    }
    let r: "listo" | "encolado" | "despues" | "no";
    try {
      r =
        m.body.que === "juntar"
          ? await juntar(m.body, cfg, env.AVISOS as Queue<Mensaje>)
          : await entregar(m.body, cfg, env.VAPID_CLAVE);
    } catch (e) {
      console.error("aviso", m.body.que, (e as Error).message);
      r = "despues";
    }
    if (r === "despues") m.retry({ delaySeconds: 30 * 2 ** (Math.max(m.attempts, 1) - 1) });
    else m.ack();
    // lo encolado lo anota cada entrega, y lo que vuelve todavía puede salir
    if (r === "listo") await anotar(cfg, null);
    else if (r === "no") await anotar(cfg, FALLAS.no);
    else if (r === "despues" && m.attempts >= INTENTOS) await anotar(cfg, FALLAS[m.body.que]);
  }
}
