/**
 * Los avisos push (docs/plan-avisos.md): la clave y el de prueba. Los del grupo, en `cola.ts`.
 *
 *   GET  /api/avisos/clave             sin sesión: la clave pública con que el navegador se suscribe
 *   POST /api/avisos/prueba   { id }   con sesión: manda uno de prueba a un dispositivo de quien llama
 *
 * Sin `VAPID_CLAVE` las dos contestan 503 y la app dice que no están disponibles: es la forma de apagarlos.
 */
import { PUBLISHABLE_KEY } from "../../src/data/proyecto";
import {
  actualizar,
  borrarFilas,
  type ConfigSupabase,
  configSupabase,
  seleccionar,
} from "../supabase";
import { leerVapid, type Vapid } from "./cifrado";
import { type Destino, mandar } from "./mandar";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/**
 * Google puede contestar 410 («no existe») a una dirección que dio hace segundos, y aceptarla un rato después (27/12/2026). Hasta acá
 * no se borra: se dice que todavía no, y quien manda reintenta.
 */
export const RECIEN = 10 * 60_000;

const json = (cuerpo: unknown, status = 200) =>
  Response.json(cuerpo, { status, headers: { "cache-control": "no-store" } });
const falla = (error: string, status: number) => json({ error }, status);

/**
 * Si ese dispositivo es de quien llama: lo contesta la base, con su propia sesión y sus permisos. Un token falso o vencido lo
 * rechaza ella, y el dispositivo de otra persona no aparece.
 */
async function esSuyo(request: Request, cfg: ConfigSupabase, id: string) {
  const authorization = request.headers.get("authorization") ?? "";
  if (!/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(authorization)) return "sin_sesion";
  const res = await fetch(`${cfg.url}/rest/v1/dispositivos?id=eq.${id}&select=id`, {
    headers: { apikey: PUBLISHABLE_KEY, authorization },
  });
  if (res.status === 401 || res.status === 403) return "sin_sesion";
  if (!res.ok) throw new Error(`Supabase dispositivos: HTTP ${res.status}`);
  return ((await res.json()) as unknown[]).length ? "si" : "no";
}

async function probar(request: Request, cfg: ConfigSupabase, vapid: Vapid) {
  const cuerpo = (await request.json().catch(() => null)) as { id?: unknown } | null;
  const id = cuerpo?.id;
  if (typeof id !== "string" || !UUID.test(id)) return falla("dispositivo", 400);
  const suyo = await esSuyo(request, cfg, id);
  if (suyo === "sin_sesion") return falla("sin_sesion", 401);
  const [destino] =
    suyo === "si"
      ? await seleccionar<Destino & { created_at: string }>(
          cfg,
          `dispositivos?id=eq.${id}&select=endpoint,p256dh,auth,created_at`,
        )
      : [];
  // lo mismo si no existe que si es de otra persona
  if (!destino) return falla("no_esta", 404);

  const resultado = await mandar(
    destino,
    {
      titulo: "Las notificaciones funcionan",
      texto: "Esta es de prueba. Así te van a llegar las de Financitapp",
      abre: `${new URL(request.url).origin}/configuracion#notificaciones`,
      tag: "prueba",
    },
    vapid,
  );
  if (resultado === "vencido") {
    if (Date.now() - Date.parse(destino.created_at) < RECIEN) return falla("todavia_no", 425);
    await borrarFilas(cfg, `dispositivos?id=eq.${id}`);
    return falla("vencido", 410);
  }
  if (resultado !== "salio") return falla("no_salio", 502);
  await actualizar(cfg, `dispositivos?id=eq.${id}`, { ultimo_at: new Date().toISOString() });
  return json({ ok: true });
}

/** Atiende `/api/avisos/…`. */
export async function avisos(request: Request, env: Env): Promise<Response> {
  const ruta = new URL(request.url).pathname.slice("/api/avisos/".length);
  const metodo = { clave: "GET", prueba: "POST" }[ruta];
  if (!metodo) return falla("not_found", 404);
  if (request.method !== metodo) return falla("method_not_allowed", 405);
  const cfg = configSupabase(env);
  if (!cfg || !env.VAPID_CLAVE) return falla("sin_configurar", 503);
  try {
    const vapid = await leerVapid(env.VAPID_CLAVE).catch(() => null);
    if (!vapid) {
      console.error("avisos: VAPID_CLAVE no se puede leer");
      return falla("sin_configurar", 503);
    }
    return ruta === "clave" ? json({ clave: vapid.publica }) : await probar(request, cfg, vapid);
  } catch (e) {
    console.error("avisos", (e as Error).message);
    return falla("no_se_pudo", 500);
  }
}
