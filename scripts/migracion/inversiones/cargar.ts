/**
 * Carga la migración de inversiones en Supabase, como el usuario de Facu.
 *
 *   npx tsx scripts/migracion/inversiones/cargar.ts              importa y carga (idempotente)
 *   npx tsx scripts/migracion/inversiones/cargar.ts --seco       solo muestra qué cargaría
 *   npx tsx scripts/migracion/inversiones/cargar.ts borrar       borra todo lo migrado
 *   ... --datos <carpeta>                                        exports en otra carpeta
 *
 * Idempotente: cada operación es única por (dueño, origen, id externo) y una segunda corrida
 * actualiza en vez de duplicar. El catálogo de activos es global (lo comparten los workers de
 * precios) y se actualiza por (ticker, clase). `borrar` saca las operaciones con origen balanz,
 * nexo, binance o sheet; lo que cargues a mano (origen manual) no se toca.
 */
import { ACTIVOS, PLATAFORMAS } from "./catalogo";
import { DATOS_POR_DEFECTO, leerExports } from "./entrada";
import { borrar, insertar, OWNER_ID, seleccionar } from "./supabase";
import type { OperacionNueva } from "./tipos";

const ORIGENES = ["balanz", "nexo", "binance", "sheet"] as const;

const args = process.argv.slice(2);
const datos = args.includes("--datos")
  ? (args[args.indexOf("--datos") + 1] ?? "")
  : DATOS_POR_DEFECTO;

async function idsDePlataformas(): Promise<Map<string, string>> {
  const existentes = await seleccionar<{ id: string; nombre: string }>(
    `plataformas?select=id,nombre&owner_id=eq.${OWNER_ID}&borrada_at=is.null`,
  );
  const ids = new Map(existentes.map((p) => [p.nombre, p.id]));
  const faltan = PLATAFORMAS.filter((p) => !ids.has(p.nombre)).map((p) => ({
    owner_id: OWNER_ID,
    nombre: p.nombre,
    tipo: p.tipo,
    orden: PLATAFORMAS.indexOf(p),
  }));
  for (const p of await insertar<{ id: string; nombre: string }>("plataformas", faltan)) {
    ids.set(p.nombre, p.id);
  }
  return ids;
}

async function idsDeActivos(): Promise<Map<string, string>> {
  const filas = ACTIVOS.map((a) => ({ ...a }));
  const res = await insertar<{ id: string; ticker: string }>("activos", filas, "ticker,clase");
  return new Map(res.map((a) => [a.ticker, a.id]));
}

function fila(o: OperacionNueva, plataformas: Map<string, string>, activos: Map<string, string>) {
  const id = (mapa: Map<string, string>, clave: string) => {
    const v = mapa.get(clave);
    if (!v) throw new Error(`Sin id para ${clave}`);
    return v;
  };
  return {
    owner_id: OWNER_ID,
    plataforma_id: id(plataformas, o.plataforma),
    tipo: o.tipo,
    fecha: o.fecha,
    activo_id: o.activo ? id(activos, o.activo) : null,
    cantidad: o.cantidad,
    monto: o.monto,
    moneda: o.moneda,
    comision: o.comision,
    plataforma_destino_id: o.plataformaDestino ? id(plataformas, o.plataformaDestino) : null,
    cantidad_destino: o.cantidadDestino,
    origen: o.origen,
    origen_ref: o.origenRef,
    nota: o.nota,
  };
}

function resumen(ops: readonly OperacionNueva[]): string {
  const c = new Map<string, number>();
  for (const o of ops)
    c.set(`${o.plataforma} ${o.tipo}`, (c.get(`${o.plataforma} ${o.tipo}`) ?? 0) + 1);
  return [...c].map(([k, n]) => `  ${k}: ${n}`).join("\n");
}

async function main() {
  if (args[0] === "borrar") {
    const n = await borrar(`operaciones?owner_id=eq.${OWNER_ID}&origen=in.(${ORIGENES.join(",")})`);
    console.log(`Borradas ${n} operaciones migradas (las manuales quedan).`);
    return;
  }

  console.log(`Exports de ${datos}`);
  const { ops, avisos, omitidasNexo } = await leerExports(datos);
  for (const a of avisos) console.log(`  aviso: ${a}`);
  console.log(`${ops.length} operaciones:\n${resumen(ops)}`);
  console.log(`  Nexo sin cargar (no cambian la tenencia): ${JSON.stringify(omitidasNexo)}`);
  if (args.includes("--seco")) return;

  const activos = await idsDeActivos();
  const plataformas = await idsDePlataformas();
  const filas = ops.map((o) => fila(o, plataformas, activos));
  const cargadas = await insertar("operaciones", filas, "owner_id,origen,origen_ref");
  console.log(
    `Cargadas ${cargadas.length} operaciones (${activos.size} activos, ${plataformas.size} plataformas).`,
  );
}

main().catch((e: unknown) => {
  console.error(e);
  process.exit(1);
});
