/**
 * Cron de Mercado Pago (cada 10 minutos): trae los pagos de los últimos días y decide cada uno una sola vez
 * (`pagos.ts`). Un fijo toma el importe de su factura; lo demás va a «A confirmar».
 *
 * Las transferencias a otros bancos no están en la API de pagos: salen del Reporte de Liquidaciones, que Mercado
 * Pago arma en unos minutos. Se pide dos veces por día en una pasada y se lee en otra (el pedido queda en KV).
 * Ese reporte trae también el saldo, que va a la cuenta «Mercado Pago» de Cuentas.
 */
import { type Fila, selectDe } from "../../src/data/tablas";
import { type Fecha, type Mes, sumarDias } from "../../src/domain";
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
  type Cargado,
  type Contexto,
  decidir,
  leerPago,
  leerReporte,
  leerSaldo,
  limpiarApodo,
  movimientoDe,
  nombreAprendido,
  type PagoApi,
  type Regla,
  type Salida,
} from "./pagos";

/** Lo anterior ya estaba cargado a mano. */
const DESDE: Fecha = "2026-12-21";
/** Cuántos días para atrás se miran: un pago puede tardar en aprobarse. */
const DIAS = 7;
const CLAVE_REPORTE = "mp:reporte";
const HORA = 3_600_000;
/** Dos por día, a las 3 y a las 15 de Argentina: los rendimientos entran entre la 1 y las 2 y media. */
const CADA_REPORTE = 12 * HORA;
const PRIMER_REPORTE_UTC = 6 * HORA;
/** Un reporte que no llegó en este tiempo se vuelve a pedir (suele tardar 6 minutos, pero llegó a tardar 45). */
const ESPERA_REPORTE = 2 * HORA;

interface PedidoDeReporte {
  readonly pedido: string;
  readonly listo: boolean;
  /** Desde cuándo es: así no se confunde con uno que pidas vos a mano. */
  readonly desde: string;
  /** Los reportes que ya existían al pedirlo: el nuevo es el que no está acá. */
  readonly previos: readonly string[];
}

type Llamar = <T>(ruta: string, init?: RequestInit) => Promise<T>;

function llamador(token: string): Llamar {
  return async <T>(ruta: string, init?: RequestInit) => {
    const res = await fetch(`https://api.mercadopago.com${ruta}`, {
      ...init,
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      signal: AbortSignal.timeout(20_000),
    });
    // sin el cuerpo: puede traer datos de la cuenta y esto va a los logs
    if (!res.ok) throw new Error(`Mercado Pago ${ruta.split("?")[0]}: HTTP ${res.status}`);
    const tipo = res.headers.get("content-type") ?? "";
    return (tipo.includes("json") ? await res.json() : await res.text()) as T;
  };
}

async function pagosRecientes(mp: Llamar, yo: string): Promise<Salida[]> {
  const LIMITE = 50;
  const out: Salida[] = [];
  for (let desde = 0; ; desde += LIMITE) {
    const pagina = await mp<{ paging: { total: number }; results: PagoApi[] }>(
      `/v1/payments/search?sort=date_created&criteria=desc&range=date_created&begin_date=NOW-${DIAS}DAYS&end_date=NOW&limit=${LIMITE}&offset=${desde}`,
    );
    for (const p of pagina.results) {
      const s = leerPago(p, yo);
      if (s) out.push(s);
    }
    if (desde + LIMITE >= pagina.paging.total || pagina.results.length === 0) return out;
  }
}

interface Reporte {
  readonly salidas: Salida[];
  /** El saldo del día en que se pidió. */
  readonly saldo: { readonly fecha: Fecha; readonly monto: string } | null;
  readonly cerrar: () => Promise<void>;
}

/** La última hora de pedido (3 o 15 h de Argentina) que ya pasó. */
const ultimoTurno = (ahora: Date) =>
  Math.floor((ahora.getTime() - PRIMER_REPORTE_UTC) / CADA_REPORTE) * CADA_REPORTE +
  PRIMER_REPORTE_UTC;

