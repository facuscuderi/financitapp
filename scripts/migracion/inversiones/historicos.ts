/**
 * Cierres diarios de cada activo desde su primera operación hasta ayer, en `precios` (la evolución de
 * Inversiones). El cron del Worker sigue desde hoy; esto completa lo de antes. Idempotente: pisa por
 * (activo, fecha).
 *
 *   - CEDEARs, acciones y bonos: Data912 `/historical/{cedears|stocks|bonds}/{TICKER}`, el cierre (`c`).
 *     Si Data912 no tiene el ticker (GLD), Yahoo `{TICKER}.BA`, el respaldo de `docs/data-providers.md`.
 *   - Cripto y stables: DefiLlama `/chart/coingecko:{id}`, en dólares (mismos ids que CoinGecko).
 *   - FCI: ArgentinaDatos `/finanzas/fci/{categoria}/{yyyy/mm/dd}`, el valor de 1 cuotaparte (vcp / 1000).
 *     El histórico por día viene salteado (hay días con 7 fondos de renta fija): quedan los que hay, y la
 *     evolución toma el último cierre conocido.
 *
 *   npx tsx scripts/migracion/inversiones/historicos.ts [--seco]
 */
import { insertar, seleccionar } from "./supabase";

const SECO = process.argv.includes("--seco");
const CATEGORIAS_FCI = ["mercadoDinero", "rentaFija", "rentaVariable", "rentaMixta", "otros"];

interface Activo {
  id: string;
  ticker: string;
  clase: string;
  moneda: string;
  ids_proveedor: Record<string, string>;
}
interface Cierre {
  fecha: string;
  precio: string;
}

const dia = (d: Date) => d.toISOString().slice(0, 10);
function sumarDias(f: string, n: number) {
  const d = new Date(`${f}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return dia(d);
}
/** Ayer en Argentina (UTC−3). */
const ayer = sumarDias(dia(new Date(Date.now() - 3 * 3600_000)), -1);

async function json<T>(url: string, intentos = 3): Promise<T> {
  for (let i = 0; ; i++) {
    const r = await fetch(url);
    if (r.ok) return (await r.json()) as T;
    if (i + 1 >= intentos || (r.status !== 429 && r.status < 500))
      throw new Error(`${url}: ${r.status}`);
    await new Promise((ok) => setTimeout(ok, 1500 * (i + 1)));
  }
}

/** Un decimal sin notación científica ni ceros de más. */
function decimal(n: number): string {
  return n.toFixed(10).replace(/\.?0+$/, "");
}

/** Corre la coma `n` lugares a la izquierda, sin pasar por float ("10789.645" → "10.789645"). */
function correrComa(v: string, n: number): string {
  const [e = "0", d = ""] = v.split(".");
  const ent = e.padStart(n + 1, "0");
  return `${ent.slice(0, -n)}.${ent.slice(-n)}${d}`.replace(/^0+(?=\d)/, "").replace(/\.?0+$/, "");
}

async function data912(a: Activo, desde: string): Promise<{ cierres: Cierre[]; fuente: string }> {
  const seg = { cedear: "cedears", accion: "stocks", bono: "bonds" }[a.clase];
  if (!seg) return { cierres: [], fuente: "data912" };
  const t = a.ids_proveedor.data912 ?? a.ticker;
  const filas = await json<{ date: string; c: number }[] | { Error: string }>(
    `https://data912.com/historical/${seg}/${encodeURIComponent(t)}`,
  );
  if (!Array.isArray(filas)) return { cierres: await yahoo(t, desde), fuente: "yahoo" };
  const cierres = filas
    .filter((f) => f.date >= desde && f.date <= ayer && f.c > 0)
    .map((f) => ({ fecha: f.date, precio: decimal(f.c) }));
  return { cierres, fuente: "data912" };
}

async function yahoo(t: string, desde: string): Promise<Cierre[]> {
  const p1 = Math.floor(Date.parse(`${desde}T00:00:00Z`) / 1000);
  const p2 = Math.floor(Date.now() / 1000);
  const r = await fetch(
    `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(t)}.BA?period1=${p1}&period2=${p2}&interval=1d`,
    { headers: { "user-agent": "Mozilla/5.0" } },
  );
  if (!r.ok) return [];
  const j = (await r.json()) as {
    chart: {
      result?: { timestamp: number[]; indicators: { quote: { close: (number | null)[] }[] } }[];
    };
  };
  const res = j.chart.result?.[0];
  if (!res) return [];
  const cierres = res.indicators.quote[0]?.close ?? [];
  return res.timestamp
    .map((ts, i) => ({ fecha: dia(new Date((ts - 3 * 3600) * 1000)), c: cierres[i] }))
    .filter((f): f is { fecha: string; c: number } => !!f.c && f.fecha >= desde && f.fecha <= ayer)
    .map((f) => ({ fecha: f.fecha, precio: decimal(f.c) }));
}

