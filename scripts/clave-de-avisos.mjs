// La clave con que Financitapp firma los avisos push (VAPID, docs/plan-avisos.md). Si se pierde o cambia, cada dispositivo tiene
// que activar los avisos de nuevo: por eso queda una copia afuera de Cloudflare, que de ahí no se puede volver a leer.
//
//   node scripts/clave-de-avisos.mjs          si hay copia y si el Worker la tiene; no cambia nada
//   node scripts/clave-de-avisos.mjs crear    la inventa y guarda la copia, solo si no hay una
//   node scripts/clave-de-avisos.mjs subir    pone la de la copia en el Worker, como `VAPID_CLAVE`
//
// La copia queda en `datos/claves/vapid.json` del checkout principal, que git ignora. La clave no se muestra nunca. `subir` usa
// Cloudflare con lo de `.env.local`. En local, `VAPID_CLAVE=<lo mismo>` va en `.dev.vars`.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const aca = dirname(fileURLToPath(import.meta.url));
const git = execFileSync("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], {
  cwd: aca,
  encoding: "utf8",
}).trim();
const COPIA = join(dirname(git), "datos", "claves", "vapid.json");

/** La copia, si está entera: un JWK de P-256 con su parte privada. */
function leer() {
  if (!existsSync(COPIA)) return null;
  const { kty, crv, x, y, d } = JSON.parse(readFileSync(COPIA, "utf8"));
  if (kty !== "EC" || crv !== "P-256" || !x || !y || !d)
    throw new Error(`La copia de ${COPIA} no es una clave de avisos`);
  return JSON.stringify({ kty, crv, x, y, d });
}

function cloudflare(metodo, ruta, cuerpo) {
  const env = Object.fromEntries(
    readFileSync(join(aca, "..", ".env.local"), "utf8")
      .split(/\r?\n/)
      .flatMap((l) => {
        const m = /^([A-Z_]+)=["']?([^"']*)["']?$/.exec(l.trim());
        return m ? [[m[1], m[2]]] : [];
      }),
  );
  for (const k of ["CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID"])
    if (!env[k]) throw new Error(`Falta ${k} en .env.local`);
  return fetch(
    `https://api.cloudflare.com/client/v4/accounts/${env.CLOUDFLARE_ACCOUNT_ID}/workers/scripts/financitapp${ruta}`,
    {
      method: metodo,
      headers: {
        authorization: `Bearer ${env.CLOUDFLARE_API_TOKEN}`,
        "content-type": "application/json",
      },
      body: cuerpo && JSON.stringify(cuerpo),
      signal: AbortSignal.timeout(20_000),
    },
  ).then(async (res) => {
    // la respuesta puede traer lo que se mandó: en el error va solo dónde y qué código
    if (!res.ok) throw new Error(`${metodo} ${ruta}: HTTP ${res.status}`);
    return (await res.json()).result;
  });
}

const que = process.argv[2] ?? "estado";
if (que === "crear") {
  if (leer()) throw new Error(`Ya hay una en ${COPIA}: no se pisa`);
  const { privateKey } = await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign", "verify"],
  );
  const { kty, crv, x, y, d } = await crypto.subtle.exportKey("jwk", privateKey);
  mkdirSync(dirname(COPIA), { recursive: true });
  // wx: si otra corrida la creó recién, falla en vez de pisarla
  writeFileSync(COPIA, JSON.stringify({ kty, crv, x, y, d }), { flag: "wx", mode: 0o600 });
  console.log(`Lista, con su copia en ${COPIA}`);
} else if (que === "subir") {
  const text = leer();
  if (!text) throw new Error("No hay ninguna: primero, crear");
  await cloudflare("PUT", "/secrets", { name: "VAPID_CLAVE", text, type: "secret_text" });
  console.log("El Worker ya la tiene");
} else if (que === "estado") {
  const enElWorker = (await cloudflare("GET", "/secrets")).some((s) => s.name === "VAPID_CLAVE");
  console.log(leer() ? `Copia: ${COPIA}` : "Copia: no hay");
  console.log(`En el Worker: ${enElWorker ? "sí" : "no"}`);
} else throw new Error("Se usa solo, con «crear» o con «subir»");