/** El reporte nuevo, si ya está para leer; si no, lo pide cuando toca. */
async function reporteNuevo(mp: Llamar, kv: KVNamespace, ahora: Date): Promise<Reporte | null> {
  const estado = await kv.get<PedidoDeReporte>(CLAVE_REPORTE, "json");
  if (estado?.listo && Date.parse(estado.pedido) >= ultimoTurno(ahora)) return null;

  const { results } = await mp<{
    results: { file_name: string | null; begin_date: string }[];
  }>("/v1/account/release_report/search?limit=50");

  if (estado && !estado.listo) {
    const nuevo = results.find(
      (r) => r.file_name && r.begin_date === estado.desde && !estado.previos.includes(r.file_name),
    )?.file_name;
    if (nuevo) {
      const csv = await mp<string>(`/v1/account/release_report/${encodeURIComponent(nuevo)}`);
      const monto = leerSaldo(csv);
      return {
        salidas: leerReporte(csv),
        saldo: monto === null ? null : { fecha: fechaAR(new Date(estado.pedido)), monto },
        // recién cuando sus transferencias y el saldo quedaron guardados
        cerrar: () => kv.put(CLAVE_REPORTE, JSON.stringify({ ...estado, listo: true })),
      };
    }
    if (ahora.getTime() - Date.parse(estado.pedido) < ESPERA_REPORTE) return null;
  }

  const desde = `${sumarDias(fechaAR(ahora), -DIAS)}T03:00:00Z`;
  await mp("/v1/account/release_report", {
    method: "POST",
    body: JSON.stringify({
      begin_date: desde,
      end_date: `${ahora.toISOString().slice(0, 19)}Z`,
    }),
  });
  const pedido: PedidoDeReporte = {
    pedido: ahora.toISOString(),
    listo: false,
    desde,
    previos: results.flatMap((r) => (r.file_name ? [r.file_name] : [])),
  };
  await kv.put(CLAVE_REPORTE, JSON.stringify(pedido));
  return null;
}

/** Pone el saldo en la cuenta «Mercado Pago» en pesos, si la tenés. Uno por día: pisa el que haya. */
async function guardarSaldo(
  cfg: ConfigSupabase,
  dueno: string,
  saldo: NonNullable<Reporte["saldo"]>,
): Promise<boolean> {
  const [cuenta] = await seleccionar<{ id: string }>(
    cfg,
    `cuentas?select=id&owner_id=eq.${dueno}&nombre=ilike.mercado%20pago&moneda=eq.ARS&borrada_at=is.null&order=orden&limit=1`,
  );
  if (!cuenta) return false;
  await upsert(
    cfg,
    "saldos",
    [{ owner_id: dueno, cuenta_id: cuenta.id, ...saldo }],
    "cuenta_id,fecha",
  );
  return true;
}

interface Visto {
  id: string;
  clave: string;
  resultado: string;
  fijo_id: string | null;
  mes: Mes | null;
  repetido_de: string | null;
}

/** El último nombre que le diste a cada destinatario: sale del movimiento o plan que dejó su pago anterior. */
async function nombresAprendidos(
  cfg: ConfigSupabase,
  dueno: string,
  vistos: readonly Visto[],
): Promise<Map<string, string>> {
  const claves = new Map(vistos.map((v) => [v.id, v.clave]));
  const pedir = (tabla: string, fecha: string) =>
    seleccionarTodo<{ origen_ref: string; descripcion: string }>(
      cfg,
      `${tabla}?select=origen_ref,descripcion&owner_id=eq.${dueno}&origen=eq.mercado_pago&order=${fecha},id`,
    );
  const filas = await Promise.all([
    pedir("planes_de_cuotas", "fecha_compra"),
    pedir("movimientos", "fecha"),
  ]);
  const out = new Map<string, string>();
  for (const f of filas.flat()) {
    const clave = claves.get(f.origen_ref);
    if (clave) out.set(clave, nombreAprendido(f.descripcion));
  }
  return out;
}

