import { createClient } from "@supabase/supabase-js";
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

/** La sesión guardada, o null. Espera a que el cliente termine de canjear un link si lo hay en la URL. */
export async function sesionActual() {
  const { data } = await supabase.auth.getSession();
  return data.session;
}
