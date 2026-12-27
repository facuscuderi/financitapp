/**
 * Un gasto dividido entre los miembros de un grupo, sin punto de vista: nadie es `YO`, cada uno es su id de miembro.
 * Es el mismo reparto que `repartir`: se aparta lo que es solo de cada uno, se divide el resto en partes iguales y quien
 * pagó se lleva los centavos que no dividen justo.
 */
import { add, allocate, isZero, type Money, splitEven, sub, sum, zero } from "./money";
import type { PersonaId } from "./reparto";

export interface ParteDeGrupo {
  readonly miembro: PersonaId;
  /** Lo que le toca del total, con lo solo suyo adentro. */
  readonly monto: Money;
  /** «Solo mío»: lo que se apartó antes de dividir. Null si se dividió todo. */
  readonly solo: Money | null;
}

/**
 * Las partes de un gasto, que suman exacto el total. `entre`: quiénes lo dividen (solo Agos, si lo pagaste vos y es todo de
 * ella). `solos`: lo que es solo de cada uno; al cambiar el total de un gasto ya cargado van los que tenía.
 */
export function dividirEnGrupo(
  total: Money,
  pagadoPor: PersonaId,
  entre: readonly PersonaId[],
  solos: ReadonlyMap<PersonaId, Money> = new Map(),
): ParteDeGrupo[] {
  if (!entre.length) throw new RangeError("Un gasto del grupo se divide entre alguien");
  const apartado = sum([...solos.values()], total.currency);
  if ([...solos.values()].some((s) => s.amount < 0n) || apartado.amount >= total.amount)
    throw new RangeError("Lo solo de cada uno tiene que ser menos que el total");
  const unicos = [...new Set(entre)];
  const orden = unicos.includes(pagadoPor)
    ? [pagadoPor, ...unicos.filter((m) => m !== pagadoPor)]
    : unicos;
  const iguales = allocate(
    sub(total, apartado),
    orden.map(() => 1),
  );
  const todos = [...orden, ...[...solos.keys()].filter((m) => !orden.includes(m))];
  return todos
    .map((miembro, i) => {
      const solo = solos.get(miembro);
      const monto = add(iguales[i] ?? zero(total.currency), solo ?? zero(total.currency));
      return { miembro, monto, solo: solo && !isZero(solo) ? solo : null };
    })
    .filter((p) => !isZero(p.monto));
}

/**
 * Lo que te toca de cada cuota de una compra del grupo. Redondear cuota por cuota no cierra: la mitad de $ 33.333,33 da
 * $ 16.666,67 para los dos. Por eso la parte de quien no pagó se divide en cuotas y quien pagó se queda con lo que falta de cada
 * una: entre dos, las partes suman siempre la cuota y, todas juntas, la parte del total.
 */
export function parteDeCadaCuota(
  total: Money,
  miParte: Money,
  cantidad: number,
  pagueYo: boolean,
): Money[] {
  if (!pagueYo) return splitEven(miParte, cantidad);
  const deOtros = splitEven(sub(total, miParte), cantidad);
  return splitEven(total, cantidad).map((c, i) => sub(c, deOtros[i] ?? zero(total.currency)));
}
