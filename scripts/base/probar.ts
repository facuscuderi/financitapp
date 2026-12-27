/**
 * Ensaya las migraciones que todavía no están en producción sobre el último respaldo, en una base local: que se
 * apliquen con los datos reales y qué filas cambian. No toca producción ni usa la red.
 * Uso: npm run probar-migracion
 */
import { abrir, elUltimo } from "./archivos";
import { baseLocal, migraciones, migrar } from "./local";
import { restaurar } from "./restaurar";
import { TABLAS, type Volcado, volcar } from "./tablas";

const archivo = elUltimo();
const { creado, migraciones: aplicadas, volcado } = abrir(archivo);
const nuevas = migraciones().filter((m) => !aplicadas.includes(m));
console.log(`Respaldo del ${creado}\nMigraciones nuevas: ${nuevas.join(", ") || "ninguna"}`);

const db = await baseLocal(aplicadas);
await restaurar(db, volcado);
await migrar(db, nuevas);

const tablas = (await db.query<{ tabla: string }>(TABLAS)).rows.map((t) => t.tabla);
let cambios = 0;
let soloColumnas = 0;
for (const v of (await db.query<Volcado>(volcar(tablas))).rows) {
  const antes = volcado.find((x) => x.tabla === v.tabla);
  if (antes?.filas === v.filas) continue;
  if (antes?.n && antes.n === v.n && !v.tabla.includes(".")) {
    // una columna nueva cambia todas las filas: se compara sin ella
    const { rows } = await db.query<{ columnas: string[]; otras: number }>(
      `with era as (select value as f from jsonb_array_elements($1::text::jsonb)),
        nuevas as (
          select coalesce(array_agg(a.attname::text order by a.attnum), '{}') as c from pg_attribute a
          where a.attrelid = 'public.${v.tabla}'::regclass and a.attnum > 0 and not a.attisdropped
            and not (select f from era limit 1) ? a.attname::text
        )
      select c as columnas, (select count(*)::int from (
        select to_jsonb(x) - c from public.${v.tabla} x except all select f from era) d) as otras
      from nuevas`,
      [antes.filas],
    );
    const { columnas = [], otras = v.n } = rows[0] ?? {};
    if (!otras) {
      soloColumnas++;
      console.log(
        `- ${v.tabla}: ${v.n} filas iguales, con columnas nuevas: ${columnas.join(", ")}`,
      );
      continue;
    }
  }
  cambios++;
  console.log(
    `- ${v.tabla}: ${antes ? `${antes.n} filas → ${v.n}, con cambios` : `nueva, ${v.n} filas`}`,
  );
}
await db.close();
console.log(
  cambios || soloColumnas
    ? "Se aplican bien. Cambian las tablas de arriba."
    : "Se aplican bien y no cambia ninguna fila.",
);
