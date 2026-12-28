/**
 * Las bajas de los avisos push que no pasan por Configuración: al entrar otra cuenta, al terminar la sesión y al salir. Va en el
 * arranque, así que solo decide si hace falta: lo demás (`avisos.ts`) baja recién ahí, y para quien nunca los activó, nunca.
 */
import { supabase } from "./supabase";

export const MARCA_DE_AVISOS = "fa-avisos";

/** Si en este navegador pudo haber una suscripción: quedó la marca, o alguna vez se dio el permiso. */
function puedeHaber(): boolean {
  try {
    if (!("serviceWorker" in navigator && "PushManager" in window && "Notification" in window))
      return false;
    return Notification.permission === "granted" || !!localStorage.getItem(MARCA_DE_AVISOS);
  } catch {
    return false;
  }
}

/** Mira al abrir la app y cada vez que entra otra cuenta que lo de este navegador sea de quien está adentro. */
export function cuidarAvisos() {
  let visto: string | null = null;
  supabase.auth.onAuthStateChange((evento, sesion) => {
    const id = sesion?.user.id ?? null;
    const cambio = evento === "SIGNED_OUT" || (id !== null && id !== visto);
    visto = id ?? (evento === "SIGNED_OUT" ? null : visto);
    if (!cambio || !puedeHaber()) return;
    void import("./avisos")
      .then(async (m) => {
        if (evento === "SIGNED_OUT") await m.cortar();
        else await m.revisar();
      })
      .catch(() => undefined);
  });
}

/** Antes de cerrar la sesión, que después ya no se puede borrar la fila. Nunca frena la salida más de tres segundos. */
export async function apagarAlSalir(): Promise<void> {
  if (!puedeHaber()) return;
  await Promise.race([
    import("./avisos").then((m) => m.apagar()).catch(() => undefined),
    new Promise((r) => setTimeout(r, 3000)),
  ]);
}
