// La firma con que la base le dice al Worker que hay algo que avisar del grupo (docs/plan-avisos.md, etapa 2). Es también la perilla
// de los avisos del grupo: sin ella en la base no sale ninguno, y los gastos se guardan igual.
//
//   node scripts/firma-de-avisos.mjs            cómo está; no cambia nada
//   node scripts/firma-de-avisos.mjs activar    la pone en el Worker, comprueba que la reconozca y recién ahí la guarda en la base
//   node scripts/firma-de-avisos.mjs apagar     la saca de la base: deja de avisar en el acto
//
// Usa las claves de `.env.local`. El secreto se inventa acá, queda en el Worker (`AVISOS_SECRET`) y en Vault (`avisos_firma`), y no se
// muestra ni se guarda en otro lado: para cambiarlo, apagar y activar.
import { createHmac, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";

const RUTA = "https://financitapp.com/api/avisos";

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
  // la respuesta puede traer lo que se mandó: en el error va solo dónde y qué código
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
const sql = (query) => supabase("POST", "/database/query", { query });

async function estado() {
  const [[base], { result }] = await Promise.all([
    sql(`select exists (select 1 from vault.secrets where name = 'avisos_firma') as firma,
                exists (select 1 from pg_trigger where tgname = 'actividad_de_grupo_avisar') as trigger`),
    cloudflare("GET", "/workers/scripts/financitapp/secrets"),
  ]);
  const worker = result.some((s) => s.name === "AVISOS_SECRET");
  console.log(`La base avisa: ${base.trigger ? "sí" : "no, falta la migración"}`);
  console.log(`Firma en la base: ${base.firma ? "sí" : "no"}`);
  console.log(`Firma en el Worker: ${worker ? "sí" : "no"}`);
  console.log(base.trigger && base.firma && worker ? "Encendidos" : "Apagados");
  return base;
}

/** Un pedido bien firmado y sin actividad: si el secreto coincide, el Worker contesta que falta. No manda nada. */
async function responde(secreto) {
  const cuerpo = "{}";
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
  return res.status === 400;
}

async function activar() {
  const base = await estado();
  if (!base.trigger) throw new Error("Primero va la migración");
  if (base.firma) throw new Error("Ya están encendidos. Para cambiar la firma, apagalos antes");
  const secreto = `v1,whsec_${randomBytes(32).toString("base64")}`;
  await cloudflare("PUT", "/workers/scripts/financitapp/secrets", {
    name: "AVISOS_SECRET",
    text: secreto,
    type: "secret_text",
  });
  // tiene que contestar bien varias veces seguidas: el secreto tarda en llegar a todos lados
  let seguidas = 0;
  for (let i = 0; i < 40 && seguidas < 3; i++) {
    seguidas = (await responde(secreto).catch(() => false)) ? seguidas + 1 : 0;
    if (seguidas < 3) await new Promise((r) => setTimeout(r, 3000));
  }
  if (seguidas < 3) throw new Error("El Worker no reconoce la firma. En la base no se guardó nada");
  await sql(`select vault.create_secret('${secreto}', 'avisos_firma') is not null as listo`);
}

const apagar = () => sql("delete from vault.secrets where name = 'avisos_firma'");

const orden = process.argv[2];
const ORDENES = { activar, apagar };
if (orden && !Object.hasOwn(ORDENES, orden)) throw new Error("Va: activar o apagar");
if (orden) {
  await ORDENES[orden]();
  console.log("Listo. Ahora:");
}
await estado();
