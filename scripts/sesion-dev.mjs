// Link para entrar sin mail, solo para desarrollo y pruebas. Usa la clave secreta de `.dev.vars` (nunca está en
// el repo) para pedirle a Supabase un token de un solo uso del usuario, sin mandar mail ni gastar el tope por hora.
// Uso: node scripts/sesion-dev.mjs [base]   (base por defecto: http://localhost:5173)
import { readFileSync } from "node:fs";

const SUPABASE_URL = "https://omddarsajjgyhezclhvn.supabase.co";
const MAIL = "facundoscuderi00@gmail.com";
const base = (process.argv[2] || "http://localhost:5173").replace(/\/$/, "");

const vars = readFileSync(new URL("../.dev.vars", import.meta.url), "utf8");
const clave = /^SUPABASE_SECRET_KEY="?([^"\n]+)"?$/m.exec(vars)?.[1];
if (!clave) throw new Error("Falta SUPABASE_SECRET_KEY en .dev.vars");

const res = await fetch(`${SUPABASE_URL}/auth/v1/admin/generate_link`, {
  method: "POST",
  headers: { apikey: clave, "content-type": "application/json" },
  body: JSON.stringify({ type: "magiclink", email: MAIL }),
});
const data = await res.json();
if (!res.ok || !data.hashed_token)
  throw new Error(`Supabase: ${res.status} ${JSON.stringify(data)}`);
console.log(`${base}/login?token_hash=${data.hashed_token}&type=email`);
