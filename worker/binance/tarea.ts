/**
 * Cron de Binance (cada media hora): lee órdenes, conversiones, depósitos, rendimientos y saldos, carga lo que falta
 * (`plan.ts`) y compara lo que hay en Binance con lo que da la app.
 *
 * Binance no atiende al Worker (403), así que todo pasa por el puente `supabase/functions/binance`, que corre en São
 * Paulo y tiene la key. El Worker nunca la ve.
 */
import { CRIPTO_DEL_MERCADO } from "../../src/app/cripto";
import { Acumulador, type Op, ordenar } from "../../src/app/inversiones";
import { selectDe } from "../../src/data/tablas";
import { type Cantidad, type Fecha, sumarDias } from "../../src/domain";
import { leer as leerCache } from "../precios/cache";
import type { Resultado } from "../precios/tareas";
import { fechaAR } from "../precios/util";
import {
  type ConfigSupabase,
  configSupabase,
  insertarNuevas,
  seleccionar,
  seleccionarTodo,
  upsert,
} from "../supabase";
import {
  type Conversion,
  conciliar,
  DESDE,
  type Deposito,
  DOLARES,
  type Leido,
  type Nueva,
  planear,
  type Rendimiento,
  type Retiro,
  type Saldos,
  saldoReal,
  type Trade,
  textoDeDiferencia,
} from "./plan";

/** En prueba no toca la base: deja en KV (`binance:prueba`) lo que cargaría, para que Facu lo mire antes. */
const EN_PRUEBA = true;

const DIA = 86_400_000;
/** Las historias de Binance se piden de a 30 días: se miran dos tramos, por si el cron estuvo un tiempo sin correr. */
const TRAMO = 30 * DIA;
const PAGINA = 100;
const CLAVE_VISTAS = "binance:vistas";
const CLAVE_PRUEBA = "binance:prueba";

interface Consulta {
  readonly ruta: string;
  readonly params?: Record<string, string>;
}
type Respuesta = { status: number; cuerpo: string };

/** Los ids de Binance no entran en un `number` (940708407462087200): se leen como texto. */
export const leerJson = (cuerpo: string): unknown =>
  JSON.parse(cuerpo.replace(/([:[,]\s*)(\d{16,})(?=\s*[,}\]])/g, '$1"$2"'));

async function puente(cfg: ConfigSupabase, consultas: readonly Consulta[]): Promise<Respuesta[]> {
  const res = await fetch(`${cfg.url}/functions/v1/binance`, {
    method: "POST",
    headers: { apikey: cfg.clave, "content-type": "application/json", "x-region": "sa-east-1" },
    body: JSON.stringify({ consultas }),
    signal: AbortSignal.timeout(100_000),
  });
  if (res.status === 503) throw new Error("falta la key de Binance en Supabase");
  if (!res.ok) throw new Error(`el puente con Binance respondió HTTP ${res.status}`);
  return ((await res.json()) as { respuestas: Respuesta[] }).respuestas;
}

/** El motivo que da Binance, sin el resto del cuerpo (puede traer datos de la cuenta y esto va a los logs). */
function motivo(r: Respuesta): string {
  try {
    const { code, msg } = JSON.parse(r.cuerpo) as { code?: number; msg?: string };
    if (code !== undefined) return `${code} ${msg ?? ""}`.trim();
  } catch {
    // no es JSON: alcanza con el código HTTP
  }
  return `HTTP ${r.status}`;
}

/** Lo que cada permiso de más dejaría hacer: la key tiene que ser solo de lectura. */
const PERMISOS_DE_MAS = [
  "enableWithdrawals",
  "enableInternalTransfer",
  "permitsUniversalTransfer",
  "enableSpotAndMarginTrading",
  "enableMargin",
  "enableFutures",
  "enableVanillaOptions",
  "enablePortfolioMarginTrading",
  "enableFixApiTrade",
];

interface PorPaginas<T> {
  readonly total: number;
  readonly rows: T[];
}

