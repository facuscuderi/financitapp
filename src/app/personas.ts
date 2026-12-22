/**
 * Las personas con las que compartís gastos: quiénes tienen su pestaña en Compartido y con qué dirección.
 * En la base, `cuenta` = «propia» es que está en el menú; cualquier otro valor («familia», de cuando había una
 * pestaña para varias, o null) es que no.
 */
import type { Fila } from "../data";
import type { NavItem } from "./ds";

type Persona = Pick<Fila<"personas">, "id" | "nombre">;

export const EN_COMPARTIDO = "propia";

export const enCompartido = (p: Pick<Fila<"personas">, "cuenta">) => p.cuenta === EN_COMPARTIDO;

/** «Mamá» → «mama», «Ana Laura» → «ana-laura». */
const slug = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "persona";

/**
 * Lo que va en la dirección de cada persona, por id. Dos que se llaman igual no se pisan («ana» y «ana-2»), y el
 * reparto no depende del orden de la lista: el menú y la pantalla las reciben en órdenes distintos.
 */
function slugs(personas: readonly Persona[]): Map<string, string> {
  const usados = new Set<string>();
  const out = new Map<string, string>();
  for (const p of [...personas].sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const base = slug(p.nombre);
    let s = base;
    for (let n = 2; usados.has(s); n++) s = `${base}-${n}`;
    usados.add(s);
    out.set(p.id, s);
  }
  return out;
}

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