export async function mercadoPago(env: Env, ahora = new Date()): Promise<Resultado> {
  const cfg = configSupabase(env);
  const token = env.MP_ACCESS_TOKEN;
  if (!cfg || !token)
    return {
      ok: [],
      fallas: ["sin MP_ACCESS_TOKEN o SUPABASE_SECRET_KEY: no se lee Mercado Pago"],
    };
  const dueno = env.DUENO_ID;
  const mp = llamador(token);
  const fallas: string[] = [];

  const yo = String((await mp<{ id: number }>("/users/me")).id);
  const [pagos, reporte] = await Promise.all([
    pagosRecientes(mp, yo),
    // si falla el reporte, los pagos entran igual
    reporteNuevo(mp, env.PRECIOS, ahora).catch((e: unknown) => {
      fallas.push(`reporte: ${e instanceof Error ? e.message : String(e)}`);
      return null;
    }),
  ]);
  const ok: string[] = [];
  if (reporte?.saldo && (await guardarSaldo(cfg, dueno, reporte.saldo)))
    ok.push("mercado pago: saldo al día");
  const vistos = await seleccionarTodo<Visto>(
    cfg,
    `pagos_mp?select=id,clave,resultado,fijo_id,mes,repetido_de&owner_id=eq.${dueno}&order=id`,
  );
  const yaVistos = new Set(vistos.map((v) => v.id));
  const nuevas = [...pagos, ...(reporte?.salidas ?? [])]
    .filter((s) => s.fecha >= DESDE && !yaVistos.has(s.id))
    .sort((a, b) => `${a.fecha} ${a.hora}`.localeCompare(`${b.fecha} ${b.hora}`));
  if (nuevas.length === 0) {
    await reporte?.cerrar();
    return { ok: [...ok, "mercado pago: nada nuevo"], fallas };
  }

  const primera = sumarDias(nuevas[0]?.fecha ?? DESDE, -1);
  const mio = `owner_id=eq.${dueno}`;
  const [reglas, fijos, montos, medios, cierres, movs, planes, nombres] = await Promise.all([
    seleccionar<Regla>(cfg, `mp_reglas?select=clave,nombre,fijo_id,actualiza_monto,ignorar&${mio}`),
    seleccionar<Fila<"fijos">>(cfg, `fijos?select=${selectDe("fijos")}&${mio}&tipo=eq.gasto`),
    seleccionarTodo<Fila<"fijo_montos">>(
      cfg,
      `fijo_montos?select=${selectDe("fijo_montos")}&${mio}&order=id`,
    ),
    seleccionar<Fila<"medios_de_pago">>(
      cfg,
      `medios_de_pago?select=${selectDe("medios_de_pago")}&${mio}`,
    ),
    seleccionar<Fila<"cierres_de_tarjeta">>(
      cfg,
      `cierres_de_tarjeta?select=${selectDe("cierres_de_tarjeta")}&${mio}`,
    ),
    seleccionarTodo<Cargado>(
      cfg,
      `movimientos?select=id,fecha,monto::text,moneda&${mio}&tipo=eq.gasto&pagado_por=is.null&origen=in.(manual,apple_pay)&fecha=gte.${primera}&order=id`,
    ),
    seleccionarTodo<Cargado>(
      cfg,
      `planes_de_cuotas?select=id,fecha:fecha_compra,monto:total::text,moneda&${mio}&pagado_por=is.null&origen=in.(manual,apple_pay)&fecha_compra=gte.${primera}&order=id`,
    ),
    nombresAprendidos(cfg, dueno, vistos),
  ]);

  const usados = new Set(vistos.map((v) => v.repetido_de));
  let cargados = [...movs, ...planes].filter((c) => !usados.has(c.id));
  const fijosPagos = new Set(
    vistos.filter((v) => v.resultado === "fijo").map((v) => `${v.fijo_id}|${v.mes}`),
  );
  const cuenta = { a_confirmar: 0, fijo: 0, repetido: 0, ignorado: 0 };

  for (const s of nuevas) {
    const ctx: Contexto = { reglas, fijos, montos, cargados, fijosPagos };
    const d = decidir(s, ctx);
    if (d.que === "fijo") {
      if (d.monto) {
        const fila = { fijo_id: d.fijo.id, mes: d.mes, ...d.monto };
        await upsert(
          cfg,
          "fijo_montos",
          [{ ...fila, owner_id: dueno }],
          "fijo_id,mes,solo_ese_mes",
        );
      }
      fijosPagos.add(`${d.fijo.id}|${d.mes}`);
    } else if (d.que === "repetido") {
      cargados = cargados.filter((c) => c.id !== d.de);
    } else if (d.que === "a_confirmar") {
      const nombre =
        d.nombre ?? nombres.get(s.claves[0]) ?? s.nombre ?? (await nombreDeTransferencia(mp, s));
      await insertarNuevas(
        cfg,
        "movimientos",
        [movimientoDe(s, nombre, d.nota, { medios, cierres }, dueno)],
        "owner_id,origen,origen_ref",
      );
    }
    // al final: si algo de lo anterior falla, la próxima pasada lo vuelve a intentar sin duplicar
    await insertarNuevas(
      cfg,
      "pagos_mp",
      [
        {
          owner_id: dueno,
          id: s.id,
          fecha: s.fecha,
          monto: s.monto,
          moneda: s.moneda,
          clave: s.claves[0],
          resultado: d.que,
          fijo_id: d.que === "fijo" ? d.fijo.id : null,
          mes: d.que === "fijo" ? d.mes : null,
          repetido_de: d.que === "repetido" ? d.de : null,
        },
      ],
      "owner_id,id",
    );
    cuenta[d.que] += 1;
  }
  await reporte?.cerrar();
  return {
    ok: [
      ...ok,
      `mercado pago: ${cuenta.a_confirmar} a confirmar, ${cuenta.fijo} fijos, ${cuenta.repetido} repetidos, ${cuenta.ignorado} ignorados`,
    ],
    fallas,
  };
}

/** «Transferencia a Esteban Lupe» si es una cuenta de Mercado Pago; si no, «Transferencia a otro banco». */
async function nombreDeTransferencia(mp: Llamar, s: Salida): Promise<string> {
  const usuario = s.claves.find((c) => c.startsWith("usuario:"))?.slice("usuario:".length);
  if (!usuario) return "Transferencia a otro banco";
  const cuenta = await mp<{ nickname?: string }>(`/users/${usuario}`).catch(() => null);
  const apodo = limpiarApodo(cuenta?.nickname);
  return apodo ? `Transferencia a ${apodo}` : "Transferencia de Mercado Pago";
}
