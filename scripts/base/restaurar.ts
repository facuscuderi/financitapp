import type { PGlite } from "@electric-sql/pglite";
import { REFERENCIAS, type Volcado } from "./tablas";

/** Primero las tablas de las que dependen las demás. */
export function enOrden(
  tablas: readonly string[],
  referencias: readonly { de: string; a: string }[],
): string[] {
  const listas: string[] = [];
  let faltan = [...tablas];
  while (faltan.length) {
    const van = faltan.filter((t) => !referencias.some((r) => r.de === t && faltan.includes(r.a)));
    if (!van.length) throw new Error(`Se referencian entre sí: ${faltan.join(", ")}`);
    listas.push(...van);
    faltan = faltan.filter((t) => !van.includes(t));
  }
  return listas;
}

/**
 * Deja la base igual al respaldo: vacía todo y lo carga de nuevo, en una sola transacción. Los triggers propios se
 * apagan (volverían a crear perfiles y a tocar la papelera); las referencias entre tablas se controlan igual.
 */
export async function restaurar(db: PGlite, volcado: readonly Volcado[]) {
  const { rows } = await db.query<{ de: string; a: string }>(REFERENCIAS);
  const orden = enOrden(
    volcado.map((v) => v.tabla),
    rows,
  );
  const completa = (t: string) => (t.includes(".") ? t : `public.${t}`);
  await db.transaction(async (tx) => {
    await tx.exec(`truncate ${orden.map(completa).join(", ")}`);
    for (const t of orden) {
      const tabla = completa(t);
      const filas = volcado.find((v) => v.tabla === t)?.filas ?? "[]";
      await tx.exec(`alter table ${tabla} disable trigger user`);
      await tx.query(
        `insert into ${tabla} select * from jsonb_populate_recordset(null::${tabla}, $1::text::jsonb)`,
        [filas],
      );
      await tx.exec(`alter table ${tabla} enable trigger user`);
    }
  });
}
