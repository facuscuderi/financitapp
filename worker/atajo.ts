/**
 * Atajo de iOS: cuando pagás con Wallet, una automatización de Atajos («Transacción») manda el pago acá
 * y queda en «Confirmaciones» como un movimiento sin confirmar, con origen `apple_pay`.
 *
 *   POST /api/atajo
 *   Authorization: Bearer <ATAJO_TOKEN>
 *   { "comercio": "Coto", "monto": "$ 12.345,67", "tarjeta": "Visa Santander", "fecha": "2026-12-20T14:35:00-03:00" }
 *
 * - El monto llega como lo formatea el iPhone ("$ 12.345,67", "US$ 12,50", "1234.5") o como número.
 * - La tarjeta es el nombre que le puso Wallet; se busca entre tus medios de pago y, si no aparece, el
 *   movimiento queda sin medio para elegirlo al confirmar (con el nombre en la nota).
 * - El mismo pago mandado dos veces no se duplica: la clave es comercio, monto y fecha con minuto.
 * - `mes_impacto` sale del motor con el medio (el cierre de la tarjeta); al confirmar se recalcula.
 */
import { mesDeImpactoDe } from "../src/data/motor";
import { type Fila, selectDe } from "../src/data/tablas";
import { type ConfigSupabase, configSupabase, insertarNuevas, seleccionar } from "./supabase";

type Medio = Fila<"medios_de_pago">;
type Cierre = Fila<"cierres_de_tarjeta">;

const ZONA = "America/Argentina/Buenos_Aires";

export interface Monto {
  /** Decimal de máquina con dos decimales: "12345.67". */
  readonly monto: string;
  readonly moneda: "ARS" | "USD";
}

/**
 * Lee el importe como lo manda el iPhone. Con punto y coma, el último es el decimal. Con uno solo, es decimal
 * si lo siguen 1 o 2 dígitos ("12,5", "12.50"); con 3 es de miles ("1.234"). Devuelve null si no es un monto
 * mayor a cero.
 */
export function leerMonto(v: unknown): Monto | null {
  if (typeof v === "number") return Number.isFinite(v) && v > 0 ? leerMonto(v.toFixed(2)) : null;
  if (typeof v !== "string") return null;
  const s = v.trim();
  const moneda = /US\$|U\$S|USD|u\$s/i.test(s) ? "USD" : "ARS";
  if (s.includes("-")) return null;
  const num = s.replace(/[^\d.,]/g, "");
  if (!/\d/.test(num)) return null;
  const ultimo = Math.max(num.lastIndexOf("."), num.lastIndexOf(","));
  let entero = num;
  let frac = "";
  if (ultimo >= 0) {
    const cola = num.slice(ultimo + 1);
    const hayDos = num.includes(".") && num.includes(",");
    if (hayDos || (cola.length > 0 && cola.length <= 2)) {
      entero = num.slice(0, ultimo);
      frac = cola;
    }
  }
  const grupos = entero.split(/[.,]/);
  if (grupos.length > 1 && grupos.some((g, i) => (i === 0 ? g.length > 3 : g.length !== 3)))
    return null;
  entero = grupos.join("").replace(/^0+(?=\d)/, "") || "0";
  if (frac.length > 2 || /[.,]/.test(frac)) return null;
  const monto = `${entero}.${frac.padEnd(2, "0")}`;
  if (/^0\.00$/.test(monto)) return null;
  return { monto, moneda };
}

export interface Cuando {
  /** "AAAA-MM-DD" en Argentina. */
  readonly fecha: string;
  /** "HH:MM" en Argentina. */
  readonly hora: string;
}

function enArgentina(instante: Date): Cuando {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: ZONA,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(instante);
  const p = (t: string) => partes.find((x) => x.type === t)?.value ?? "";
  return { fecha: `${p("year")}-${p("month")}-${p("day")}`, hora: `${p("hour")}:${p("minute")}` };
}

/**
 * La fecha del pago: ISO 8601 con hora (el «Formatear fecha» de Atajos: "2026-12-20T14:35:00-03:00"). Sin zona,
 * se toma como hora argentina. Sin fecha, ahora. Devuelve null si no se entiende.
 */
export function leerFecha(v: unknown, ahora: Date): Cuando | null {
  if (v === undefined || v === null || v === "") return enArgentina(ahora);
  if (typeof v !== "string") return null;
  const s = v.trim();
  const local = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})(:\d{2}(\.\d+)?)?$/.exec(s);
  if (local) return { fecha: local[1] ?? "", hora: local[2] ?? "" };
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(s)) return null;
  const t = Date.parse(s);
  return Number.isNaN(t) ? null : enArgentina(new Date(t));
}

/** Minúsculas, sin tildes ni espacios de más; «MP» es Mercado Pago y «American Express», Amex. */
function normalizar(s: string): string {
  return ` ${s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()} `
    .replace(/ mp /g, " mercado pago ")
    .replace(/ american express /g, " amex ")
    .replace(/ master card /g, " mastercard ")
    .replace(/ master /g, " mastercard ")
    .replace(/ debit /g, " debito ")
    .trim();
}

const REDES = ["visa", "mastercard", "amex"];
const tiene = (texto: string, palabra: string) => ` ${texto} `.includes(` ${palabra} `);

/**
 * El medio de pago que nombra la tarjeta de Wallet: «Visa Santander», «Mastercard MP», «Amex», «Santander
 * Débito». Primero el nombre igual; si no, la red (o «débito») y, si hay más de uno, el banco. Null si no
 * queda uno solo.
 */
