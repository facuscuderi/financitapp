/** Cuándo se ofrecen las notificaciones al abrir la app. Aparte de `avisos.ts` porque va en el arranque. */

/** Cuántas veces dijiste «Ahora no» en este navegador y cuándo fue la última. */
interface AhoraNo {
  veces: number;
  ultima: number;
}
/** Dónde queda, en `localStorage`. */
export const OFERTA = "fa-notificaciones";
const SEMANA = 7 * 86_400_000;
const TOPE = 3;

function leerAhoraNo(guardado: string | null): AhoraNo {
  try {
    const a = JSON.parse(guardado ?? "") as AhoraNo;
    if (a.veces >= 0 && a.ultima >= 0) return a;
  } catch {
    // nunca se ofrecieron, o no se entiende
  }
  return { veces: 0, ultima: 0 };
}

/** Si toca ofrecerlas al abrir la app: siempre, hasta que digas que no. Ahí vuelve a la semana, y a la tercera no vuelve más. */
export function tocaOfrecer(guardado: string | null, ahora: number): boolean {
  const { veces, ultima } = leerAhoraNo(guardado);
  return veces === 0 || (veces < TOPE && ahora - ultima >= SEMANA);
}

/** Lo que se guarda al decir «Ahora no» o cerrar la oferta. */
export const ahoraNo = (guardado: string | null, ahora: number) =>
  JSON.stringify({ veces: leerAhoraNo(guardado).veces + 1, ultima: ahora } satisfies AhoraNo);
