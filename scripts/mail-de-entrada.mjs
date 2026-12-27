// El link para entrar, en español y a cualquier cuenta: lo manda el Worker (`worker/entrada.ts`) y no Supabase.
//
//   node scripts/mail-de-entrada.mjs            cómo está; no cambia nada
//   node scripts/mail-de-entrada.mjs activar    pone el secreto, comprueba el Worker y recién ahí cambia Supabase
//   node scripts/mail-de-entrada.mjs apagar     vuelve al mail de fábrica de Supabase, en el acto
//   node scripts/mail-de-entrada.mjs sumar      suma en Cloudflare las cuentas que falten: a cada una le llega un mail para confirmar
//
// Usa las claves de `.env.local`. El secreto se inventa acá, queda en el Worker y en Supabase, y no se muestra ni se guarda.
import { createHmac, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";

const RUTA = "https://financitapp.com/api/mail-de-entrada";
/** Links por hora entre todas las cuentas. De fábrica son 2, y con dos personas quedan cortos. */
const POR_HORA = 10;

const env = Object.fromEntries(
  readFileSync(new URL("../.env.local", import.meta.url), "utf8")
    .split(/\r?\n/)
    .flatMap((l) => {
      const m = /^([A-Z_]+)=["']?([^"']*)["']?$/.exec(l.trim());
      return m ? [[m[1], m[2]]] : [];
    }),
);
for (const k of ["SUPABASE_ACCESS_TOKEN", "CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID"])
  if (!env[k]) throw new Error(`Falta ${k} en .env.local`);

const pedir = (base, token) => async (metodo, ruta, cuerpo) => {
  const res = await fetch(base + ruta, {
    method: metodo,
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: cuerpo && JSON.stringify(cuerpo),
    signal: AbortSignal.timeout(20_000),
  });
  // el cuerpo de la respuesta puede traer claves: en el error va solo dónde y qué código
  if (!res.ok) throw new Error(`${metodo} ${ruta}: HTTP ${res.status}`);
  return res.json();
};
const supabase = pedir(
  "https://api.supabase.com/v1/projects/omddarsajjgyhezclhvn",
  env.SUPABASE_ACCESS_TOKEN,
);
const cloudflare = pedir(
  `https://api.cloudflare.com/client/v4/accounts/${env.CLOUDFLARE_ACCOUNT_ID}`,
  env.CLOUDFLARE_API_TOKEN,
);

const tapado = (mail) => mail.replace(/^(.).*@/, "$1…@");

/** Cada cuenta y si Cloudflare le puede mandar: en el plan gratis, solo a direcciones confirmadas. */
async function cuentas() {
  const [filas, { result }] = await Promise.all([
    supabase("POST", "/database/query", {
      query: "select email from auth.users where email is not null order by created_at",
    }),
    cloudflare("GET", "/email/routing/addresses?per_page=50"),
  ]);
  return filas.map(({ email }) => {
    const d = result.find((x) => x.email.toLowerCase() === email.toLowerCase());
    return { email, estado: d?.verified ? "confirmada" : d ? "sin confirmar" : "falta" };
  });
}

async function estado() {
  const c = await supabase("GET", "/config/auth");
  const lista = await cuentas();
  console.log(
    c.hook_send_email_enabled
      ? `Lo manda: ${c.hook_send_email_uri === RUTA ? "Financitapp" : c.hook_send_email_uri}`
      : "Lo manda: Supabase, con su mail de fábrica",
  );
  console.log(`Links por hora: ${c.rate_limit_email_sent}`);
  for (const x of lista) console.log(`${tapado(x.email)}: ${x.estado} en Cloudflare`);
  return { activo: c.hook_send_email_enabled, lista };
}

/** Un pedido bien firmado de un tipo que no existe: si el secreto coincide, el Worker contesta que no lo manda. */
async function responde(secreto) {
  const cuerpo = JSON.stringify({ email_data: { email_action_type: "prueba" } });
  const id = `prueba_${randomBytes(8).toString("hex")}`;
  const cuando = String(Math.floor(Date.now() / 1000));
  const firma = createHmac("sha256", Buffer.from(secreto.replace("v1,whsec_", ""), "base64"))
    .update(`${id}.${cuando}.${cuerpo}`)
    .digest("base64");
  const res = await fetch(RUTA, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "webhook-id": id,
      "webhook-timestamp": cuando,
      "webhook-signature": `v1,${firma}`,
    },
    body: cuerpo,
    signal: AbortSignal.timeout(10_000),
  });
  const { error } = await res.json().catch(() => ({}));
  return res.status === 400 && error?.message === "no_se_manda";
}

async function apagar() {
  await supabase("PATCH", "/config/auth", { hook_send_email_enabled: false });
  const c = await supabase("GET", "/config/auth");
  if (c.hook_send_email_enabled) throw new Error("Supabase no lo apagó");
}

async function activar() {
  const { activo, lista } = await estado();
  if (activo) throw new Error("Ya está activo. Para cambiar el secreto, apagalo antes");
  if (lista[0]?.estado !== "confirmada")
    throw new Error("La primera cuenta no está confirmada en Cloudflare: se quedaría sin link");

  const secreto = `v1,whsec_${randomBytes(32).toString("base64")}`;
  await cloudflare("PUT", "/workers/scripts/financitapp/secrets", {
    name: "MAIL_HOOK_SECRET",
    text: secreto,
    type: "secret_text",
  });
  let listo = false;
  for (let i = 0; i < 15 && !listo; i++) {
    listo = await responde(secreto).catch(() => false);
    if (!listo) await new Promise((r) => setTimeout(r, 3000));
  }
  if (!listo) throw new Error("El Worker no reconoce el secreto. Supabase quedó como estaba");

  try {
    await supabase("PATCH", "/config/auth", {
      hook_send_email_enabled: true,
      hook_send_email_uri: RUTA,
      hook_send_email_secrets: secreto,
      rate_limit_email_sent: POR_HORA,
    });
    const c = await supabase("GET", "/config/auth");
    if (!c.hook_send_email_enabled || c.hook_send_email_uri !== RUTA)
      throw new Error("Supabase no guardó el cambio");
  } catch (e) {
    await apagar();
    throw new Error(`${e.message}. Quedó apagado, como estaba`);
  }
}

async function sumar() {
  for (const x of (await cuentas()).filter((c) => c.estado === "falta"))
    await cloudflare("POST", "/email/routing/addresses", { email: x.email });
}

const orden = process.argv[2];
const ORDENES = { activar, apagar, sumar };
if (orden && !Object.hasOwn(ORDENES, orden)) throw new Error("Va: activar, apagar o sumar");
if (orden) {
  await ORDENES[orden]();
  console.log("Listo. Ahora:");
}
await estado();
