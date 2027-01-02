import { AuthClient, isAuthRetryableFetchError, type Session } from "@supabase/auth-js";
import { PostgrestClient } from "@supabase/postgrest-js";
import type { Database } from "./database.types";
import { anotando } from "./escrituras";
import { PUBLISHABLE_KEY, URL_SUPABASE as URL } from "./proyecto";

// Si este navegador pidió un link, PKCE dejó guardado su verificador. Se lee antes de crear el cliente, que lo
// borra al canjear: sin él, el link se abrió en otro navegador o dispositivo y no hay forma de canjearlo acá.
const VERIFICADOR = "sb-omddarsajjgyhezclhvn-auth-token-code-verifier";
export const pidioLinkAca = (() => {
  try {
    return !!localStorage.getItem(VERIFICADOR);
  } catch {
    return false;
  }
})();

// Cliente armado a mano con las dos piezas que usa la app (auth y la API de tablas) y no con `createClient` de
// supabase-js, que trae también realtime, storage y functions (unos 40 kB comprimidos de arranque que no se usan).
// Hace lo mismo que `createClient` con estas opciones: la misma clave de la sesión guardada y los mismos headers.
const CLAVE_SESION = "sb-omddarsajjgyhezclhvn-auth-token";

const auth = new AuthClient({
  url: `${URL}/auth/v1`,
  headers: { Authorization: `Bearer ${PUBLISHABLE_KEY}`, apikey: PUBLISHABLE_KEY },
  storageKey: CLAVE_SESION,
  // Link mágico con PKCE: el `code` del link solo se canjea en el navegador que lo pidió.
  flowType: "pkce",
  detectSessionInUrl: true,
  persistSession: true,
  autoRefreshToken: true,
  fetch: anotando((input, init) => fetch(input, init)),
});

/** Cada pedido a las tablas va con el token de la sesión (o la clave publicable, sin sesión). RLS hace el resto. */
const conSesion: typeof fetch = async (input, init) => {
  const headers = new Headers(init?.headers);
  if (!headers.has("apikey")) headers.set("apikey", PUBLISHABLE_KEY);
  if (!headers.has("Authorization")) {
    const token = (await auth.getSession()).data.session?.access_token;
    headers.set("Authorization", `Bearer ${token ?? PUBLISHABLE_KEY}`);
  }
  return fetch(input, { ...init, headers });
};

const rest = new PostgrestClient<Database>(`${URL}/rest/v1`, {
  schema: "public",
  fetch: anotando(conSesion),
});

export const supabase = { auth, from: rest.from.bind(rest), rpc: rest.rpc.bind(rest) };

/**
 * La sesión guardada, o null. Espera a que el cliente termine de canjear un link si lo hay en la URL.
 *
 * El token dura una hora. Si la compu se despierta sin red, renovarlo falla y `getSession` da null aunque la
 * sesión siga guardada (el cliente solo la borra si el servidor la rechaza). Sin red eso no es «no estás
 * logueado»: seguís adentro con la cache y el cliente la renueva solo cuando vuelve la conexión.
 */
export async function sesionActual(): Promise<Session | null> {
  const { data, error } = await supabase.auth.getSession();
  if (data.session || !isAuthRetryableFetchError(error)) return data.session;
  return sesionGuardada();
}

function sesionGuardada(): Session | null {
  try {
    const guardada = JSON.parse(localStorage.getItem(CLAVE_SESION) ?? "null") as Session | null;
    return guardada?.refresh_token ? guardada : null;
  } catch {
    return null;
  }
}

/** De quién es la sesión guardada en este navegador, sin esperar al cliente ni a la red. */
export const usuarioGuardado = (): string | null => sesionGuardada()?.user?.id ?? null;

/** Quién te invitó a crear la cuenta, si fue con una invitación (lo pone el Worker, `worker/invitaciones/rutas.ts`). */
export function quienTeInvito(): string | null {
  const invito: unknown = sesionGuardada()?.user?.app_metadata?.invito;
  return typeof invito === "string" && invito ? invito : null;
}
