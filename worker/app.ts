import { PRIVACIDAD_PUBLICA } from "../src/app/landing/publica";
import { estaDentro } from "../src/data/dentro";

/**
 * Archivos del build: llevan un hash en el nombre y cambian en cada deploy. Y el de los avisos, que carga el service worker: si
 * faltara y llegara HTML en su lugar, tampoco se instalaría, pero con el 404 queda claro qué pasó.
 */
const ARCHIVO = /^\/(assets\/|workbox-|avisos-sw\.js$)/;

/**
 * Lo que llega por http se manda a la misma dirección en https; null si ya venía bien. Sin https el navegador dice
 * «No seguro» y no da passkeys ni service worker. `cf-ray` lo pone Cloudflare: en local no está y no redirige.
 */
export function aHttps(request: Request): Response | null {
  const url = new URL(request.url);
  if (url.protocol !== "http:" || !request.headers.has("cf-ray")) return null;
  url.protocol = "https:";
  return new Response(null, { status: 308, headers: { location: url.href } });
}

/** Direcciones viejas o internas de la landing: hay una sola, la entrada. */
const OTRAS_DE_LA_LANDING = new Set(["/bienvenida", "/landing", "/landing.html"]);

/**
 * Lo que no es un archivo ni /api: la app (index.html), que resuelve la dirección del lado del navegador. En la entrada,
 * sin sesión en ese navegador (`src/data/dentro.ts`), la landing: con `/privacidad`, lo único que Google puede mostrar.
 * Un archivo del build que no está da 404, nunca la app: en medio de un deploy, el service worker guardaba ese HTML
 * como si fuera el JS y la pantalla quedaba en blanco en cada refresco. Con un 404 no lo guarda y prueba después.
 */
export async function servirApp(
  request: Request,
  archivos: { fetch(request: Request): Promise<Response> },
  // en desarrollo se ve siempre, para poder revisarla antes de publicarla
  conPrivacidad = PRIVACIDAD_PUBLICA || import.meta.env.DEV,
): Promise<Response> {
  const url = new URL(request.url);
  if (ARCHIVO.test(url.pathname))
    return new Response("No existe", { status: 404, headers: { "cache-control": "no-store" } });
  if (OTRAS_DE_LA_LANDING.has(url.pathname))
    return new Response(null, { status: 301, headers: { location: "/" } });

  // igual para todos, con sesión o sin ella
  const archivo = (nombre: string) => archivos.fetch(new Request(new URL(nombre, url), request));
  if (conPrivacidad && url.pathname === "/privacidad.html")
    return new Response(null, { status: 301, headers: { location: "/privacidad" } });
  if (conPrivacidad && url.pathname === "/privacidad") return archivo("/privacidad.html");

  const entrada = url.pathname === "/";
  const conLanding = entrada && !estaDentro(request.headers.get("cookie"));
  // el archivo por su nombre: Cloudflare no lo busca solo (`html_handling` en wrangler.jsonc)
  const r = await archivo(conLanding ? "/landing.html" : "/index.html");
  const respuesta = new Response(r.body, r);
  // la misma dirección da una cosa u otra: que nadie guarde una y se la dé al que le toca la otra
  if (entrada) respuesta.headers.append("vary", "Cookie");
  if (!conLanding) respuesta.headers.set("x-robots-tag", "noindex");
  return respuesta;
}
