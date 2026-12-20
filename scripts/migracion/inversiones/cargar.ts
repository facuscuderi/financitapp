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
 * nexo, binance o sheet y los plazos fijos de Nexo; lo que cargues a mano (origen manual) no se toca.
 *
 * Conciliación con el devengo diario de Nexo (cron del Worker, `worker/nexo/`): el cron estima los intereses de
 * cada día con `origen_ref` `devengo:…`. Al cargar un CSV de Nexo, los estimados de los días que el CSV ya trae
 * se borran: queda lo que pagó Nexo de verdad, y el cron sigue desde el último día del CSV.
 */
import { ACTIVOS, PLATAFORMAS } from "./catalogo";
import { DATOS_POR_DEFECTO, leerExports } from "./entrada";
import type { PlazoNuevo } from "./plazos";
import { actualizar, borrar, insertar, OWNER_ID, seleccionar } from "./supabase";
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

function filaDePlazo(
  p: PlazoNuevo,
  plataformas: Map<string, string>,
  activos: Map<string, string>,
) {
  const id = (mapa: Map<string, string>, clave: string) => {
    const v = mapa.get(clave);
    if (!v) throw new Error(`Sin id para ${clave}`);
    return v;
  };
  return {
    owner_id: OWNER_ID,
    plataforma_id: id(plataformas, p.plataforma),
    activo_id: id(activos, p.activo),
    cantidad: p.cantidad,
    desde: p.desde,
    hasta: p.hasta,
    tasa: p.tasa,
    paga_en_id: p.pagaEn ? id(activos, p.pagaEn) : null,
    origen: p.origen,
    origen_ref: p.origenRef,
    nota: p.nota,
  };
}

interface Cargada {
  id: string;
  plataforma_id: string;
  activo_id: string | null;
  tipo: string;
  origen_ref: string | null;
  parte_de: string | null;
}

/**
 * En cripto, comprar BTC es también vender USDT: las dos patas salen del mismo movimiento del export
 * (`NXT…:compra` y `NXT…:venta`, `68254734120:BTC` y `68254734120:USDT`). La pata en USDT queda como
 * parte de la otra (`parte_de`), así la pantalla las muestra y edita juntas.
 */
function paresDePartes(filas: readonly Cargada[], usdt: string): [string, string][] {
  const prefijo = (r: string | null) => (r?.includes(":") ? r.replace(/:[^:]*$/, "") : null);
  const pares: [string, string][] = [];
  const grupos = new Map<string, Cargada[]>();
  for (const f of filas) {
    const p = prefijo(f.origen_ref);
    if (!p || (f.tipo !== "compra" && f.tipo !== "venta")) continue;
    const k = `${f.plataforma_id} ${p}`;
    grupos.set(k, [...(grupos.get(k) ?? []), f]);
  }
  for (const g of grupos.values()) {
    const parte = g.filter((f) => f.activo_id === usdt);
    const principal = g.filter((f) => f.activo_id !== usdt);
    const [a] = parte;
    const [b] = principal;
    if (parte.length === 1 && principal.length === 1 && a && b && a.tipo !== b.tipo && !a.parte_de)
      pares.push([a.id, b.id]);
  }
  return pares;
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
    const m = await borrar(`plazos_fijos?owner_id=eq.${OWNER_ID}&origen=eq.nexo`);
    console.log(`Borradas ${n} operaciones y ${m} plazos fijos migrados (lo manual queda).`);
    return;
  }

  console.log(`Exports de ${datos}`);
  const { ops, avisos, omitidasNexo, plazos } = await leerExports(datos);
  for (const a of avisos) console.log(`  aviso: ${a}`);
  console.log(`${ops.length} operaciones:\n${resumen(ops)}`);
  console.log(`  Nexo sin cargar (no cambian la tenencia): ${JSON.stringify(omitidasNexo)}`);
  for (const p of plazos) {
    const tasa = p.tasa ? ` al ${Number(p.tasa) * 100} %` : "";
    console.log(
      `  plazo fijo: ${p.cantidad} ${p.activo} del ${p.desde} al ${p.hasta}${tasa}, paga en ${p.pagaEn ?? "?"}`,
    );
  }
  if (args.includes("--seco")) return;

  const activos = await idsDeActivos();
  const plataformas = await idsDePlataformas();
  const filas = ops.map((o) => fila(o, plataformas, activos));
  const cargadas = await insertar<Cargada>("operaciones", filas, "owner_id,origen,origen_ref");
  const usdt = activos.get("USDT");
  const pares = usdt ? paresDePartes(cargadas, usdt) : [];
  for (const [parte, principal] of pares)
    await actualizar(`operaciones?id=eq.${parte}`, { parte_de: principal });
  if (pares.length) console.log(`Enlazadas ${pares.length} patas en USDT con su compra o venta.`);
  const hastaCsv =
    ops
      .filter((o) => o.plataforma === "Nexo" && o.tipo === "interes")
      .map((o) => o.fecha)
      .sort()
      .at(-1) ?? "";
  if (hastaCsv) {
    const n = await borrar(
      `operaciones?owner_id=eq.${OWNER_ID}&origen=eq.nexo&origen_ref=like.devengo:*&fecha=lte.${hastaCsv}`,
    );
    if (n)
      console.log(`Conciliado con el CSV: ${n} intereses estimados de Nexo hasta el ${hastaCsv}.`);
  }
  const filasDePlazos = plazos.map((p) => filaDePlazo(p, plataformas, activos));
  await insertar("plazos_fijos", filasDePlazos, "owner_id,origen,origen_ref");
  console.log(
    `Cargadas ${cargadas.length} operaciones y ${filasDePlazos.length} plazos fijos (${activos.size} activos, ${plataformas.size} plataformas).`,
  );
}

main().catch((e: unknown) => {
  console.error(e);
  process.exit(1);
});