interface Lectura {
  readonly leido: Leido;
  /** Null si no se pudo leer alguna de las cuatro billeteras: sin todas, el saldo no se compara. */
  readonly saldo: Map<string, Cantidad> | null;
  readonly fallas: string[];
  readonly deMas: string[];
}

async function leerBinance(
  cfg: ConfigSupabase,
  ahora: Date,
  conocidos: readonly string[],
): Promise<Lectura> {
  const fallas: string[] = [];
  const fin = ahora.getTime();
  const tramos = [1, 0].map((i) => ({
    startTime: String(fin - (i + 1) * TRAMO + 1),
    endTime: String(fin - i * TRAMO),
  }));
  const desde = tramos[0]?.startTime ?? "";
  const paginada = { current: "1", size: String(PAGINA) };
  const R = "/sapi/v1/simple-earn";
  const fijas: Consulta[] = [
    // las abiertas antes que los trades: una que se cierra en el medio espera a la próxima pasada
    { ruta: "/api/v3/openOrders" },
    { ruta: "/sapi/v1/account/apiRestrictions" },
    { ruta: "/api/v3/account", params: { omitZeroBalances: "true" } },
    { ruta: "/sapi/v1/asset/get-funding-asset" },
    { ruta: `${R}/flexible/position`, params: paginada },
    { ruta: `${R}/locked/position`, params: paginada },
    { ruta: "/sapi/v1/capital/deposit/hisrec", params: { startTime: desde } },
    { ruta: "/sapi/v1/capital/withdraw/history", params: { startTime: desde } },
  ];
  const historias: Consulta[] = tramos.flatMap((t) => [
    { ruta: "/sapi/v1/convert/tradeFlow", params: { ...t, limit: "1000" } },
    { ruta: `${R}/flexible/history/rewardsRecord`, params: { ...t, ...paginada, type: "ALL" } },
    { ruta: `${R}/locked/history/rewardsRecord`, params: { ...t, ...paginada } },
  ]);
  const respuestas = await puente(cfg, [...fijas, ...historias]);

  const valor = <T>(i: number, que: string): T | null => {
    const r = respuestas[i];
    if (r?.status === 200) return leerJson(r.cuerpo) as T;
    fallas.push(`${que}: ${r ? motivo(r) : "sin respuesta"}`);
    return null;
  };

  const abiertas = valor<{ orderId: number | string }[]>(0, "órdenes abiertas");
  const permisos = valor<Record<string, unknown>>(1, "permisos de la key");
  const cuenta = valor<Saldos["cuenta"]>(2, "saldo spot");
  const fondos = valor<Saldos["fondos"]>(3, "saldo de fondos");
  const flexible = valor<Saldos["flexible"]>(4, "Simple Earn flexible");
  const fijo = valor<Saldos["fijo"]>(5, "Simple Earn fijo");
  const depositos = valor<Deposito[]>(6, "depósitos") ?? [];
  const retiros = valor<Retiro[]>(7, "retiros") ?? [];
  const conversiones: Conversion[] = [];
  const rendimientos: Rendimiento[] = [];
  /** Las páginas que siguen a la primera de cada historia de rendimientos. */
  const masPaginas: Consulta[] = [];
  let enteros = true;
  tramos.forEach((_, i) => {
    const b = fijas.length + i * 3;
    const c = valor<{ list?: Conversion[]; moreData?: boolean }>(b, "conversiones");
    if (c?.moreData) fallas.push("conversiones: hay más de una página");
    conversiones.push(...(c?.list ?? []));
    for (const [j, que] of ["rendimientos del flexible", "rendimientos del fijo"].entries()) {
      const p = valor<PorPaginas<Rendimiento>>(b + 1 + j, que);
      if (!p) enteros = false;
      rendimientos.push(...(p?.rows ?? []));
      const { ruta, params } = historias[i * 3 + 1 + j] as Consulta;
      for (let n = 2; n <= Math.ceil(Number(p?.total ?? 0) / PAGINA); n++)
        masPaginas.push({ ruta, params: { ...params, current: String(n) } });
    }
  });
  if (masPaginas.length)
    for (const r of await puente(cfg, masPaginas)) {
      if (r.status === 200)
        rendimientos.push(...(leerJson(r.cuerpo) as PorPaginas<Rendimiento>).rows);
      else {
        enteros = false;
        fallas.push(`rendimientos: ${motivo(r)}`);
      }
    }

  const saldo =
    cuenta && fondos && flexible && fijo ? saldoReal({ cuenta, fondos, flexible, fijo }) : null;

  // los trades se piden par por par: lo que tenés, lo que tuviste y las cripto conocidas, contra cada dólar estable
  const bases = new Set([...(saldo?.keys() ?? []), ...conocidos]);
  const pares = [...bases]
    .filter((b) => /^[A-Z0-9]+$/.test(b) && !(b.startsWith("LD") && bases.has(b.slice(2))))
    .flatMap((b) => Object.keys(DOLARES).flatMap((d) => (b === d ? [] : [`${b}${d}`])));
  const trades: Trade[] = [];
  if (abiertas) {
    const TANDA = 60;
    for (let i = 0; i < pares.length; i += TANDA) {
      const tanda = pares.slice(i, i + TANDA);
      const rs = await puente(
        cfg,
        tanda.map((symbol) => ({
          ruta: "/api/v3/myTrades",
          params: { symbol, startTime: desde, limit: "1000" },
        })),
      );
      rs.forEach((r, j) => {
        if (r.status === 200) trades.push(...(leerJson(r.cuerpo) as Trade[]));
        // -1121: ese par no existe en Binance
        else if (!motivo(r).startsWith("-1121")) fallas.push(`trades de ${tanda[j]}: ${motivo(r)}`);
      });
    }
  }
  return {
    leido: {
      trades,
      abiertas: new Set((abiertas ?? []).map((o) => String(o.orderId))),
      conversiones,
      depositos,
      retiros,
      rendimientos,
      // el primer día puede estar cortado por la hora: cuenta desde el siguiente
      rendimientosDesde: enteros ? sumarDias(fechaAR(new Date(Number(desde))), 1) : null,
    },
    saldo,
    fallas: [...new Set(fallas)],
    deMas: PERMISOS_DE_MAS.filter((p) => permisos?.[p] === true),
  };
}