export function reconocerMedio(tarjeta: string, medios: readonly Medio[]): Medio | null {
  const t = normalizar(tarjeta);
  if (!t) return null;
  const vivos = medios.filter((m) => !m.borrado_at);
  const igual = vivos.filter((m) => normalizar(m.nombre) === t);
  if (igual.length === 1) return igual[0] ?? null;

  const red = REDES.find((r) => tiene(t, r));
  let candidatos: Medio[];
  if (tiene(t, "debito")) candidatos = vivos.filter((m) => m.tipo === "debito");
  else if (red)
    candidatos = vivos.filter((m) => m.tipo === "credito" && tiene(normalizar(m.nombre), red));
  else
    candidatos = vivos.filter((m) =>
      normalizar(m.nombre)
        .split(" ")
        .every((p) => tiene(t, p)),
    );
  if (candidatos.length === 1) return candidatos[0] ?? null;
  const delBanco = candidatos.filter((m) => {
    const banco = normalizar(m.banco ?? "");
    return banco !== "" && t.includes(banco);
  });
  return delBanco.length === 1 ? (delBanco[0] ?? null) : null;
}

/** Clave de idempotencia: el mismo comercio, monto y minuto es el mismo pago. */
export function claveDelPago(comercio: string, m: Monto, c: Cuando): string {
  return `${normalizar(comercio)}|${m.monto} ${m.moneda}|${c.fecha} ${c.hora}`;
}

export type Pedido = Record<string, unknown>;

export type Armado =
  | { readonly ok: true; readonly fila: Record<string, unknown>; readonly medio: Medio | null }
  | { readonly ok: false; readonly error: string };

/** El movimiento sin confirmar que arma un pago del atajo. Puro: lo testea `atajo.test.ts`. */
export function movimientoDelAtajo(
  pedido: Pedido,
  catalogo: { medios: readonly Medio[]; cierres: readonly Cierre[] },
  dueno: string,
  ahora: Date,
): Armado {
  const comercio = typeof pedido.comercio === "string" ? pedido.comercio.trim() : "";
  if (!comercio) return { ok: false, error: "Falta el comercio" };
  if (comercio.length > 200) return { ok: false, error: "El comercio es demasiado largo" };
  const monto = leerMonto(pedido.monto);
  if (!monto) return { ok: false, error: `No entiendo el monto: ${JSON.stringify(pedido.monto)}` };
  const cuando = leerFecha(pedido.fecha, ahora);
  if (!cuando) return { ok: false, error: `No entiendo la fecha: ${JSON.stringify(pedido.fecha)}` };
  const tarjeta = typeof pedido.tarjeta === "string" ? pedido.tarjeta.trim().slice(0, 100) : "";
  const medio = tarjeta ? reconocerMedio(tarjeta, catalogo.medios) : null;
  return {
    ok: true,
    medio,
    fila: {
      owner_id: dueno,
      tipo: "gasto",
      descripcion: comercio,
      fecha: cuando.fecha,
      hora: `${cuando.hora}:00`,
      monto: monto.monto,
      moneda: monto.moneda,
      medio_id: medio?.id ?? null,
      mes_impacto: mesDeImpactoDe(cuando.fecha, medio ?? undefined, catalogo.cierres),
      estado: "a_confirmar",
      origen: "apple_pay",
      origen_ref: claveDelPago(comercio, monto, cuando),
      nota: tarjeta && !medio ? `Tarjeta en Wallet: ${tarjeta}` : null,
    },
  };
}

/** Compara el token sin cortar en el primer carácter distinto (no da pistas por el tiempo de respuesta). */
export function mismoToken(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  let dif = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) dif |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return dif === 0;
}

const responder = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });

async function catalogoDe(cfg: ConfigSupabase, dueno: string) {
  const [medios, cierres] = await Promise.all([
    seleccionar<Medio>(
      cfg,
      `medios_de_pago?select=${selectDe("medios_de_pago")}&owner_id=eq.${dueno}`,
    ),
    seleccionar<Cierre>(
      cfg,
      `cierres_de_tarjeta?select=${selectDe("cierres_de_tarjeta")}&owner_id=eq.${dueno}`,
    ),
  ]);
  return { medios, cierres };
}

/** POST /api/atajo */
export async function recibirAtajo(
  request: Request,
  env: Env,
  ahora = new Date(),
): Promise<Response> {
  const token = env.ATAJO_TOKEN;
  const cfg = configSupabase(env);
  if (!token || !cfg) return responder({ error: "sin_configurar" }, 503);
  const auth = request.headers.get("authorization") ?? "";
  const enviado = auth.replace(/^Bearer\s+/i, "").trim();
  if (!enviado || !mismoToken(enviado, token)) return responder({ error: "no_autorizado" }, 401);

  let pedido: Pedido;
  try {
    const cuerpo: unknown = await request.json();
    if (!cuerpo || typeof cuerpo !== "object" || Array.isArray(cuerpo)) throw new Error();
    pedido = cuerpo as Pedido;
  } catch {
    return responder({ error: "json_invalido" }, 400);
  }

  const armado = movimientoDelAtajo(
    pedido,
    await catalogoDe(cfg, env.DUENO_ID),
    env.DUENO_ID,
    ahora,
  );
  if (!armado.ok) return responder({ error: "pedido_invalido", detalle: armado.error }, 400);
  const [nuevo] = await insertarNuevas<{ id: string }>(
    cfg,
    "movimientos",
    [armado.fila],
    "owner_id,origen,origen_ref",
  );
  const resumen = {
    comercio: armado.fila.descripcion,
    monto: armado.fila.monto,
    moneda: armado.fila.moneda,
    medio: armado.medio?.nombre ?? null,
    mes_impacto: armado.fila.mes_impacto,
  };
  return nuevo
    ? responder({ ok: true, creado: true, id: nuevo.id, ...resumen }, 201)
    : responder({ ok: true, creado: false, ...resumen });
}
