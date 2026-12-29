/** Lo justo de la API de usuarios de Supabase Auth que usa el Worker en las invitaciones, sobre la base local. */
import type { PGlite } from "@electric-sql/pglite";
import { atender, type Respuesta, SERVICIO } from "./api";

export const TOKEN_DE_ENTRADA = "entrada-de-prueba";

/** Lo que la cuenta lleva en su sesión (`app_metadata`). La tabla local no tiene esa columna. */
export const datosDeLaCuenta = new Map<string, object>();

export async function atenderAuth(
  db: PGlite,
  metodo: string,
  url: URL,
  cuerpo = "{}",
): Promise<Respuesta> {
  const ruta = url.pathname.replace("/auth/v1/admin/", "");
  const datos = JSON.parse(cuerpo || "{}");
  if (metodo === "GET") {
    const { rows } = await db.query("select id, email from auth.users where id = $1", [
      ruta.replace("users/", ""),
    ]);
    return rows[0]
      ? { status: 200, cuerpo: rows[0] }
      : { status: 404, cuerpo: { error_code: "user_not_found" } };
  }
  const { rows } = await db.query("select id from auth.users where email = $1", [datos.email]);
  if (ruta === "generate_link")
    return rows[0]
      ? { status: 200, cuerpo: { hashed_token: TOKEN_DE_ENTRADA } }
      : { status: 404, cuerpo: { error_code: "user_not_found" } };
  if (rows[0]) return { status: 422, cuerpo: { error_code: "email_exists" } };
  await db.query("insert into auth.users (id, email) values ($1, $2)", [datos.id, datos.email]);
  datosDeLaCuenta.set(datos.id, datos.app_metadata ?? {});
  return { status: 200, cuerpo: { id: datos.id, email: datos.email } };
}

/** Un token de sesión con la forma de los de verdad. La firma no se mira: la base local confía en quién dice ser. */
export const tokenDe = (usuario: string) =>
  ["{}", JSON.stringify({ sub: usuario })].map((x) => btoa(x).replace(/=/g, "")).join(".") +
  ".firma";

/** Un `fetch` que hace de Supabase para el Worker: con el token de alguien, sus permisos; si no, la clave secreta. */
export const supabaseLocal =
  (db: PGlite): typeof fetch =>
  async (entrada, init) => {
    const url = new URL(String(entrada));
    const metodo = init?.method ?? "GET";
    const cuerpo = typeof init?.body === "string" ? init.body : "";
    const token = new Headers(init?.headers).get("authorization")?.replace("Bearer ", "");
    const usuario = token ? JSON.parse(atob(token.split(".")[1] ?? "")).sub : SERVICIO;
    const r = url.pathname.startsWith("/auth/")
      ? await atenderAuth(db, metodo, url, cuerpo)
      : await atender(db, usuario, metodo, url, cuerpo);
    return r.cuerpo === null
      ? new Response(null, { status: r.status })
      : Response.json(r.cuerpo, { status: r.status });
  };
