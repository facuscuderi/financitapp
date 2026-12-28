/** La dirección de la pantalla de cada persona. Aparte y puro porque lo usa también el Worker, en los avisos del grupo. */
interface Persona {
  id: string;
  nombre: string;
}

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
export function slugs(personas: readonly Persona[]): Map<string, string> {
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

/** La dirección de la pantalla de una persona: `/compartido/agos`. */
export function direccionDe(personas: readonly Persona[], id: string): string | undefined {
  const s = slugs(personas).get(id);
  return s && `/compartido/${s}`;
}
