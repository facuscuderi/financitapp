/**
 * Respaldo de la base (el plan gratis de Supabase no hace copias) y prueba de que sirve: baja todo, lo restaura en
 * una base local armada con las migraciones y compara. Solo lee producción.
 * Uso: npm run respaldo. Queda en `datos/respaldos/` del checkout principal, fuera de git: son los datos reales.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import { baseLocal, migraciones } from "./local";
import { restaurar } from "./restaurar";
import { ESTRUCTURA, TABLAS, type Volcado, volcar } from "./tablas";

const API = "https://api.supabase.com/v1/projects/omddarsajjgyhezclhvn/database";
const RAIZ = join(import.meta.dirname, "../..");

interface Respaldo {
  creado: string;
  migraciones: string[];
  volcado: Volcado[];
}

/** El checkout principal: un worktree se borra al terminar y se llevaría los respaldos. */
const principal = () =>
  dirname(
    resolve(
      RAIZ,
      execFileSync("git", ["rev-parse", "--git-common-dir"], {
        cwd: RAIZ,
        encoding: "utf8",
      }).trim(),
    ),
  );

async function pedir<T>(ruta: string, query?: string): Promise<T> {
  const env = readFileSync(join(RAIZ, ".env.local"), "utf8");
  const token = /^SUPABASE_ACCESS_TOKEN="?([^"\r\n]+)/m.exec(env)?.[1];
  if (!token) throw new Error("Falta SUPABASE_ACCESS_TOKEN en .env.local");
  const res = await fetch(`${API}/${ruta}`, {
    method: query ? "POST" : "GET",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: query && JSON.stringify({ query }),
  });
  if (!res.ok) throw new Error(`Supabase ${ruta}: ${res.status} ${await res.text()}`);
  return (await res.json()) as T;
}
/** Con el usuario de solo lectura de Supabase: no puede escribir aunque la consulta lo pida. */
const leer = <T>(query: string) => pedir<T[]>("query/read-only", query);

const lineas = (filas: { linea: string }[]) => new Set(filas.map((f) => f.linea));
const mb = (n: number) =>
  `${(n / 1024 / 1024).toLocaleString("es-AR", { maximumFractionDigits: 1 })} MB`;

const aplicadas = (await pedir<{ version: string; name: string }[]>("migrations")).map(
  (m) => `${m.version}_${m.name}`,
);
const tablas = (await leer<{ tabla: string }>(TABLAS)).map((t) => t.tabla);
const respaldo: Respaldo = {
  creado: new Date().toISOString(),
  migraciones: aplicadas,
  volcado: await leer<Volcado>(volcar(tablas)),
};

const carpeta = join(principal(), "datos/respaldos");
mkdirSync(carpeta, { recursive: true });
const archivo = join(carpeta, `${respaldo.creado.slice(0, 19).replaceAll(":", "-")}.json.gz`);
const contenido = gzipSync(JSON.stringify(respaldo));
writeFileSync(archivo, contenido, { flag: "wx" });
const filas = respaldo.volcado.reduce((s, v) => s + v.n, 0);
console.log(
  `Respaldo: ${tablas.length} tablas, ${filas} filas, ${mb(contenido.length)}\n${archivo}`,
);

// Desde acá, solo con lo que quedó en el archivo
const guardado = JSON.parse(gunzipSync(readFileSync(archivo)).toString("utf8")) as Respaldo;
const problemas: string[] = [];
const enRepo = migraciones();
for (const m of enRepo) if (!aplicadas.includes(m)) problemas.push(`Sin aplicar: ${m}`);
for (const m of aplicadas) if (!enRepo.includes(m)) problemas.push(`No está en el repo: ${m}`);

const db = await baseLocal();
const real = lineas(await leer<{ linea: string }>(ESTRUCTURA));
const local = lineas((await db.query<{ linea: string }>(ESTRUCTURA)).rows);
for (const l of real) if (!local.has(l)) problemas.push(`Solo en producción: ${l}`);
for (const l of local) if (!real.has(l)) problemas.push(`Solo en las migraciones: ${l}`);

await restaurar(db, guardado.volcado);
for (const v of (await db.query<Volcado>(volcar(tablas))).rows) {
  const antes = guardado.volcado.find((x) => x.tabla === v.tabla);
  if (antes?.n !== v.n) problemas.push(`${v.tabla}: ${antes?.n} filas y volvieron ${v.n}`);
  else if (antes.filas !== v.filas) problemas.push(`${v.tabla}: volvió con algo distinto`);
}
await db.close();

if (problemas.length) {
  console.error(`\nLa restauración no quedó igual:\n${problemas.map((p) => `- ${p}`).join("\n")}`);
  process.exit(1);
}
console.log("Restaurado en una base local: la misma estructura y las mismas filas, una por una.");
