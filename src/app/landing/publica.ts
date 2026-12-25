/**
 * Si `/privacidad` está publicada. Apagada, el build no la escribe, la landing no la linkea y el Worker da lo mismo que en
 * cualquier dirección que no existe. Se prende cuando existan la casilla `privacidad@financitapp.com` y el permiso que
 * cuenta el texto (docs/plan-landing.md, etapa 5), junto con su línea en `public/sitemap.xml`.
 */
export const PRIVACIDAD_PUBLICA: boolean = false;
