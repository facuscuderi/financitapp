/**
 * Repartos: de quién es cada parte de un gasto.
 * - `mio`: todo tuyo (si lo pagó otra persona, se lo debés entero).
 * - `mitad`: mitad y mitad con una persona (si pagó otra persona, con ella).
 * - `otro`: lo pagaste vos y es entero de otra persona: no suma a tu gasto y te lo debe todo.
 * - `varios`: partes iguales entre vos, quien pagó y las personas de `con`.
 * En `mitad` y `varios` una parte puede ser solo tuya (`soloMio`): se aparta, se divide el resto y se suma a lo tuyo
 * (62.000 en la fábrica de pastas con 2.000 tuyos: se dividen 60.000 y tu parte es 32.000).
 * Quien pagó va primero, así se lleva los centavos que no dividen justo (el regalo de mamá de
 * 100.000 entre 3: Agustina, que pagó, 33.333,34; vos y Yami, 33.333,33).
 */
import { add, allocate, type Money, mulRatio, type Ratio, sub, zero } from "./money";

export type PersonaId = string;
/** Vos, el dueño de la app. */
export const YO = "yo";
/** Vos u otra persona. */
export type Participante = PersonaId;

export type Reparto =
  | { readonly tipo: "mio" }
  | { readonly tipo: "mitad"; readonly con?: PersonaId; readonly soloMio?: Ratio }
  | { readonly tipo: "otro"; readonly de: PersonaId }
  | { readonly tipo: "varios"; readonly con: readonly PersonaId[]; readonly soloMio?: Ratio };

/**
 * Lo solo tuyo como fracción del total, exacta: así vale igual para el total convertido a otra moneda. Tiene que ser
 * mayor a cero y menor que el total.
 */
export function fraccionDe(soloMio: Money, total: Money): Ratio {
  if (soloMio.currency !== total.currency) {
    throw new TypeError("Lo solo tuyo va en la moneda del gasto");
  }
  if (soloMio.amount <= 0n || soloMio.amount >= total.amount) {
    throw new RangeError("Lo solo tuyo tiene que ser menos que el total");
  }
  return { n: soloMio.amount, d: total.amount };
}

export interface Parte {
  readonly persona: Participante;
  readonly monto: Money;
}

function participantes(pagadoPor: Participante, reparto: Reparto): Participante[] {
  switch (reparto.tipo) {
    case "mio":
      return [YO];
    case "mitad": {
      const otra = pagadoPor === YO ? reparto.con : pagadoPor;
      if (otra === undefined || otra === YO) {
        throw new RangeError("La mitad tiene que ser con otra persona");
      }
      if (pagadoPor !== YO && reparto.con !== undefined && reparto.con !== pagadoPor) {
        throw new RangeError("Si pagó otra persona, la mitad es con ella");
      }
      return pagadoPor === YO ? [YO, otra] : [otra, YO];
    }
    case "otro":
      if (pagadoPor !== YO) throw new RangeError("«Todo de otro» es solo para lo que pagaste vos");
      if (reparto.de === YO) throw new RangeError("«Todo de otro» tiene que ser de otra persona");
      return [reparto.de];
    case "varios": {
      const todos = [pagadoPor, YO, ...reparto.con];
      const unicos = todos.filter((p, i) => todos.indexOf(p) === i);
      if (unicos.length < 2) throw new RangeError("Entre varios hace falta al menos otra persona");
      return unicos;
    }
  }
}

/** Las partes de un gasto, quien pagó primero. Suman exacto el total. */
export function repartir(total: Money, pagadoPor: Participante, reparto: Reparto): Parte[] {
  const personas = participantes(pagadoPor, reparto);
  const fraccion = "soloMio" in reparto ? reparto.soloMio : undefined;
  const solo = fraccion ? mulRatio(total, fraccion) : zero(total.currency);
  const montos = allocate(
    sub(total, solo),
    personas.map(() => 1),
  );
  return personas.map((persona, i) => {
    const monto = montos[i] ?? zero(total.currency);
    return { persona, monto: persona === YO ? add(monto, solo) : monto };
  });
}

/** La parte de una persona (cero si no participa). */
export function parteDe(partes: readonly Parte[], persona: Participante, ref: Money): Money {
  return partes.find((p) => p.persona === persona)?.monto ?? zero(ref.currency);
}

/** Tu parte: lo que suma a tu gasto. */
export function miParte(partes: readonly Parte[], total: Money): Money {
  return parteDe(partes, YO, total);
}
