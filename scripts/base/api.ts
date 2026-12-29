/**
 * La API de tablas de Supabase sobre la base local, con los permisos de una persona: lo justo de PostgREST que usa la app
 * (`src/data/lista.ts`, `cambios.ts` y `papelera.ts`) y el Worker en las invitaciones. Solo para probar sin tocar producción.
 */
import type { PGlite } from "@electric-sql/pglite";

export interface Respuesta {
  status: number;
  cuerpo: unknown;
}

const OPERADORES: Record<string, string> = { eq: "=", neq: "<>", gte: ">=", lte: "<=" };
const nombre = (c: string) => {
  if (!/^[a-z_][a-z0-9_]*$/.test(c)) throw new Error(`Nombre raro: ${c}`);
  return `"${c}"`;
};
const literal = (v: string) => `'${v.replaceAll("'", "''")}'`;

/** «id,monto::text,nombre:fila->>nombre» → las columnas en SQL. */
const columnas = (select: string) =>
  select
    .split(",")
    .map((c) => {
      const [, alias, col, clave, tipo] =
        /^(?:(\w+):(?!:))?(\w+|\*)(?:->>(\w+))?(?:::(\w+))?$/.exec(c.trim()) ?? [];
      if (!col) throw new Error(`Columna que no entiendo: ${c}`);
      if (col === "*") return "*";
      const valor = `${nombre(col)}${clave ? `->>${literal(clave)}` : ""}${tipo ? `::${nombre(tipo)}` : ""}`;
      return `${valor} as ${nombre(alias ?? clave ?? col)}`;
    })
    .join(", ");

function condicion(col: string, valor: string): string {
  const [, no, op = "", v = ""] = /^(not\.)?(\w+)\.(.*)$/s.exec(valor) ?? [];
  const c = nombre(col);
  let sql: string;
  if (op === "is" && v === "null") sql = `${c} is null`;
  else if (op === "in") {
    const lista = [...v.slice(1, -1).matchAll(/"((?:[^"\\]|\\.)*)"|([^,]+)/g)];
    sql = lista.length
      ? `${c}::text in (${lista.map((m) => literal(m[1] ?? m[2] ?? "")).join(", ")})`
      : "false";
  } else if (OPERADORES[op]) sql = `${c} ${OPERADORES[op]} ${literal(v)}`;
  else throw new Error(`Filtro que no entiendo: ${col}=${valor}`);
  return no ? `not (${sql})` : sql;
}

/** La clave secreta del Worker: saltea los permisos por persona. */
export const SERVICIO = "servicio";

function consulta(metodo: string, tabla: string, q: URLSearchParams, cuerpo: string): string {
  const t = `public.${nombre(tabla)}`;
  const donde = [...q]
    .filter(([k]) => !["select", "order", "limit", "offset", "columns", "on_conflict"].includes(k))
    .map(([k, v]) => condicion(k, v));
  const where = donde.length ? ` where ${donde.join(" and ")}` : "";
  if (metodo === "GET") {
    const orden = (q.get("order") ?? "").split(",").filter(Boolean);
    const order = orden.map((o) => {
      const [c = "", dir, nulos] = o.split(".");
      return `${nombre(c)} ${dir === "desc" ? "desc" : "asc"} ${nulos === "nullsfirst" ? "nulls first" : "nulls last"}`;
    });
    return `select to_jsonb(x) as fila from (select ${columnas(q.get("select") ?? "*")} from ${t}${where}${
      order.length ? ` order by ${order.join(", ")}` : ""
    } limit ${Number(q.get("limit") ?? 1000)} offset ${Number(q.get("offset") ?? 0)}) x`;
  }
  if (metodo === "DELETE") return `delete from ${t}${where}`;
  const datos = JSON.parse(cuerpo);
  const cols = Object.keys(Array.isArray(datos) ? datos[0] : datos).map(nombre);
  const json = `${literal(JSON.stringify(datos))}::jsonb`;
  if (metodo === "POST") {
    const filas = Array.isArray(datos) ? "jsonb_populate_recordset" : "jsonb_populate_record";
    const clave = q.get("on_conflict");
    const pisa = clave
      ? ` on conflict (${clave.split(",").map(nombre).join(", ")}) do update set ${cols
          .map((c) => `${c} = excluded.${c}`)
          .join(", ")}`
      : "";
    return `insert into ${t} (${cols.join(", ")}) select ${cols.join(", ")} from ${filas}(null::${t}, ${json})${pisa}`;
  }
  return `update ${t} set (${cols.join(", ")}) = (select ${cols
    .map((c) => `n.${c}`)
    .join(
      ", ",
    )} from jsonb_populate_record(null::${t}, ${json}) n)${where} returning to_jsonb(${t}.*) as fila`;
}

