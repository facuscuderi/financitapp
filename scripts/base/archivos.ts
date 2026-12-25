/** Dónde y cómo se guardan los respaldos. */
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { gunzipSync } from "node:zlib";
import type { Volcado } from "./tablas";

export interface Respaldo {
  creado: string;
  /** Las que tenía aplicadas la base en ese momento. */
  migraciones: string[];
  volcado: Volcado[];
}

/** En el checkout principal: un worktree se borra al terminar y se los llevaría. */
export function carpetaDeRespaldos(): string {
  const git = execFileSync("git", ["rev-parse", "--git-common-dir"], {
    cwd: import.meta.dirname,
    encoding: "utf8",
  }).trim();
  return join(dirname(resolve(import.meta.dirname, git)), "datos/respaldos");
}

export const abrir = (archivo: string) =>
  JSON.parse(gunzipSync(readFileSync(archivo)).toString("utf8")) as Respaldo;

export function elUltimo(): string {
  const carpeta = carpetaDeRespaldos();
  const ultimo = readdirSync(carpeta)
    .filter((f) => f.endsWith(".json.gz"))
    .sort()
    .at(-1);
  if (!ultimo) throw new Error("No hay ningún respaldo: corré npm run respaldo");
  return join(carpeta, ultimo);
}
