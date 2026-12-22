/**
 * «Quién pagó» y «Cómo se divide», sin la UI. Cómo se divide un gasto se elige marcando personas: solo vos es todo tuyo, vos y
 * otra es mitad y mitad, solo otra es todo de ella y tres o más son partes iguales. Acá se pasa de esa lista de personas
 * al reparto que se guarda (`rep` y `con`) y al revés.
 */
import { type Catalogo, conQuien, type Form, nombreDe, VOS } from "./formulario";

export type Quien = Pick<Form, "quien" | "rep" | "con">;

/** De quién es: `VOS` y los ids de las demás personas. */
export function esDe(q: Quien, cat: Catalogo): string[] {
  if (q.rep === "mio") return [VOS];
  const con = conQuien(q, cat);
  return q.rep === "otro" && q.quien === VOS ? con : [VOS, ...con];
}

/** El reparto que corresponde a esas personas según quién pagó. */
function repartoDe(quien: string, personas: readonly string[]): Quien {
  const otras = personas.filter((p) => p !== VOS);
  if (!otras.length) return { quien, rep: "mio", con: [] };
  if (quien !== VOS) {
    const con = otras.filter((p) => p !== quien);
    return con.length ? { quien, rep: "varios", con } : { quien, rep: "mitad", con: [] };
  }
  if (otras.length > 1) return { quien, rep: "varios", con: otras };
  return { quien, rep: personas.includes(VOS) ? "mitad" : "otro", con: otras };
}

/** Cambia quién pagó. El reparto sigue: una mitad pasa a ser con quien pagó y, entre varios, quien pagó entra. */
export function pagadoPor(q: Quien, quien: string, cat: Catalogo): Quien {
  const personas = esDe(q, cat);
  if (quien === VOS) return repartoDe(VOS, personas);
  // lo que pagó otra persona se carga por tu parte: «todo de otro» no corre
  const otras = personas.includes(VOS) ? personas.filter((p) => p !== VOS) : [];
  if (!otras.length) return repartoDe(quien, [VOS]);
  if (otras.length === 1) return repartoDe(quien, [VOS, quien]);
  return repartoDe(quien, [VOS, quien, ...otras.filter((p) => p !== quien)]);
}

/**
 * Tu parte no se puede sacar: es lo único que hay, lo pagó otra persona, es entre varios o es un fijo (`siempreYo`).
 */
export function miParteFija(q: Quien, cat: Catalogo, siempreYo = false): boolean {
  const personas = esDe(q, cat);
  if (!personas.includes(VOS)) return false;
  return siempreYo || q.quien !== VOS || personas.length !== 2;
}

/** Suma o saca a una persona de «Cómo se divide». Si no se puede sacar, da el mismo objeto. */
export function alternar(q: Quien, id: string, cat: Catalogo, siempreYo = false): Quien {
  const personas = esDe(q, cat);
  if (personas.includes(id)) {
    if (id === VOS && miParteFija(q, cat, siempreYo)) return q;
    // sin quien pagó no hay con quién dividir: vuelve a ser todo tuyo
    const quedan = id === q.quien && id !== VOS ? [] : personas.filter((p) => p !== id);
    return repartoDe(q.quien, quedan.length ? quedan : [VOS]);
  }
  const suma = [...personas, id];
  if (q.quien !== VOS && !suma.includes(q.quien)) suma.push(q.quien);
  if (suma.filter((p) => p !== VOS).length > 1 && !suma.includes(VOS)) suma.unshift(VOS);
  return repartoDe(q.quien, suma);
}

/** Lo que dice el campo «Cómo se divide». */
export function textoEsDe(q: Quien, cat: Catalogo): string {
  const personas = esDe(q, cat);
  const otras = personas.filter((p) => p !== VOS);
  if (!otras.length) return "Todo mío";
  if (!personas.includes(VOS)) return `De ${nombreDe(cat, otras[0] ?? "")}`;
  if (otras.length === 1) return `Mitad con ${nombreDe(cat, otras[0] ?? "")}`;
  return `Entre ${personas.length}`;
}

/** La parte de cada una de las `n` personas. */
export const parteDe = (n: number) => (n === 1 ? "Todo" : n === 2 ? "Mitad" : `1/${n}`);