async function defillama(a: Activo, desde: string): Promise<Cierre[]> {
  const id = a.ids_proveedor.coingecko;
  if (!id) return [];
  const out = new Map<string, string>();
  for (let f = desde; f <= ayer; f = sumarDias(f, 300)) {
    const start = Math.floor(Date.parse(`${f}T23:00:00Z`) / 1000);
    const r = await json<{
      coins: Record<string, { prices: { timestamp: number; price: number }[] }>;
    }>(`https://coins.llama.fi/chart/coingecko:${id}?start=${start}&span=300&period=1d`);
    for (const p of r.coins[`coingecko:${id}`]?.prices ?? []) {
      const fecha = dia(new Date((p.timestamp - 3 * 3600) * 1000));
      if (fecha >= desde && fecha <= ayer) out.set(fecha, decimal(p.price));
    }
  }
  return [...out].map(([fecha, precio]) => ({ fecha, precio }));
}

/** Los FCI de una tanda: un pedido por día hábil y categoría, compartido entre fondos. */
async function fcis(
  activos: readonly { a: Activo; desde: string }[],
): Promise<Map<string, Cierre[]>> {
  const res = new Map<string, Cierre[]>();
  if (!activos.length) return res;
  const nombres = new Map(activos.map(({ a }) => [a.ids_proveedor.argentinadatos ?? "", a]));
  // en qué categoría está cada fondo, con el último valor
  const categorias = new Set<string>();
  for (const c of CATEGORIAS_FCI) {
    const ult = await json<{ fondo: string }[]>(
      `https://api.argentinadatos.com/v1/finanzas/fci/${c}/ultimo`,
    );
    if (ult.some((f) => nombres.has(f.fondo))) categorias.add(c);
  }
  const desde = activos.map((x) => x.desde).sort()[0] ?? ayer;
  const dias: string[] = [];
  for (let f = desde; f <= ayer; f = sumarDias(f, 1)) {
    const d = new Date(`${f}T12:00:00Z`).getUTCDay();
    if (d !== 0 && d !== 6) dias.push(f);
  }
  const tareas = dias.flatMap((f) => [...categorias].map((c) => ({ f, c })));
  let i = 0;
  async function trabajar() {
    while (i < tareas.length) {
      const t = tareas[i++];
      if (!t) return;
      const [y, m, d] = t.f.split("-");
      let filas: { fondo: string; fecha: string; vcp: number | null }[] = [];
      try {
        filas = await json(`https://api.argentinadatos.com/v1/finanzas/fci/${t.c}/${y}/${m}/${d}`);
      } catch {
        continue; // feriado o día sin publicar
      }
      for (const f of filas) {
        const a = nombres.get(f.fondo);
        if (!a || !f.vcp) continue;
        const desdeA = activos.find((x) => x.a.id === a.id)?.desde ?? ayer;
        if (t.f < desdeA) continue;
        const lista = res.get(a.id) ?? [];
        lista.push({ fecha: t.f, precio: correrComa(String(f.vcp), 3) });
        res.set(a.id, lista);
      }
    }
  }
  await Promise.all(Array.from({ length: 4 }, trabajar));
  return res;
}

async function main() {
  const activos = await seleccionar<Activo>("activos?select=id,ticker,clase,moneda,ids_proveedor");
  const ops = await seleccionar<{ activo_id: string; fecha: string }>(
    "operaciones?select=activo_id,fecha&activo_id=not.is.null&order=fecha",
  );
  const primera = new Map<string, string>();
  for (const o of ops) if (!primera.has(o.activo_id)) primera.set(o.activo_id, o.fecha);

  const conOps = activos
    .filter((a) => primera.has(a.id) && a.clase !== "caucion")
    .map((a) => ({ a, desde: primera.get(a.id) ?? ayer }));
  const filas: Record<string, unknown>[] = [];
  const agregar = (a: Activo, cierres: Cierre[], fuente: string) => {
    console.log(`${a.ticker.padEnd(9)} ${String(cierres.length).padStart(4)} cierres (${fuente})`);
    for (const c of cierres)
      filas.push({ activo_id: a.id, fecha: c.fecha, precio: c.precio, moneda: a.moneda, fuente });
  };

  for (const { a, desde } of conOps) {
    if (["cedear", "accion", "bono"].includes(a.clase)) {
      const { cierres, fuente } = await data912(a, desde);
      agregar(a, cierres, fuente);
    } else if (a.clase === "cripto" || a.clase === "stable")
      agregar(a, await defillama(a, desde), "defillama");
  }
  const fci = await fcis(conOps.filter((x) => x.a.clase === "fci"));
  for (const { a } of conOps.filter((x) => x.a.clase === "fci"))
    agregar(a, fci.get(a.id) ?? [], "argentinadatos");

  console.log(`\n${filas.length} cierres hasta ${ayer}${SECO ? " (seco: no se guarda)" : ""}`);
  if (!SECO) await insertar("precios", filas, "activo_id,fecha");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
