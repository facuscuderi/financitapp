// La marca de que en este navegador hay una sesión. No es la sesión ni da permiso a nada (los datos los protege RLS):
// solo le dice al Worker si en `/` va la landing o la app, que él no puede ver lo que guarda el navegador.
export const COOKIE_DENTRO = "fa-dentro";

/** Lo que va en `document.cookie` para ponerla o sacarla. */
export const cookieDentro = (dentro: boolean) =>
  `${COOKIE_DENTRO}=${dentro ? 1 : ""}; path=/; max-age=${dentro ? 31_536_000 : 0}; samesite=lax`;

export const estaDentro = (cookies: string | null) =>
  (cookies ?? "").split(/;\s*/).includes(`${COOKIE_DENTRO}=1`);
