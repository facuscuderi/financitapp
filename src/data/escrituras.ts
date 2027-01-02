// Lo que se está guardando: la app se recarga sola con cada versión nueva (`src/app/actualizar.ts`) y no puede cortar un
// guardado por la mitad, ni la renovación de la sesión.

let enCurso = 0;
let ultima = Number.NEGATIVE_INFINITY;

/** Lo que tarda en quedar guardada en el navegador la cache con lo último (`cache.ts`), con margen. */
const ASENTAR = 3000;

/** Un `fetch` que anota lo que escribe. Leer no cuenta, ni sumar una pantalla al uso. */
export function anotando(pedir: typeof fetch): typeof fetch {
  return async (input, init) => {
    const metodo = init?.method ?? "GET";
    if (metodo === "GET" || metodo === "HEAD" || String(input).endsWith("/rpc/registrar_uso"))
      return pedir(input, init);
    enCurso++;
    try {
      return await pedir(input, init);
    } finally {
      enCurso--;
      ultima = Date.now();
    }
  };
}

/** Si hay algo guardándose, o recién guardado. */
export const guardando = (): boolean => enCurso > 0 || Date.now() - ultima < ASENTAR;
