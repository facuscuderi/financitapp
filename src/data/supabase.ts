import { createClient, isAuthRetryableFetchError, type Session } from "@supabase/supabase-js";
import type { Database } from "./database.types";

// Clave publicable: es pública por diseño (los datos los protege RLS), por eso va en el código y el build
// no necesita variables. La secreta vive solo en el Worker.
const URL = "https://omddarsajjgyhezclhvn.supabase.co";
const PUBLISHABLE_KEY = "sb_publishable_x3_0-Ua8QmYHnP2c6lXSqA_njkc3phN";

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

export const supabase = createClient<Database>(URL, PUBLISHABLE_KEY, {
  auth: {
    // Link mágico con PKCE: el `code` del link solo se canjea en el navegador que lo pidió.
    flowType: "pkce",
    detectSessionInUrl: true,
    persistSession: true,
    autoRefreshToken: true,
  },
});

const CLAVE_SESION = "sb-omddarsajjgyhezclhvn-auth-token";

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
  try {
    const guardada = JSON.parse(localStorage.getItem(CLAVE_SESION) ?? "null") as Session | null;
    return guardada?.refresh_token ? guardada : null;
  } catch {
    return null;
  }
}
