/**
 * «Quién pagó» y «Es de», sin la UI. De quién es un gasto se elige tocando personas: solo vos es todo tuyo, vos y otra
 * es mitad y mitad, solo otra es todo de ella y tres o más son partes iguales. Acá se pasa de esa lista de personas al
 * reparto que se guarda (`rep` y `con`) y al revés.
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
 * Suma o saca a una persona de «Es de». Si no se puede (tu parte va siempre entre varios, si pagó otra persona o en un
 * fijo, `siempreYo`), queda igual y `nota` dice por qué.
 */
export function alternar(
  q: Quien,
  id: string,
  cat: Catalogo,
  siempreYo = false,
): { q: Quien; nota?: string } {
  const personas = esDe(q, cat);
  const otras = personas.filter((p) => p !== VOS);
  const estaba = personas.includes(id);
  if (id === VOS && estaba) {
    if (!otras.length) return { q };
    if (q.quien !== VOS)
      return { q, nota: `Lo pagó ${nombreDe(cat, q.quien)}: tu parte va siempre` };
    if (otras.length > 1) return { q, nota: "Entre varios, tu parte va siempre" };
    if (siempreYo) return { q, nota: "En un fijo, tu parte va siempre" };
    return { q: repartoDe(VOS, otras) };
  }
  if (estaba) {
    // sin quien pagó no hay con quién dividir: vuelve a ser todo tuyo
    const quedan = id === q.quien ? [] : personas.filter((p) => p !== id);
    return { q: repartoDe(q.quien, quedan.length ? quedan : [VOS]) };
  }
  const suma = [...personas, id];
  if (q.quien !== VOS && !suma.includes(q.quien)) suma.push(q.quien);
  if (suma.filter((p) => p !== VOS).length > 1 && !suma.includes(VOS)) suma.unshift(VOS);
  return { q: repartoDe(q.quien, suma) };
}

/** La conclusión de las dos filas, en una línea. */
export function leyenda(q: Quien, cat: Catalogo): string {
  const personas = esDe(q, cat);
  const otras = personas.filter((p) => p !== VOS);
  const otra = nombreDe(cat, otras[0] ?? "");
  if (!otras.length)
    return q.quien === VOS ? "Todo tuyo" : `Todo tuyo, se lo debés a ${nombreDe(cat, q.quien)}`;
  if (!personas.includes(VOS)) return `Todo de ${otra}, te lo debe`;
  if (otras.length === 1) return `Mitad y mitad con ${otra}`;
  return `Entre ${personas.length}, en partes iguales`;
}
