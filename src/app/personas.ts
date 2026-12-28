/**
 * Las personas con las que compartís gastos: quiénes tienen su pestaña en Compartido y con qué dirección.
 * En la base, `cuenta` = «propia» es que está en el menú; cualquier otro valor («familia», de cuando había una
 * pestaña para varias, o null) es que no.
 */
import type { Fila } from "../data";
import { slugs } from "./direccion";
import type { NavItem } from "./ds";

type Persona = Pick<Fila<"personas">, "id" | "nombre">;

export const EN_COMPARTIDO = "propia";

export const enCompartido = (p: Pick<Fila<"personas">, "cuenta">) => p.cuenta === EN_COMPARTIDO;

/** La persona de `/compartido/<slug>`, esté o no en el menú. */
export function personaDe<P extends Persona>(personas: readonly P[], s: string): P | undefined {
  const porId = slugs(personas);
  return personas.find((p) => porId.get(p.id) === s);
}

/** Los ítems de Compartido: una pestaña por persona, en el orden de Configuración. */
export function itemsDeCompartido(
  personas: readonly Pick<Fila<"personas">, "id" | "nombre" | "cuenta">[],
): NavItem[] {
  const porId = slugs(personas);
  return personas.filter(enCompartido).map((p) => ({
    id: p.id,
    label: p.nombre,
    icon: "user-circle",
    to: `/compartido/${porId.get(p.id)}`,
  }));
}
