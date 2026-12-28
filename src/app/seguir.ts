/**
 * A dónde ibas si tocaste una notificación sin sesión: se entra y se sigue ahí. Solo los links de un gasto del grupo, y por una hora.
 * En `localStorage` porque el link para entrar abre otra pestaña.
 */
const CLAVE = "fa-seguir";
const VALE = 60 * 60_000;
const RUTA = /^\/compartido\/[a-z0-9-]+$/;
const LINK = /^gasto=[0-9a-f-]{36}$/;

/** El gasto de `#gasto=<id>`, con el numeral o sin él. */
export function gastoDelHash(hash: string): string | null {
  const h = hash.replace(/^#/, "");
  return LINK.test(h) ? h.slice("gasto=".length) : null;
}

export function seguirDespues(to: string, hash: string, ahora = Date.now()) {
  const gasto = gastoDelHash(hash);
  if (!gasto || !RUTA.test(to)) return;
  try {
    localStorage.setItem(
      CLAVE,
      JSON.stringify({ to, hash: `gasto=${gasto}`, hasta: ahora + VALE }),
    );
  } catch {
    /* sin lugar donde guardarlo: después de entrar, el inicio */
  }
}

/** Lo que quedó pendiente, una sola vez. */
export function tomarPendiente(ahora = Date.now()): { to: string; hash: string } | null {
  try {
    const guardado = localStorage.getItem(CLAVE);
    if (!guardado) return null;
    localStorage.removeItem(CLAVE);
    const { to, hash, hasta } = JSON.parse(guardado);
    const vale = hasta > ahora && hasta <= ahora + VALE;
    return vale && RUTA.test(to) && LINK.test(hash) ? { to, hash } : null;
  } catch {
    return null;
  }
}
