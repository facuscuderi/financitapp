/**
 * Migración de finanzas desde el Google Sheet bajado en `datos/sheet/`.
 *
 *   npm run migracion -- armar     lo que cargaría y cómo concilia, sin tocar la base
 *   npm run migracion -- cargar    upsert en Supabase (re-correrlo no duplica)
 *   npm run migracion -- reporte   escribe docs/migracion-finanzas.md leyendo de Supabase
 *   npm run migracion -- borrar    saca todo lo migrado
 *
 * Opciones: --hasta AAAA-MM (último mes real; por defecto, el actual), --fecha AAAA-MM-DD (la del
 * saldo de las cuentas compartidas; por defecto, hoy), --datos carpeta (por defecto, datos/sheet),
 * --facturas carpeta (las facturas de ARCA pasadas a texto; por defecto, datos/facturas-texto). Para armarla:
 * swift scripts/migracion/pdf-a-texto.swift datos/facturas datos/facturas-texto
 */
import { writeFileSync } from "node:fs";
import { type Mes, mesDe } from "../../src/domain/fechas";
import { armar } from "./armar";
import { conciliablesDeCarga, conciliar } from "./conciliar";
import { filasDeCarga, type PersonaExistente, TABLAS } from "./filas";
import { interpretar, leerArca, leerSolapas } from "./leer";
import { cierres, leerConciliables, reporteMarkdown } from "./reporte";
import { claveSecreta, Rest } from "./supabase";

/** Facu (facundoscuderi00@gmail.com): el dueño de todo lo migrado. */
const OWNER = "3520fc22-63a2-4fdf-9904-2d5d783479fa";
const REPORTE = "docs/migracion-finanzas.md";

const [comando = "armar", ...resto] = process.argv.slice(2);
const opcion = (nombre: string): string | undefined => {
  const i = resto.indexOf(`--${nombre}`);
  return i === -1 ? undefined : resto[i + 1];
};
const hoy = new Date().toISOString().slice(0, 10);
const fecha = opcion("fecha") ?? hoy;
const hasta = (opcion("hasta") ?? mesDe(hoy)) as Mes;
const carpeta = opcion("datos") ?? "datos/sheet";
const facturas = opcion("facturas") ?? "datos/facturas-texto";

const cargaDeLaHoja = () =>
  armar(interpretar(leerSolapas(carpeta), leerArca(facturas)), { hasta, fechaMigracion: fecha });

const resumen = (filas: ReturnType<typeof conciliar>, carga: ReturnType<typeof armar>) => {
  const cs = cierres(filas, carga);
  const abiertos = cs.filter((x) => x.sinExplicarGasto !== 0n || x.sinExplicarIngreso !== 0n);
  console.log(`Meses que cierran: ${cs.length - abiertos.length} de ${cs.length}.`);
  for (const x of abiertos) {
    console.log(
      `  ${x.mes}: gasto sin explicar ${x.sinExplicarGasto}, ingreso ${x.sinExplicarIngreso} (centavos)`,
    );
  }
  return abiertos.length;
};

async function main(): Promise<number> {
  switch (comando) {
    case "armar": {
      const carga = cargaDeLaHoja();
      console.log(
        `Hasta ${hasta}: ${carga.personas.length} personas, ${carga.fijos.length} fijos, ` +
          `${carga.planes.length} planes, ${carga.movimientos.length} movimientos, ` +
          `${carga.clientes.length} clientes, ${carga.facturas.length} facturas, ` +
          `${carga.pagos.length} pagos. ${carga.avisos.length} avisos.`,
      );
      return resumen(conciliar(conciliablesDeCarga(carga), carga.totales, hasta), carga) ? 1 : 0;
    }
    case "cargar": {
      const carga = cargaDeLaHoja();
      const rest = new Rest(claveSecreta(), OWNER);
      const personas = await rest.leer<PersonaExistente>(
        "personas",
        "select=id,nombre,boton_rapido,origen&borrada_at=is.null",
      );
      const manuales = await rest.leer<{ tipo: string; numero: number }>(
        "facturas",
        "select=tipo,numero&origen=neq.sheet",
      );
      const filas = filasDeCarga(carga, { owner: OWNER, personas });
      const choques = filas.facturas.filter((f) =>
        manuales.some((m) => m.tipo === f.tipo && m.numero === f.numero),
      );
      if (choques.length > 0) {
        throw new Error(
          `Hay facturas cargadas a mano con los números ${choques.map((f) => `${f.tipo} ${f.numero}`).join(", ")}, ` +
            "que también vienen de ARCA. Resolvelo antes de cargar.",
        );
      }
      const borradas = await rest.cargar(filas);
      for (const t of TABLAS) {
        console.log(`${t}: ${filas[t].length} cargadas, ${borradas[t]} viejas borradas`);
      }
      return 0;
    }
    case "reporte": {
      const carga = cargaDeLaHoja();
      const rest = new Rest(claveSecreta(), OWNER);
      const filas = conciliar(await leerConciliables(rest), carga.totales, hasta);
      const conteos: Record<string, number> = {};
      for (const t of TABLAS) conteos[t] = (await rest.idsMigrados(t)).length;
      writeFileSync(REPORTE, reporteMarkdown({ fecha, hasta, filas, carga, conteos }));
      console.log(`Escribí ${REPORTE}.`);
      return resumen(filas, carga) ? 1 : 0;
    }
    case "borrar": {
      const r = await new Rest(claveSecreta(), OWNER).borrarTodo();
      for (const [t, n] of Object.entries(r)) console.log(`${t}: ${n} borradas`);
      return 0;
    }
    default:
      console.error(`Comando desconocido: ${comando}. Usá armar, cargar, reporte o borrar.`);
      return 2;
  }
}

process.exitCode = await main();
