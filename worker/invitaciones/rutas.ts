/**
 * Invitaciones para crear una cuenta (docs/plan-multiusuario.md, etapa 4). El registro está cerrado: solo invita quien administra.
 *
 *   POST   /api/invitaciones            { persona_id, mail }   con sesión: crea o reemplaza la de esa persona y manda el mail
 *   DELETE /api/invitaciones?persona=…                         con sesión: la cancela, y el link deja de servir
 *   GET    /api/invitaciones/<token>                           sin sesión: quién invita, y el nombre y el mail de la cuenta
 *   POST   /api/invitaciones/<token>    { nombre }             sin sesión: crea la cuenta y devuelve con qué entrar
 *
 * El mail de la cuenta es siempre el de la invitación, nunca uno que mande el navegador. El link sirve una sola vez: se aparta antes
 * de crear nada, así dos pedidos a la vez no pueden usarlo los dos.
 */
import { PUBLISHABLE_KEY } from "../../src/data/proyecto";
import {
  actualizar,
  borrarFilas,
  type ConfigSupabase,
  configSupabase,
  headers,
  seleccionar,
} from "../supabase";
import { mailDeInvitacion } from "./mail";

const DIAS = 7;
const DE = { email: "hola@financitapp.com", name: "Financitapp" };
const MAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const TOKEN = /^[0-9a-f]{48}$/;

/** Nada de esto se guarda en ningún lado: ni en el navegador ni en Cloudflare. */
const json = (cuerpo: unknown, status = 200) =>
  Response.json(cuerpo, { status, headers: { "cache-control": "no-store" } });
const falla = (error: string, status: number) => json({ error }, status);

interface Invitacion {
  id: string;
  owner_id: string;
  persona_id: string;
  mail: string;
  usuario_id: string | null;
}

/**
 * Quién llama, si administra; si no, null. Le pregunta a la base con su propia sesión: si el token es falso o venció, la base
 * lo rechaza, y recién con su sí se lee de quién es.
 */
async function administrador(request: Request, cfg: ConfigSupabase): Promise<string | null> {
  const autorizacion = request.headers.get("authorization") ?? "";
  const token = /^Bearer ([\w-]+\.[\w-]+\.[\w-]+)$/.exec(autorizacion)?.[1];
  if (!token) return null;
  const res = await fetch(`${cfg.url}/rest/v1/rpc/soy_admin`, {
    method: "POST",
    headers: {
      apikey: PUBLISHABLE_KEY,
      authorization: autorizacion,
      "content-type": "application/json",
    },
    body: "{}",
  });
  if (!res.ok || (await res.json()) !== true) return null;
  const datos = (token.split(".")[1] ?? "").replace(/-/g, "+").replace(/_/g, "/");
  const { sub } = JSON.parse(atob(datos)) as { sub?: string };
  return sub && UUID.test(sub) ? sub : null;
}

async function leerCuerpo(request: Request): Promise<Record<string, unknown>> {
  const v: unknown = await request.json().catch(() => null);
  return v && typeof v === "object" ? (v as Record<string, unknown>) : {};
}

const nombreDe = async (cfg: ConfigSupabase, usuario: string) =>
  (await seleccionar<{ nombre: string | null }>(cfg, `perfiles?id=eq.${usuario}&select=nombre`))[0]
    ?.nombre ?? null;

const personaDe = async (cfg: ConfigSupabase, dueno: string, persona: string) =>
  (
    await seleccionar<{ nombre: string }>(
      cfg,
      `personas?id=eq.${persona}&owner_id=eq.${dueno}&borrada_at=is.null&select=nombre`,
    )
  )[0];

const tokenNuevo = () =>
  [...crypto.getRandomValues(new Uint8Array(24))]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