/** Atiende un pedido a `/rest/v1/…` como lo haría Supabase con la sesión de `usuario`, o con la clave secreta (`SERVICIO`). */
export async function atender(
  db: PGlite,
  usuario: string,
  metodo: string,
  url: URL,
  cuerpo = "",
): Promise<Respuesta> {
  const ruta = url.pathname.replace(/^\/rest\/v1\//, "");
  try {
    return await db.transaction(async (tx) => {
      await tx.query("select set_config('request.jwt.claims', $1, true)", [
        usuario === SERVICIO ? "" : JSON.stringify({ sub: usuario }),
      ]);
      await tx.exec(`set local role ${usuario === SERVICIO ? "service_role" : "authenticated"}`);
      if (ruta.startsWith("rpc/")) {
        const args = Object.entries(JSON.parse(cuerpo || "{}") as Record<string, unknown>);
        const lista = args.map(
          ([k, v]) =>
            `${nombre(k)} => ${v === null ? "null" : literal(typeof v === "object" ? JSON.stringify(v) : String(v))}`,
        );
        // la que da una tabla llega como una lista de filas
        const tabla = await tx.query(
          "select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = $1 and proretset",
          [ruta.slice(4)],
        );
        if (tabla.rows.length) {
          const { rows } = await tx.query<{ fila: unknown }>(
            `select to_jsonb(f) as fila from public.${nombre(ruta.slice(4))}(${lista.join(", ")}) f`,
          );
          return { status: 200, cuerpo: rows.map((r) => r.fila) };
        }
        const { rows } = await tx.query<{ v: unknown }>(
          `select public.${nombre(ruta.slice(4))}(${lista.join(", ")}) as v`,
        );
        const v = rows[0]?.v;
        // una función que no devuelve nada llega vacía («void» acá es un texto vacío)
        return v === "" || v == null ? { status: 204, cuerpo: null } : { status: 200, cuerpo: v };
      }
      const sql = consulta(metodo, ruta, url.searchParams, cuerpo);
      // el Worker lee lo que insertó; la app no lo pide
      const vuelve = metodo === "POST" && usuario === SERVICIO;
      const { rows } = await tx.query<{ fila: unknown }>(
        vuelve ? `${sql} returning to_jsonb(public.${nombre(ruta)}.*) as fila` : sql,
      );
      if (metodo === "GET" || (metodo === "PATCH" && usuario === SERVICIO) || vuelve)
        return { status: vuelve ? 201 : 200, cuerpo: rows.map((r) => r.fila) };
      return { status: metodo === "POST" ? 201 : 204, cuerpo: null };
    });
  } catch (error) {
    const e = error as Error & { code?: string; detail?: string };
    // un código «PT409» de una función es el estado de la respuesta, como en PostgREST
    const status = Number(/^PT(\d{3})$/.exec(e.code ?? "")?.[1] ?? 400);
    return {
      status,
      cuerpo: { message: e.message, code: e.code ?? "local", details: e.detail ?? null },
    };
  }
}
