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
for (const v of (await db.query<Volcado>(volcar(tablas))).rows) {
  const antes = volcado.find((x) => x.tabla === v.tabla);
  if (antes?.filas === v.filas) continue;
  cambios++;
  console.log(
    `- ${v.tabla}: ${antes ? `${antes.n} filas → ${v.n}, con cambios` : `nueva, ${v.n} filas`}`,
  );
}
await db.close();
console.log(
  cambios
    ? "Se aplican bien. Cambian las tablas de arriba."
    : "Se aplican bien y no cambia ninguna fila.",
);