async function invitar(request: Request, env: Env, cfg: ConfigSupabase, yo: string) {
  const { persona_id, mail: escrito } = await leerCuerpo(request);
  const mail = typeof escrito === "string" ? escrito.trim().toLowerCase() : "";
  if (typeof persona_id !== "string" || !UUID.test(persona_id)) return falla("persona", 400);
  if (!MAIL.test(mail) || mail.length > 254) return falla("mail", 400);
  if (!(await personaDe(cfg, yo, persona_id))) return falla("persona", 404);

  const deEsta = `invitaciones?owner_id=eq.${yo}&persona_id=eq.${persona_id}`;
  const [previa] = await seleccionar<Invitacion>(cfg, `${deEsta}&select=usuario_id`);
  if (previa?.usuario_id) return falla("ya_tiene_cuenta", 409);

  const token = tokenNuevo();
  const vence = new Date(Date.now() + DIAS * 86_400_000);
  const res = await fetch(`${cfg.url}/rest/v1/invitaciones?on_conflict=owner_id,persona_id`, {
    method: "POST",
    headers: { ...headers(cfg), prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({
      owner_id: yo,
      persona_id,
      mail,
      token,
      vence_at: vence.toISOString(),
      enviada_at: null,
      usada_at: null,
      created_at: new Date().toISOString(),
    }),
  });
  if (!res.ok) throw new Error(`Supabase invitaciones: HTTP ${res.status}`);

  // si el mail no sale, la invitación vale igual: el link se copia y se manda por otro lado
  const url = `${new URL(request.url).origin}/invitacion/${token}`;
  const enviada = await mandar(env, mail, { de: await nombreDe(cfg, yo), url, vence });
  if (enviada) await actualizar(cfg, deEsta, { enviada_at: new Date().toISOString() });
  return json({ enviada });
}

async function mandar(
  env: Env,
  para: string,
  datos: Parameters<typeof mailDeInvitacion>[0],
): Promise<boolean> {
  if (!env.MAILS) return false;
  const m = mailDeInvitacion(datos);
  try {
    await env.MAILS.send({ from: DE, to: para, subject: m.asunto, html: m.html, text: m.texto });
    return true;
  } catch (e) {
    // solo el código: el mensaje puede traer la dirección
    console.warn("la invitación no salió por mail", (e as { code?: string }).code ?? "sin código");
    return false;
  }
}

const vigente = (token: string) =>
  `invitaciones?token=eq.${token}&usada_at=is.null&vence_at=gte.${new Date().toISOString()}`;

async function ver(cfg: ConfigSupabase, token: string) {
  const [i] = await seleccionar<Invitacion>(
    cfg,
    `${vigente(token)}&select=owner_id,persona_id,mail`,
  );
  const persona = i && (await personaDe(cfg, i.owner_id, i.persona_id));
  if (!persona) return falla("no_sirve", 404);
  return json({ de: await nombreDe(cfg, i.owner_id), nombre: persona.nombre, mail: i.mail });
}

/** Un pedido a la API de usuarios de Supabase Auth. */
async function auth(cfg: ConfigSupabase, metodo: string, ruta: string, cuerpo?: object) {
  const res = await fetch(`${cfg.url}/auth/v1/admin/${ruta}`, {
    method: metodo,
    headers: headers(cfg),
    body: cuerpo && JSON.stringify(cuerpo),
  });
  const datos = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { ok: res.ok, status: res.status, datos };
}

async function crearCuenta(request: Request, cfg: ConfigSupabase, token: string) {
  const { nombre: escrito } = await leerCuerpo(request);
  const nombre = typeof escrito === "string" ? escrito.replace(/\s+/g, " ").trim() : "";
  if (!nombre || nombre.length > 60) return falla("nombre", 400);

  const [i] = await actualizar<Invitacion>(cfg, vigente(token), {
    usada_at: new Date().toISOString(),
  });
  if (!i) return falla("no_sirve", 404);
  const soltar = () =>
    actualizar(cfg, `invitaciones?id=eq.${i.id}&usuario_id=is.null`, { usada_at: null });

  try {
    if (!(await personaDe(cfg, i.owner_id, i.persona_id))) {
      await soltar();
      return falla("no_sirve", 404);
    }
    // La cuenta lleva el id de la invitación: si algo se corta a mitad de camino, el próximo intento la reconoce y sigue.
    // `invito` viaja en su sesión: hasta que haya un grupo, es lo único que dice quién invitó (`quienTeInvito`).
    const invito = await nombreDe(cfg, i.owner_id);
    const alta = await auth(cfg, "POST", "users", {
      id: i.id,
      email: i.mail,
      email_confirm: true,
      ...(invito && { app_metadata: { invito } }),
    });
    if (!alta.ok) {
      const propia = await auth(cfg, "GET", `users/${i.id}`);
      if (!propia.ok || propia.datos.email !== i.mail) {
        await soltar();
        if (alta.datos.error_code === "email_exists") return falla("ya_tiene_cuenta", 409);
        throw new Error(`Auth no creó la cuenta: HTTP ${alta.status}`);
      }
    }
    await actualizar(cfg, `perfiles?id=eq.${i.id}`, { nombre });
    const link = await auth(cfg, "POST", "generate_link", { type: "magiclink", email: i.mail });
    const entrada = link.datos.hashed_token;
    if (!link.ok || typeof entrada !== "string")
      throw new Error(`Auth no dio con qué entrar: HTTP ${link.status}`);
    // recién acá se gasta: la ficha queda ligada a la cuenta y el link no abre nada más
    await actualizar(cfg, `invitaciones?id=eq.${i.id}`, { usuario_id: i.id, token: null });
    return json({ token_hash: entrada });
  } catch (e) {
    await soltar().catch(() => undefined);
    throw e;
  }
}

const noVa = () => falla("method_not_allowed", 405);

/** Atiende `/api/invitaciones` y `/api/invitaciones/<token>`. */
export async function invitaciones(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const cfg = configSupabase(env);
  if (!cfg) return falla("sin_configurar", 503);
  try {
    const token = url.pathname.slice("/api/invitaciones".length).replace(/^\//, "");
    if (token) {
      if (!TOKEN.test(token)) return falla("no_sirve", 404);
      if (request.method === "GET") return await ver(cfg, token);
      if (request.method === "POST") return await crearCuenta(request, cfg, token);
      return noVa();
    }
    if (request.method !== "POST" && request.method !== "DELETE") return noVa();
    const yo = await administrador(request, cfg);
    // lo mismo que contesta una dirección que no existe
    if (!yo) return falla("not_found", 404);
    if (request.method === "POST") return await invitar(request, env, cfg, yo);
    const persona = url.searchParams.get("persona") ?? "";
    if (!UUID.test(persona)) return falla("persona", 400);
    // la de alguien que ya tiene cuenta no se cancela: es lo que liga su ficha con ella
    await borrarFilas(
      cfg,
      `invitaciones?owner_id=eq.${yo}&persona_id=eq.${persona}&usuario_id=is.null`,
    );
    return json({ ok: true });
  } catch (e) {
    console.error("invitaciones", (e as Error).message);
    return falla("no_se_pudo", 500);
  }
}
