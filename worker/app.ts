/** Archivos del build: llevan un hash en el nombre y cambian en cada deploy. */
const ARCHIVO = /^\/(assets\/|workbox-)/;

/**
 * Lo que no es un archivo ni /api: la app (index.html), que resuelve la dirección del lado del navegador.
 * Un archivo del build que no está da 404, nunca la app: en medio de un deploy, el service worker guardaba ese HTML
 * como si fuera el JS y la pantalla quedaba en blanco en cada refresco. Con un 404 no lo guarda y prueba después.
 */
export async function servirApp(
  request: Request,
  archivos: { fetch(request: Request): Promise<Response> },
): Promise<Response> {
  const url = new URL(request.url);
  if (ARCHIVO.test(url.pathname))
    return new Response("No existe", { status: 404, headers: { "cache-control": "no-store" } });
  return archivos.fetch(new Request(new URL("/", url), request));
}
