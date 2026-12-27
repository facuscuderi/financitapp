/**
 * El mail con el link para entrar (docs/plan-multiusuario.md, etapa 4). Cuando alguien pide su link, Supabase Auth no manda el mail:
 * le pide al Worker que lo mande (Send Email Hook) y sale en español por el mismo camino que las invitaciones, el binding `MAILS`.
 *
 *   POST /api/mail-de-entrada    lo llama solo Supabase, con el pedido firmado (Standard Webhooks)
 *
 * Se activa y se apaga con `scripts/mail-de-entrada.mjs`. Apagado, Supabase vuelve a mandar su mail de fábrica. Si acá algo falla,
 * responde un error y la pantalla de entrada dice que el link no salió: nunca un 200 sin mail.
 */
import { mailDeLink } from "./invitaciones/mail";

const DE = { email: "hola@financitapp.com", name: "Financitapp" };
/** Lo que puede diferir la hora del pedido: un pedido viejo que alguien copió no sirve. */
const TOLERANCIA = 5 * 60;
/** Los dos avisos con un link para entrar. La app no usa los demás (cambio de mail, contraseñas): si llega uno, que se note. */
const DE_ENTRADA = new Set(["magiclink", "signup"]);

const json = (cuerpo: unknown, status = 200) =>
  Response.json(cuerpo, { status, headers: { "cache-control": "no-store" } });
const falla = (message: string, status: number) =>
  json({ error: { http_code: status, message } }, status);

const bytes = (base64: string) => Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));

/** Si el pedido lo firmó quien tiene el secreto (`v1,whsec_<base64>`), hace menos de cinco minutos. */
export async function firmado(
  h: Headers,
  cuerpo: string,
  secreto: string,
  ahora = Date.now(),
): Promise<boolean> {
  const id = h.get("webhook-id");
  const cuando = h.get("webhook-timestamp");
  if (!id || !cuando || !/^\d{1,12}$/.test(cuando)) return false;
  if (Math.abs(ahora / 1000 - Number(cuando)) > TOLERANCIA) return false;
  const clave = await crypto.subtle.importKey(
    "raw",
    bytes(secreto.replace(/^v1,whsec_/, "")),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const texto = new TextEncoder().encode(`${id}.${cuando}.${cuerpo}`);
  // puede traer varias firmas, separadas por un espacio, mientras se cambia el secreto
  for (const firma of (h.get("webhook-signature") ?? "").split(" ")) {
    const valor = /^v1,([A-Za-z0-9+/]+=*)$/.exec(firma)?.[1];
    if (!valor || valor.length % 4) continue;
    if (await crypto.subtle.verify("HMAC", clave, bytes(valor), texto)) return true;
  }
  return false;
}

interface Pedido {
  user?: { email?: string };
  email_data?: { token_hash?: string; redirect_to?: string; email_action_type?: string };
}

/** El mismo link que arma Supabase en su mail: lo verifica él y vuelve a la app. */
export function linkDeEntrada(supabase: string, d: NonNullable<Pedido["email_data"]>): string {
  const url = new URL("/auth/v1/verify", supabase);
  url.searchParams.set("token", d.token_hash ?? "");
  url.searchParams.set("type", d.email_action_type ?? "");
  if (d.redirect_to) url.searchParams.set("redirect_to", d.redirect_to);
  return url.href;
}

export async function mailDeEntrada(request: Request, env: Env): Promise<Response> {
  if (request.method !== "POST") return falla("method_not_allowed", 405);
  if (!env.MAIL_HOOK_SECRET || !env.MAILS || !env.SUPABASE_URL) return falla("sin_configurar", 500);
  const cuerpo = await request.text();
  if (!(await firmado(request.headers, cuerpo, env.MAIL_HOOK_SECRET))) return falla("firma", 401);

  let pedido: Pedido;
  try {
    pedido = JSON.parse(cuerpo) as Pedido;
  } catch {
    return falla("cuerpo", 400);
  }
  const para = pedido?.user?.email;
  const datos = pedido?.email_data;
  if (!para || !datos?.token_hash || !DE_ENTRADA.has(datos.email_action_type ?? "")) {
    // solo el tipo: el resto del pedido lleva el mail y el link
    console.error("mail de entrada: no se manda", datos?.email_action_type ?? "sin tipo");
    return falla("no_se_manda", 400);
  }
  const m = mailDeLink({ mail: para, url: linkDeEntrada(env.SUPABASE_URL, datos) });
  try {
    await env.MAILS.send({ from: DE, to: para, subject: m.asunto, html: m.html, text: m.texto });
    return json({});
  } catch (e) {
    // solo el código: el mensaje puede traer la dirección
    console.error("el link para entrar no salió", (e as { code?: string }).code ?? "sin código");
    return falla("no_salio", 500);
  }
}