export async function sincronizarBinance(
  env: Env,
  ahora = new Date(),
  enPrueba = EN_PRUEBA,
): Promise<Resultado> {
  const cfg = configSupabase(env);
  if (!cfg) return { ok: [], fallas: ["sin SUPABASE_SECRET_KEY: no se sincroniza Binance"] };
  const dueno = env.DUENO_ID;
  const estado = (avisos: string[], ok: boolean) =>
    enPrueba
      ? Promise.resolve()
      : upsert(
          cfg,
          "sincronizaciones",
          [
            {
              owner_id: dueno,
              origen: "binance",
              avisos,
              ...(ok ? { al_dia_at: ahora.toISOString() } : {}),
            },
          ],
          "owner_id,origen",
        );
  try {
    const r = await sincronizar(env, cfg, dueno, ahora, enPrueba);
    await estado(r.avisos, r.fallas.length === 0);
    return { ok: r.ok, fallas: [...r.fallas, ...r.avisos.map((a) => `aviso: ${a}`)] };
  } catch (e) {
    const falla = e instanceof Error ? e.message : String(e);
    await estado([`No se pudo leer Binance: ${falla}.`], false);
    return { ok: [], fallas: [`binance: ${falla}`] };
  }
}

async function sincronizar(
  env: Env,
  cfg: ConfigSupabase,
  dueno: string,
  ahora: Date,
  enPrueba: boolean,
): Promise<{ ok: string[]; fallas: string[]; avisos: string[] }> {
  const [plataformas, activos, vivo, guardadas] = await Promise.all([
    seleccionar<{ id: string; nombre: string }>(
      cfg,
      `plataformas?select=id,nombre&owner_id=eq.${dueno}&nombre=in.(Binance,Nexo)&borrada_at=is.null`,
    ),
    seleccionar<{ id: string; ticker: string; ids_proveedor: { coingecko?: string } }>(
      cfg,
      "activos?select=id,ticker,ids_proveedor&clase=in.(cripto,stable)",
    ),
    leerCache(env.PRECIOS, "cripto"),
    env.PRECIOS.get<string[]>(CLAVE_VISTAS, "json"),
  ]);
  const binance = plataformas.find((p) => p.nombre === "Binance")?.id;
  const nexo = plataformas.find((p) => p.nombre === "Nexo")?.id;
  if (!binance) throw new Error("no está la plataforma Binance");
  const vistas = new Set(guardadas ?? []);

  const ids = new Map(activos.map((a) => [a.ticker, a.id]));
  const tickers = new Map(activos.map((a) => [a.id, a.ticker]));
  const ops = await seleccionarTodo<Op>(
    cfg,
    `operaciones?select=${selectDe("operaciones")}&owner_id=eq.${dueno}&or=(plataforma_id.eq.${binance},plataforma_destino_id.eq.${binance})&order=fecha,id`,
  );
  const tenidos = ops.flatMap((o) => (o.activo_id ? [tickers.get(o.activo_id) ?? ""] : []));
  const { leido, saldo, fallas, deMas } = await leerBinance(cfg, ahora, [
    ...new Set([...tenidos.filter(Boolean), ...CRIPTO_DEL_MERCADO.map((c) => c.ticker)]),
  ]);

  // precio de cada día: el cierre guardado, y si todavía no está, el de ahora
  const conRendimiento = [...new Set(leido.rendimientos.map((r) => r.asset))].flatMap((t) =>
    ids.has(t) ? [ids.get(t) as string] : [],
  );
  const cierres = conRendimiento.length
    ? await seleccionarTodo<{ activo_id: string; fecha: Fecha; precio: string }>(
        cfg,
        `precios?select=activo_id,fecha,precio::text&activo_id=in.(${conRendimiento.join(",")})&fecha=gte.${sumarDias(DESDE, -1)}&order=activo_id,fecha`,
      )
    : [];
  const cierre = new Map(
    cierres.map((c) => [`${tickers.get(c.activo_id)}:${c.fecha}`, c.precio] as const),
  );
  const deAhora = (ticker: string): string | null => {
    if (ticker in DOLARES) return "1";
    const cg = activos.find((a) => a.ticker === ticker)?.ids_proveedor.coingecko;
    const usd = cg ? vivo?.datos[cg]?.usd : null;
    return usd ? String(usd) : null;
  };

  const plan = planear({
    leido,
    ahora,
    vistas,
    cargadas: ops.map((o) => ({
      ...o,
      ticker: o.activo_id ? (tickers.get(o.activo_id) ?? null) : null,
    })),
    precio: (t, f) =>
      t in DOLARES
        ? "1"
        : (cierre.get(`${t}:${f}`) ?? cierre.get(`${t}:${sumarDias(f, -1)}`) ?? deAhora(t)),
  });
  const avisos = [...plan.avisos];
  if (deMas.length)
    avisos.unshift(
      `La key de Binance tiene más permisos que leer (${deMas.join(", ")}): dejale solo «Habilitar lectura».`,
    );

  // una cripto que todavía no tenías entra al catálogo, si se sabe de dónde sacar su precio
  const faltan = [
    ...new Set(plan.nuevas.flatMap((n) => [n.ticker, ...(n.parte ? [n.parte.ticker] : [])])),
  ].filter((t) => !ids.has(t));
  const altas = CRIPTO_DEL_MERCADO.filter((c) => faltan.includes(c.ticker));
  for (const t of faltan)
    if (!altas.some((c) => c.ticker === t))
      avisos.push(`Compraste ${t} en Binance y no está en el catálogo: todavía no se cargó.`);
  if (altas.length && !enPrueba) {
    const creados = await insertarNuevas<{ id: string; ticker: string }>(
      cfg,
      "activos",
      altas.map((c) => ({
        ticker: c.ticker,
        nombre: c.nombre,
        clase: c.clase,
        moneda: "USD",
        ids_proveedor: { coingecko: c.coingecko },
      })),
      "ticker,clase",
    );
    for (const a of creados) ids.set(a.ticker, a.id);
  } else for (const c of altas) ids.set(c.ticker, `nuevo:${c.ticker}`);

  const cargables = plan.nuevas.filter(
    (n) =>
      ids.has(n.ticker) &&
      (!n.parte || ids.has(n.parte.ticker)) &&
      (n.tipo !== "transferencia" || nexo !== undefined),
  );
  const fila = (n: Omit<Nueva, "parte">, id: string, parteDe: string | null) => ({
    id,
    owner_id: dueno,
    plataforma_id: n.tipo === "transferencia" ? (nexo as string) : binance,
    plataforma_destino_id: n.tipo === "transferencia" ? binance : null,
    tipo: n.tipo,
    fecha: n.fecha,
    activo_id: ids.get(n.ticker) as string,
    cantidad: n.cantidad,
    monto: n.monto,
    moneda: n.moneda,
    comision: n.comision,
    origen: "binance",
    origen_ref: n.origen_ref,
    parte_de: parteDe,
    nota: n.nota,
  });
  // las dos puntas van en la misma escritura: o entran juntas o ninguna
  const filas = cargables.flatMap((n) => {
    const id = crypto.randomUUID();
    return [fila(n, id, null), ...(n.parte ? [fila(n.parte, crypto.randomUUID(), id)] : [])];
  });

  // lo que da la app con lo nuevo adentro, contra lo que hay de verdad
  let diferencias: string[] = [];
  let calculado = new Map<string, Cantidad>();
  if (saldo) {
    const acc = new Acumulador(new Set());
    const nuevas = filas.map((f) => ({
      ...f,
      cantidad_destino: null,
      tipo_cambio: null,
      medio_id: null,
      created_at: ahora.toISOString(),
    }));
    for (const o of ordenar([...ops, ...nuevas])) acc.sumar(o);
    const deId = new Map([...ids].map(([t, id]) => [id, t]));
    calculado = new Map(
      [...(acc.porPlataforma.get(binance)?.activos ?? [])].map(([id, c]) => [
        deId.get(id) ?? id,
        c,
      ]),
    );
    diferencias = conciliar(saldo, calculado, deAhora).map(textoDeDiferencia);
  }
  if (enPrueba) {
    await env.PRECIOS.put(
      CLAVE_PRUEBA,
      JSON.stringify({
        corrida: ahora.toISOString(),
        nuevas: cargables,
        yaCargadasDistintas: plan.diferencias,
        avisos,
        noCierra: diferencias,
        saldo: [...new Set([...(saldo?.keys() ?? []), ...calculado.keys()])].map((t) => ({
          ticker: t,
          real: String(saldo?.get(t) ?? 0n),
          calculado: String(calculado.get(t) ?? 0n),
        })),
        leido: {
          ...leido,
          abiertas: [...leido.abiertas],
          depositos: leido.depositos.map(({ id, amount, coin, status, insertTime }) => ({
            id,
            amount,
            coin,
            status,
            insertTime,
          })),
          retiros: leido.retiros.map(({ id, amount, transactionFee, coin, status, applyTime }) => ({
            id,
            amount,
            transactionFee,
            coin,
            status,
            applyTime,
          })),
        },
        fallas,
      }),
      { expirationTtl: 7 * 86_400 },
    );
    return { ok: [`binance (prueba): ${cargables.length} por cargar`], fallas, avisos };
  }

  const nuevas = await insertarNuevas<{ id: string }>(
    cfg,
    "operaciones",
    filas,
    "owner_id,origen,origen_ref",
  );
  if (cargables.length) {
    for (const n of cargables) vistas.add(n.origen_ref);
    await env.PRECIOS.put(CLAVE_VISTAS, JSON.stringify([...vistas]));
  }
  return {
    ok: [`binance: ${nuevas.length} operaciones nuevas al ${fechaAR(ahora)}`],
    fallas,
    avisos: [...avisos, ...diferencias],
  };
}
