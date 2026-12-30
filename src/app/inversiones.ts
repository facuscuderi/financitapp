/**
 * Inversiones: de las operaciones guardadas a lo que muestra la pantalla. Tenencia por plataforma, valuación en
 * cualquier fecha (precio de ese día y el MEP de ese día), evolución por período, resultados y la lista de
 * operaciones. Todo con el motor (`src/domain/inversiones.ts`): lotes FIFO, costo y resultado.
 *
 * Reglas (las mismas de la migración, `scripts/migracion/inversiones/libro.ts`):
 *   - El efectivo solo existe en las plataformas tradicionales (pesos y dólares en Balanz). En las cripto todo es un
 *     activo, el USDT incluido: depositar USDT es comprarlo a su valor en dólares de ese día.
 *   - Vender para comprar otra cosa no es ganancia ni gasto: la plata queda en la plataforma. Solo un retiro sale.
 *   - Un pase entre plataformas no es resultado; si la red cobró en especie, lo que no llegó es una venta a cero.
 *   - El libro es por activo (no por plataforma): el costo de una fila es la parte proporcional del costo del activo.
 */

import { dinero } from "../data/motor";
import type { Fila } from "../data/tablas";
import {
  type Cantidad,
  type Cotizacion,
  type Currency,
  DECIMALES_CANTIDAD,
  DECIMALS,
  diasDelMes,
  type Fecha,
  type LibroDeActivo,
  cantidad as leerCantidad,
  libroDeInversiones,
  type Mes,
  type Money,
  mesDe,
  type Operacion,
  partesDeFecha,
  partesDeMes,
  pow10,
  sumarDias,
  sumarMeses,
  type TablaDeCambio,
  tablaDeCambio,
  valorar,
} from "../domain";
import { hoy, MESES } from "./formato";

export type Op = Fila<"operaciones">;
export type ActivoF = Fila<"activos">;
export type PlataformaF = Fila<"plataformas">;

export type Vista = "total" | "trad" | "cripto";
export type Periodo = "24h" | "7d" | "1m" | "6m" | "1a" | "historico";

export interface PrecioVivo {
  precio: string;
  moneda: Currency;
  /** Variación del día, en %. */
  variacion: number | null;
  /** Cierre anterior, si la fuente lo da (si no, sale de la variación). */
  previo?: string | null;
  /** El día del valor, cuando no es de ahora (la cuotaparte de un fondo). */
  fecha?: Fecha | null;
}

/** Lo que llega del mercado: cierres guardados, precios de ahora y el dólar MEP. */
export interface Mercado {
  /** Cierres diarios recientes y el último de cada mes, de todos los activos (se pueden repetir). */
  cierres: readonly { activo_id: string; fecha: Fecha; precio: string; moneda: string }[];
  /** Precio de ahora, por id de activo. */
  vivos: ReadonlyMap<string, PrecioVivo>;
  /** MEP de cada día (venta, USD → ARS). */
  mep: readonly { fecha: Fecha; tasa: string }[];
  /** MEP de ahora; pisa el del día. */
  mepHoy: string | null;
  /** Precios de las últimas horas, por id de activo; solo para el gráfico de 24 h. */
  intradia?: ReadonlyMap<
    string,
    { moneda: Currency; puntos: readonly (readonly [ms: number, precio: string])[] }
  >;
}

/** Del mercado, solo el dólar: lo que no cambia con cada precio en vivo. */
export type DolarDelMercado = Pick<Mercado, "mep" | "mepHoy">;

export interface Datos {
  plataformas: readonly PlataformaF[];
  activos: readonly ActivoF[];
  operaciones: readonly Op[];
}

// ---------- cantidades y efectivo ----------

const PRIORIDAD: Record<string, number> = {
  deposito: 0,
  compra: 1,
  interes: 2,
  cupon: 3,
  dividendo: 3,
  cambio_ratio: 4,
  comision: 5,
  venta: 6,
  transferencia: 7,
  retiro: 8,
};

/**
 * Por fecha y, dentro del día, primero lo que entra y después lo que sale (el depósito antes del exchange que
 * paga): la base no guarda el orden de carga, y así ninguna venta queda sin lote.
 */
export function ordenar(ops: readonly Op[]): Op[] {
  return [...ops].sort((a, b) =>
    a.fecha === b.fecha
      ? (PRIORIDAD[a.tipo] ?? 9) - (PRIORIDAD[b.tipo] ?? 9) ||
        (a.created_at < b.created_at ? -1 : 1)
      : a.fecha < b.fecha
        ? -1
        : 1,
  );
}

/** Lo que hay en una plataforma: cantidad de cada activo y efectivo por moneda (en su unidad mínima). */
export interface Tenencia {
  activos: Map<string, Cantidad>;
  efectivo: Map<Currency, bigint>;
}

/** Decimal de la base sin los ceros de más ("1000.000000000000" → "1000"). */
const q = (s: string | null) => (s === null ? 0n : leerCantidad(limpio(s)));
const plata = (s: string | null, moneda: string) => (s === null ? 0n : dinero(s, moneda).amount);

/** Una tenencia por plataforma, armada operación por operación. */
export class Acumulador {
  readonly porPlataforma = new Map<string, Tenencia>();
  constructor(private readonly conEfectivo: ReadonlySet<string>) {}

  private de(p: string): Tenencia {
    let t = this.porPlataforma.get(p);
    if (!t) {
      t = { activos: new Map(), efectivo: new Map() };
      this.porPlataforma.set(p, t);
    }
    return t;
  }
  private mover(p: string, activo: string, c: Cantidad) {
    const t = this.de(p);
    t.activos.set(activo, (t.activos.get(activo) ?? 0n) + c);
  }
  private caja(p: string, moneda: string, monto: bigint) {
    if (!this.conEfectivo.has(p)) return;
    const t = this.de(p);
    const m = moneda as Currency;
    t.efectivo.set(m, (t.efectivo.get(m) ?? 0n) + monto);
  }

  sumar(o: Op) {
    const p = o.plataforma_id;
    const c = q(o.cantidad);
    const monto = plata(o.monto, o.moneda);
    const comision = plata(o.comision, o.moneda);
    this.de(p);
    switch (o.tipo) {
      case "compra":
        if (o.activo_id) this.mover(p, o.activo_id, c);
        this.caja(p, o.moneda, -(monto + comision));
        break;
      case "venta":
        if (o.activo_id) this.mover(p, o.activo_id, -c);
        this.caja(p, o.moneda, monto - comision);
        break;
      case "deposito":
      case "retiro": {
        const signo = o.tipo === "deposito" ? 1n : -1n;
        if (o.activo_id) this.mover(p, o.activo_id, signo * c);
        else this.caja(p, o.moneda, signo * monto);
        break;
      }
      case "dividendo":
      case "cupon":
        if (o.activo_id && c > 0n && !this.conEfectivo.has(p)) this.mover(p, o.activo_id, c);
        else this.caja(p, o.moneda, monto);
        break;
      case "interes":
        if (o.activo_id && c > 0n) this.mover(p, o.activo_id, c);
        else this.caja(p, o.moneda, monto);
        break;
      case "comision":
        this.caja(p, o.moneda, -monto);
        break;
      case "cambio_ratio":
        if (o.activo_id) this.mover(p, o.activo_id, c);
        break;
      case "transferencia": {
        const destino = o.plataforma_destino_id;
        if (!destino) break;
        if (o.activo_id) {
          this.mover(p, o.activo_id, -c);
          this.mover(destino, o.activo_id, o.cantidad_destino === null ? c : q(o.cantidad_destino));
        } else {
          this.caja(p, o.moneda, -monto);
          this.caja(destino, o.moneda, monto);
        }
        break;
      }
    }
  }

  /** Copia de lo que hay ahora (para guardar una foto y seguir sumando). */
  foto(): Map<string, Tenencia> {
    const out = new Map<string, Tenencia>();
    for (const [p, t] of this.porPlataforma)
      out.set(p, { activos: new Map(t.activos), efectivo: new Map(t.efectivo) });
    return out;
  }
}

const efectivoDe = (plataformas: readonly PlataformaF[]) =>
  new Set(plataformas.filter((p) => p.tipo === "tradicional").map((p) => p.id));

/** Lo que había en cada plataforma al cierre de cada una de `fechas` (ordenadas de menor a mayor). */
export function tenenciasEn(
  ops: readonly Op[],
  plataformas: readonly PlataformaF[],
  fechas: readonly Fecha[],
): Map<string, Tenencia>[] {
  const acc = new Acumulador(efectivoDe(plataformas));
  const ordenadas = ordenar(ops);
  const fotos: Map<string, Tenencia>[] = [];
  let i = 0;
  for (const f of fechas) {
    while (i < ordenadas.length && (ordenadas[i] as Op).fecha <= f) acc.sumar(ordenadas[i++] as Op);
    fotos.push(acc.foto());
  }
  return fotos;
}

// ---------- al motor ----------

const m = (monto: string, moneda: string): Money => dinero(monto, moneda);

/** Las operaciones que mueven el resultado, como las entiende el motor (`activo` = id del activo). */
export function aMotor(ops: readonly Op[]): Operacion[] {
  const out: Operacion[] = [];
  for (const o of ordenar(ops)) {
    const activo = o.activo_id;
    if (activo === null) continue;
    const monto = m(o.monto, o.moneda);
    const comision = o.comision ? m(o.comision, o.moneda) : undefined;
    const cant = o.cantidad === null ? null : texto(q(o.cantidad));
    switch (o.tipo) {
      case "compra":
      case "venta":
      case "deposito":
      case "retiro": {
        if (cant === null) continue;
        const tipo = o.tipo === "compra" || o.tipo === "deposito" ? "compra" : "venta";
        out.push({ tipo, fecha: o.fecha, activo, cantidad: cant, monto, comision });
        break;
      }
      case "dividendo":
      case "comision":
        out.push({ tipo: o.tipo, fecha: o.fecha, activo, monto });
        break;
      case "interes":
      case "cupon":
        out.push({ tipo: o.tipo, fecha: o.fecha, activo, monto, cantidad: cant ?? undefined });
        break;
      case "cambio_ratio":
        if (cant) out.push({ tipo: "cambio_ratio", fecha: o.fecha, activo, cantidad: cant });
        break;
      case "transferencia": {
        if (o.cantidad === null || o.cantidad_destino === null) continue;
        const perdida = q(o.cantidad) - q(o.cantidad_destino);
        if (perdida > 0n)
          out.push({
            tipo: "venta",
            fecha: o.fecha,
            activo,
            cantidad: texto(perdida),
            monto: m("0", o.moneda),
          });
        break;
      }
    }
  }
  return out;
}

/** Una cantidad como decimal de máquina ("0.5", "15"). */
export function texto(c: Cantidad): string {
  const neg = c < 0n;
  const s = (neg ? -c : c).toString().padStart(DECIMALES_CANTIDAD + 1, "0");
  const r = `${s.slice(0, -DECIMALES_CANTIDAD)}.${s.slice(-DECIMALES_CANTIDAD)}`.replace(
    /\.?0+$/,
    "",
  );
  return neg ? `-${r}` : r;
}

/** Libros de los activos (en la moneda de la vista, cada operación con el MEP de su día). */
export function libros(ops: readonly Op[], moneda: Currency, tabla: TablaDeCambio) {
  return libroDeInversiones(aMotor(ops), { moneda, cambio: tabla });
}

// ---------- precios y cambio ----------

/** El MEP de cada día, el de ahora, y el USDT a la par del dólar (Binance opera en USDT). */
export function tablaDe(mercado: DolarDelMercado, hoyF: Fecha): TablaDeCambio {
  const cot: Cotizacion[] = [{ fecha: "2000-01-01", de: "USDT", a: "USD", tasa: "1" }];
  for (const c of mercado.mep)
    cot.push({ fecha: c.fecha, de: "USD", a: "ARS", tasa: limpio(c.tasa) });
  if (mercado.mepHoy) cot.push({ fecha: hoyF, de: "USD", a: "ARS", tasa: limpio(mercado.mepHoy) });
  return tablaDeCambio(cot);
}

const limpio = (s: string) => (s.includes(".") ? s.replace(/0+$/, "").replace(/\.$/, "") : s);

export interface PrecioEn {
  moneda: Currency;
  porUnidad: string;
  /** null: precio de ahora. */
  fecha: Fecha | null;
}

type SerieDeCierres = { fecha: Fecha; precio: string; moneda: Currency }[];
/** Los cierres por activo, ya ordenados. Son miles y no cambian con un precio en vivo: se arman una vez por lista. */
const INDICES = new WeakMap<Mercado["cierres"], ReadonlyMap<string, SerieDeCierres>>();

function indiceDe(cierres: Mercado["cierres"]): ReadonlyMap<string, SerieDeCierres> {
  const hecho = INDICES.get(cierres);
  if (hecho) return hecho;
  const series = new Map<string, SerieDeCierres>();
  for (const c of cierres) {
    const s = series.get(c.activo_id) ?? [];
    s.push({ fecha: c.fecha, precio: limpio(c.precio), moneda: c.moneda as Currency });
    series.set(c.activo_id, s);
  }
  for (const s of series.values())
    s.sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0));
  INDICES.set(cierres, series);
  return series;
}

/**
 * Busca el precio de cada activo en una fecha: el de ahora para hoy, si no el último cierre de ese día o antes.
 * Con un instante (`ms`), el último de las últimas horas hasta ahí, si el activo tiene.
 */
export function precios(mercado: Mercado, hoyF: Fecha) {
  const series = indiceDe(mercado.cierres);
  return (activo: string, f: Fecha, ms?: number): PrecioEn | null => {
    const horas = ms === undefined ? undefined : mercado.intradia?.get(activo);
    const deEsaHora = horas?.puntos.findLast(([t]) => t <= (ms as number));
    if (horas && deEsaHora)
      return { moneda: horas.moneda, porUnidad: limpio(deEsaHora[1]), fecha: f };
    const vivo = mercado.vivos.get(activo);
    if (f >= hoyF && vivo)
      return { moneda: vivo.moneda, porUnidad: limpio(vivo.precio), fecha: null };
    const s = series.get(activo);
    if (!s?.length)
      return vivo ? { moneda: vivo.moneda, porUnidad: limpio(vivo.precio), fecha: null } : null;
    let lo = 0;
    let hi = s.length - 1;
    let res = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if ((s[mid] as { fecha: Fecha }).fecha <= f) {
        res = mid;
        lo = mid + 1;
      } else hi = mid - 1;
    }
    // antes del primer cierre guardado, el primero que hay
    const c = s[Math.max(0, res)] as { fecha: Fecha; precio: string; moneda: Currency };
    return { moneda: c.moneda, porUnidad: c.precio, fecha: c.fecha };
  };
}

/** Valor de una tenencia en la moneda de la vista, en su unidad mínima. */
export function valorDe(
  t: Tenencia,
  f: Fecha,
  moneda: Currency,
  precio: (a: string, f: Fecha) => PrecioEn | null,
  tabla: TablaDeCambio,
): bigint {
  let total = 0n;
  for (const [id, c] of t.activos) {
    if (c <= 0n) continue;
    const p = precio(id, f);
    if (!p) continue;
    total += tabla.convertir(valorar(c, p), moneda, f).amount;
  }
  for (const [mon, monto] of t.efectivo) {
    if (monto === 0n) continue;
    total += tabla.convertir({ amount: monto, currency: mon }, moneda, f).amount;
  }
  return total;
}

// ---------- evolución ----------

const CORTO = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

export interface Punto {
  fecha: Fecha;
  label: string;
  title: string;
  /** El instante, en las últimas 24 horas; sin esto, es el cierre de `fecha` (o ahora, si es hoy). */
  ms?: number;
  /** El día que manda en el dólar y en lo que cotiza una vez por día, si no es `fecha`. */
  rueda?: Fecha;
}

const MEDIA_HORA = 30 * 60_000;
/** Hasta que abre la rueda (11 h) rigen el dólar y los cierres del día anterior. */
const APERTURA = 11 * 60 * 60_000;

/** Las últimas 24 horas, cada media hora en punto, y ahora. */
export function puntosDelDia(ahora: number): Punto[] {
  const hoyF = hoy(new Date(ahora));
  const ultima = Math.floor(ahora / MEDIA_HORA) * MEDIA_HORA;
  const out: Punto[] = [];
  for (let i = 48; i > 0; i--) {
    const ms = ultima - i * MEDIA_HORA;
    const d = new Date(ms);
    const fecha = hoy(d);
    const hora = `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;
    out.push({
      fecha,
      label: hora,
      title: `${fecha === hoyF ? "Hoy" : "Ayer"} ${hora}`,
      ms,
      rueda: hoy(new Date(ms - APERTURA)),
    });
  }
  out.push({ fecha: hoyF, label: "Ahora", title: "Ahora" });
  return out;
}

function finDeMes(mm: Mes): Fecha {
  const { anio, mes } = partesDeMes(mm);
  return `${mm}-${String(diasDelMes(anio, mes)).padStart(2, "0")}`;
}

const diaCorto = (f: Fecha) => {
  const { mes, dia } = partesDeFecha(f);
  return `${dia} ${CORTO[mes - 1]}`;
};

/** Los puntos de cada período: por día hasta un mes, por semana en 6 meses, por mes en un año o más. */
export function puntosDe(periodo: Periodo, hoyF: Fecha, primera: Fecha | null): Punto[] {
  const dias = (n: number, paso = 1) => {
    const out: Punto[] = [];
    for (let i = n; i >= 0; i -= paso) {
      const f = sumarDias(hoyF, -i);
      out.push({
        fecha: f,
        label: i === 0 ? "Hoy" : String(partesDeFecha(f).dia),
        title: i === 0 ? "Hoy" : diaCorto(f),
      });
    }
    return out;
  };
  const meses = (desde: Mes) => {
    const out: Punto[] = [];
    const actual = mesDe(hoyF);
    for (let mm = desde; mm <= actual; mm = sumarMeses(mm, 1)) {
      const { anio, mes } = partesDeMes(mm);
      out.push({
        fecha: mm === actual ? hoyF : finDeMes(mm),
        label: CORTO[mes - 1] ?? "",
        title: mm === actual ? "Hoy" : `${MESES[mes - 1]} ${anio}`,
      });
    }
    return out;
  };
  switch (periodo) {
    case "24h":
      return [
        { fecha: sumarDias(hoyF, -1), label: "Ayer", title: "Ayer al cierre" },
        { fecha: hoyF, label: "Hoy", title: "Hoy" },
      ];
    case "7d":
      return dias(7);
    case "1m":
      return dias(30);
    case "6m":
      return dias(182, 7).map((p) => (p.label === "Hoy" ? p : { ...p, label: diaCorto(p.fecha) }));
    case "1a":
      return meses(sumarMeses(mesDe(hoyF), -11));
    case "historico": {
      const desde = primera ? mesDe(primera) : sumarMeses(mesDe(hoyF), -11);
      return meses(desde);
    }
  }
}

/** Lo que había en cada punto del gráfico: no depende de los precios. */
export const fotosDe = (datos: Datos, puntos: readonly Punto[]) =>
  tenenciasEn(
    datos.operaciones,
    datos.plataformas,
    puntos.map((p) => p.fecha),
  );

/** Valor de lo invertido en cada punto. Con precios en vivo, `tabla` y `fotos` se pasan ya hechas (ver `BaseDeCartera`). */
export function evolucion(
  datos: Datos,
  mercado: Mercado,
  puntos: readonly Punto[],
  moneda: Currency,
  hoyF: Fecha,
  tabla: TablaDeCambio = tablaDe(mercado, hoyF),
  fotos: readonly ReadonlyMap<string, Tenencia>[] = fotosDe(datos, puntos),
): bigint[] {
  const precio = precios(mercado, hoyF);
  return fotos.map((foto, i) => {
    const { fecha, rueda = fecha, ms } = puntos[i] as Punto;
    let total = 0n;
    for (const t of foto.values())
      total += valorDe(t, rueda, moneda, (a, f) => precio(a, f, ms), tabla);
    return total;
  });
}

// ---------- la cartera de hoy ----------

export const CLASES: Record<string, string> = {
  cedear: "CEDEAR",
  accion: "Acción",
  fci: "FCI",
  bono: "Bono",
  on: "ON",
  cripto: "Cripto",
  stable: "Cripto",
  caucion: "Caución",
};

/** Las tablas de Tenencias, en su orden: una por tipo de activo, como en Balanz. */
export const TABLAS = [
  { id: "cedear", titulo: "CEDEARs", unidades: "Nominales", clases: ["cedear"] },
  { id: "accion", titulo: "Acciones", unidades: "Nominales", clases: ["accion"] },
  { id: "bono", titulo: "Bonos", unidades: "Nominales", clases: ["bono"] },
  { id: "on", titulo: "ONs", unidades: "Nominales", clases: ["on"] },
  { id: "caucion", titulo: "Cauciones", unidades: "Nominales", clases: ["caucion"] },
  { id: "fci", titulo: "Fondos", unidades: "Cuotapartes", clases: ["fci"] },
  { id: "cripto", titulo: "Cripto", unidades: "Cantidad", clases: ["cripto", "stable"] },
  { id: "efectivo", titulo: "Efectivo", unidades: "", clases: ["efectivo"] },
] as const;

/** Logo de un activo: el propio si lo hay; si no, Parqet (acciones y CEDEARs por su subyacente, y cripto). */
export function logoDe(a: ActivoF): string | null {
  if (a.logo_url) return a.logo_url;
  const ids = (a.ids_proveedor ?? {}) as Record<string, string>;
  if (a.clase === "cedear" || a.clase === "accion")
    return `https://assets.parqet.com/logos/symbol/${encodeURIComponent(ids.parqet ?? a.ticker)}?format=png`;
  if (a.clase === "cripto" || a.clase === "stable")
    return `https://assets.parqet.com/logos/crypto/${encodeURIComponent(a.ticker)}?format=png`;
  return null;
}

/** Plata por unidad con 6 decimales más que la moneda: una cuotaparte vale $ 10,855149 y un NEXO US$ 0,4984. */
export interface PorUnidad {
  amount: bigint;
  currency: Currency;
}
const MILLON = pow10(DECIMALES_CANTIDAD + 6);

export interface FilaTenencia {
  id: string;
  plataformaId: string;
  plataforma: string;
  activoId: string | null;
  ticker: string;
  nombre: string;
  /** CEDEAR, FCI, Cripto… o Efectivo. */
  tipo: string;
  clase: string;
  cantidad: Cantidad;
  /** Precio de 1 en la moneda de la vista; null en el efectivo. */
  precio: Money | null;
  valor: Money;
  costo: Money | null;
  resultado: Money | null;
  /** Resultado sobre el costo, en %. */
  pct: number | null;
  logo: string | null;
  /** Lo que muestra la tabla; null en el efectivo. */
  tabla: ColumnasDeTenencia | null;
}

/**
 * Las columnas de Balanz. En una tradicional, «V. inicial» es como la cuenta Balanz: lo pagado sin comisiones
 * y menos los dividendos cobrados. El resto de la app usa `costo` (con comisiones; los dividendos van aparte).
 */
export interface ColumnasDeTenencia {
  precio: PorUnidad | null;
  ppc: PorUnidad | null;
  inicial: Money | null;
  rendimiento: Money | null;
  /** Rendimiento sobre el valor inicial, en %. */
  pct: number | null;
  /** Lo que cambió 1 unidad en el día, y en %. */
  cambio: PorUnidad | null;
  cambioPct: number | null;
  /** De qué día es el precio, si no es de hoy (la cuotaparte de un fondo). */
  fecha: Fecha | null;
}

/** El precio anterior de 1 unidad: el cierre previo, lo que dice la variación o el valor anterior del fondo. */
function precioPrevio(
  activo: string,
  mercado: Mercado,
  precio: (a: string, f: Fecha) => PrecioEn | null,
): string | null {
  const v = mercado.vivos.get(activo);
  if (!v) return null;
  if (v.previo) return v.previo;
  if (v.variacion !== null && v.variacion > -100)
    return (Number(v.precio) / (1 + v.variacion / 100)).toFixed(8);
  if (!v.fecha) return null;
  // el histórico de los fondos viene salteado: de más de una semana ya no es «el anterior»
  const p = precio(activo, sumarDias(v.fecha, -1));
  return p?.fecha && p.fecha < v.fecha && p.fecha >= sumarDias(v.fecha, -7) ? p.porUnidad : null;
}

/** Lo pagado por lo que tenés sin comisiones y menos los dividendos cobrados: el «V. Inicial» de Balanz. */
function inicialComoBalanz(l: LibroDeActivo): bigint {
  const desde = l.lotes[0]?.fecha;
  return l.cobros
    .filter((c) => c.tipo === "dividendo" && desde && c.fecha >= desde)
    .reduce((s, c) => s - c.monto.amount, l.costo.amount);
}

const enPct = (a: bigint, b: bigint): number | null =>
  b === 0n ? null : (Number(a) / Math.abs(Number(b))) * 100;

export interface PorPlataforma {
  id: string;
  nombre: string;
  valor: Money;
  pct: number;
  que: string;
}

export interface Cartera {
  moneda: Currency;
  total: Money;
  filas: FilaTenencia[];
  plataformas: PorPlataforma[];
  /** Lo que cambió el valor en el mes (contra el cierre del mes anterior). */
  delMes: Money;
  delMesPct: number | null;
  /** Valor menos costo de lo que tenés. */
  sinRealizar: Money;
  costo: Money;
  /** Ventas, con las comisiones sueltas. */
  realizada: Money;
  dividendos: Money;
  intereses: Money;
  historica: Money;
  /** Primera operación de la vista. */
  desde: Fecha | null;
  libros: Map<string, LibroDeActivo>;
  /** Activos sin ningún precio (se muestran al costo). */
  sinPrecio: string[];
}

/** La plataforma entra en la vista. */
export const enVista = (p: PlataformaF, v: Vista) =>
  v === "total" || (v === "trad" ? p.tipo === "tradicional" : p.tipo === "cripto");

/** Porcentaje con un decimal, o null si no se puede. */
export function porciento(a: bigint, b: bigint): number | null {
  if (b === 0n) return null;
  return Number((a * 10000n) / (b < 0n ? -b : b)) / 100;
}

function queHay(filas: FilaTenencia[], tradicional: boolean): string {
  const activos = filas.filter((f) => f.activoId && f.cantidad > 0n);
  if (!activos.length) return filas.length ? "Solo efectivo" : "Nada todavía";
  if (!tradicional) {
    if (activos.length === 1) return (activos[0] as FilaTenencia).nombre;
    const t = activos.map((f) => f.ticker);
    return t.length <= 3 ? `${t.slice(0, -1).join(", ")} y ${t.at(-1)}` : `${t.length} criptos`;
  }
  const cuenta = new Map<string, number>();
  for (const f of activos) cuenta.set(f.clase, (cuenta.get(f.clase) ?? 0) + 1);
  const nombre: Record<string, [string, string]> = {
    cedear: ["un CEDEAR", "CEDEARs"],
    accion: ["una acción", "acciones"],
    fci: ["un fondo", "fondos"],
    bono: ["un bono", "bonos"],
    on: ["una ON", "ONs"],
    caucion: ["una caución", "cauciones"],
  };
  const partes = [...cuenta]
    .sort((a, b) => b[1] - a[1])
    .map(([c, n]) => {
      const [uno, varios] = nombre[c] ?? [`un ${c}`, c];
      return n === 1 ? uno : `${n} ${varios}`;
    });
  const s =
    partes.length > 1 ? `${partes.slice(0, -1).join(", ")} y ${partes.at(-1)}` : (partes[0] ?? "");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/**
 * Lo de la cartera que sale solo de las operaciones y del dólar. Es casi todo el trabajo (recorre la historia entera), y
 * con cripto en vivo la cartera se rehace cada 3 segundos: la pantalla lo guarda y solo vuelve a valuar.
 */
export interface BaseDeCartera {
  plats: PlataformaF[];
  mesAnterior: Fecha;
  /** Lo que había al cierre del mes anterior y lo que hay hoy. */
  antes: Map<string, Tenencia>;
  ahora: Map<string, Tenencia>;
  libs: ReturnType<typeof libros>;
  /** Los mismos libros como los cuenta Balanz, sin comisiones. */
  sinComisiones: ReturnType<typeof libros>;
  desde: Fecha | null;
}

export function baseDeCartera(
  datos: Datos,
  vista: Vista,
  moneda: Currency,
  hoyF: Fecha,
  tabla: TablaDeCambio,
): BaseDeCartera {
  const plats = datos.plataformas.filter((p) => !p.borrada_at && enVista(p, vista));
  const enVistaIds = new Set(plats.map((p) => p.id));
  const ops = datos.operaciones.filter((o) => enVistaIds.has(o.plataforma_id));
  const mesAnterior = finDeMes(sumarMeses(mesDe(hoyF), -1));
  const [antes, ahora] = tenenciasEn(ops, plats, [mesAnterior, hoyF]) as [
    Map<string, Tenencia>,
    Map<string, Tenencia>,
  ];
  return {
    plats,
    mesAnterior,
    antes,
    ahora,
    libs: libros(ops, moneda, tabla),
    sinComisiones: libros(
      ops.filter((o) => o.tipo !== "comision").map((o) => ({ ...o, comision: null })),
      moneda,
      tabla,
    ),
    desde: ops.reduce<Fecha | null>((d, o) => (d === null || o.fecha < d ? o.fecha : d), null),
  };
}

/**
 * Todo lo de la pantalla para una vista y una moneda, a hoy. `tabla` y `base` se pasan ya hechas donde hay precios en
 * vivo; tienen que ser de los mismos datos, vista, moneda y día.
 */
export function cartera(
  datos: Datos,
  mercado: Mercado,
  vista: Vista,
  moneda: Currency,
  hoyF: Fecha,
  tabla: TablaDeCambio = tablaDe(mercado, hoyF),
  base: BaseDeCartera = baseDeCartera(datos, vista, moneda, hoyF, tabla),
): Cartera {
  const { plats, mesAnterior, antes, ahora, libs, sinComisiones } = base;
  const precio = precios(mercado, hoyF);
  const activos = new Map(datos.activos.map((a) => [a.id, a]));
  const cero = (): Money => ({ amount: 0n, currency: moneda });
  const mon = (amount: bigint): Money => ({ amount, currency: moneda });

  const enUsd = (v: Money) => tabla.convertir(v, "USD", hoyF).amount;

  // cantidad total de cada activo en la vista, para repartir el costo del libro entre plataformas
  const totalDe = new Map<string, Cantidad>();
  for (const t of ahora.values())
    for (const [id, c] of t.activos) totalDe.set(id, (totalDe.get(id) ?? 0n) + c);

  const filas: FilaTenencia[] = [];
  // el orden va por lo que valía al cierre de ayer: con los precios en vivo, dos parecidas cambiarían de lugar solas
  const peso = new Map<string, bigint>();
  const ayer = sumarDias(hoyF, -1);
  const pesoDe = (f: FilaTenencia) => peso.get(f.id) ?? f.valor.amount;
  const sinPrecio: string[] = [];
  for (const p of plats) {
    const t = ahora.get(p.id);
    if (!t) continue;
    for (const [id, c] of t.activos) {
      if (c <= 0n) continue;
      const a = activos.get(id);
      if (!a) continue;
      const lib = libs.get(id);
      const total = totalDe.get(id) ?? c;
      const costo = lib && lib.cantidad > 0n ? mon((lib.costo.amount * c) / total) : null;
      const pr = precio(id, hoyF);
      if (!pr) sinPrecio.push(a.ticker);
      // el resto que deja un exchange (0,71 USDT en Binance) no es una tenencia, como los centavos de Balanz
      if (pr && p.tipo === "cripto" && enUsd(valorar(c, pr)) < 100n) continue;
      const valor = pr ? tabla.convertir(valorar(c, pr), moneda, hoyF) : (costo ?? cero());
      const prAyer = precio(id, ayer);
      if (prAyer)
        peso.set(`${p.id}:${id}`, tabla.convertir(valorar(c, prAyer), moneda, hoyF).amount);
      const unidad = pr
        ? tabla.convertir(valorar(pow10(DECIMALES_CANTIDAD), pr), moneda, hoyF)
        : null;
      const resultado = costo ? mon(valor.amount - costo.amount) : null;
      const deBalanz = p.tipo === "tradicional" ? sinComisiones.get(id) : undefined;
      const inicial =
        deBalanz && deBalanz.cantidad > 0n ? mon((inicialComoBalanz(deBalanz) * c) / total) : costo;
      const fino = (porUnidad: string, de: Currency): PorUnidad =>
        tabla.convertir(valorar(MILLON, { porUnidad, moneda: de }), moneda, hoyF);
      const hoyU = pr ? fino(pr.porUnidad, pr.moneda) : null;
      const previo = pr && pr.fecha === null ? precioPrevio(id, mercado, precio) : null;
      const previoU = pr && previo ? fino(limpio(previo), pr.moneda) : null;
      const cambio = hoyU && previoU ? mon(hoyU.amount - previoU.amount) : null;
      filas.push({
        id: `${p.id}:${id}`,
        plataformaId: p.id,
        plataforma: p.nombre,
        activoId: id,
        ticker: a.ticker,
        nombre: a.nombre,
        tipo: CLASES[a.clase] ?? a.clase,
        clase: a.clase,
        cantidad: c,
        precio: unidad,
        valor,
        costo,
        resultado,
        pct: resultado && costo ? porciento(resultado.amount, costo.amount) : null,
        logo: logoDe(a),
        tabla: {
          precio: hoyU,
          ppc: inicial ? mon((inicial.amount * MILLON) / c) : null,
          inicial,
          rendimiento: inicial ? mon(valor.amount - inicial.amount) : null,
          pct: inicial ? enPct(valor.amount - inicial.amount, inicial.amount) : null,
          cambio,
          cambioPct: cambio && previoU ? enPct(cambio.amount, previoU.amount) : null,
          fecha: mercado.vivos.get(id)?.fecha ?? pr?.fecha ?? null,
        },
      });
    }
    for (const [mo, monto] of t.efectivo) {
      // menos de una unidad (los centavos que deja Balanz) no es una tenencia
      if (monto < pow10(DECIMALS[mo]) && monto > -pow10(DECIMALS[mo])) continue;
      const valor = tabla.convertir({ amount: monto, currency: mo }, moneda, hoyF);
      filas.push({
        id: `${p.id}:${mo}`,
        plataformaId: p.id,
        plataforma: p.nombre,
        activoId: null,
        ticker: mo,
        nombre: mo === "ARS" ? "Pesos" : "Dólares",
        tipo: "Efectivo",
        clase: "efectivo",
        cantidad: (monto * pow10(DECIMALES_CANTIDAD)) / pow10(DECIMALS[mo]),
        precio: null,
        valor,
        costo: null,
        resultado: null,
        pct: null,
        logo: null,
        tabla: null,
      });
    }
  }
  const orden = new Map(plats.map((p, i) => [p.id, i]));
  filas.sort(
    (a, b) =>
      (orden.get(a.plataformaId) ?? 0) - (orden.get(b.plataformaId) ?? 0) ||
      Number(a.activoId === null) - Number(b.activoId === null) ||
      Number(pesoDe(b) > pesoDe(a)) - Number(pesoDe(b) < pesoDe(a)),
  );

  const total = filas.reduce((s, f) => s + f.valor.amount, 0n);
  let valorAntes = 0n;
  for (const t of antes.values()) valorAntes += valorDe(t, mesAnterior, moneda, precio, tabla);

  const porPlataforma = plats
    .map((p) => {
      const fs = filas.filter((f) => f.plataformaId === p.id);
      const valor = fs.reduce((s, f) => s + f.valor.amount, 0n);
      return {
        id: p.id,
        nombre: p.nombre,
        valor: mon(valor),
        pct: total ? Number((valor * 1000n) / total) / 10 : 0,
        que: queHay(fs, p.tipo === "tradicional"),
        peso: fs.reduce((s, f) => s + pesoDe(f), 0n),
      };
    })
    .filter((p) => p.valor.amount !== 0n)
    .sort((a, b) => (b.peso > a.peso ? 1 : -1))
    .map(({ peso: _, ...p }) => p);

  let realizado = 0n;
  let dividendos = 0n;
  let intereses = 0n;
  let comisiones = 0n;
  for (const l of libs.values()) {
    for (const v of l.ventas) realizado += v.resultado.amount;
    for (const c of l.cobros) {
      if (c.tipo === "dividendo") dividendos += c.monto.amount;
      else if (c.tipo === "comision") comisiones += c.monto.amount;
      else intereses += c.monto.amount;
    }
  }
  const conCosto = filas.filter((f) => f.costo);
  const costo = conCosto.reduce((s, f) => s + (f.costo as Money).amount, 0n);
  const sinRealizar = conCosto.reduce((s, f) => s + (f.resultado as Money).amount, 0n);
  const realizada = realizado + comisiones;

  return {
    moneda,
    total: mon(total),
    filas,
    plataformas: porPlataforma,
    delMes: mon(total - valorAntes),
    delMesPct: porciento(total - valorAntes, valorAntes),
    sinRealizar: mon(sinRealizar),
    costo: mon(costo),
    realizada: mon(realizada),
    dividendos: mon(dividendos),
    intereses: mon(intereses),
    historica: mon(sinRealizar + realizada + dividendos + intereses),
    desde: base.desde,
    libros: libs,
    sinPrecio: [...new Set(sinPrecio)],
  };
}

const sumar = (a: Money | null, b: Money | null): Money | null =>
  a && b ? { ...a, amount: a.amount + b.amount } : null;

/** Una fila por activo, sumando lo que hay en cada plataforma: tus criptos, estén en Nexo o en Binance. */
export function juntasPorActivo(filas: readonly FilaTenencia[]): FilaTenencia[] {
  const out = new Map<string, FilaTenencia>();
  for (const f of filas) {
    const clave = f.activoId ?? f.ticker;
    const a = out.get(clave);
    if (!a) {
      out.set(clave, { ...f, id: clave });
      continue;
    }
    const cantidad = a.cantidad + f.cantidad;
    const valor = { ...a.valor, amount: a.valor.amount + f.valor.amount };
    const costo = sumar(a.costo, f.costo);
    const resultado = sumar(a.resultado, f.resultado);
    const inicial = sumar(a.tabla?.inicial ?? null, f.tabla?.inicial ?? null);
    const rendimiento = sumar(a.tabla?.rendimiento ?? null, f.tabla?.rendimiento ?? null);
    out.set(clave, {
      ...a,
      plataforma: `${a.plataforma} y ${f.plataforma}`,
      cantidad,
      valor,
      costo,
      resultado,
      pct: resultado && costo ? porciento(resultado.amount, costo.amount) : null,
      tabla: a.tabla && {
        ...a.tabla,
        ppc: inicial && { ...inicial, amount: (inicial.amount * MILLON) / cantidad },
        inicial,
        rendimiento,
        pct: rendimiento && inicial ? enPct(rendimiento.amount, inicial.amount) : null,
      },
    });
  }
  return [...out.values()];
}

// ---------- operaciones ----------

export const TIPOS_OP: Record<string, string> = {
  compra: "Compra",
  venta: "Venta",
  dividendo: "Dividendo",
  interes: "Interés",
  cupon: "Cupón",
  comision: "Comisión",
  deposito: "Depósito",
  retiro: "Retiro",
  transferencia: "Transferencia",
  cambio_ratio: "Cambio de ratio",
};

/** Cantidad con formato argentino y hasta `max` decimales, sin ceros de más ("0,06493", "112.216,6"). */
export function formatoCantidad(c: Cantidad, max = 8): string {
  const neg = c < 0n;
  const abs = neg ? -c : c;
  const escala = pow10(DECIMALES_CANTIDAD - max);
  const r = (abs + escala / 2n) / escala;
  const s = r.toString().padStart(max + 1, "0");
  const ent = s.slice(0, -max).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const dec = s.slice(-max).replace(/0+$/, "");
  return `${neg ? "−" : ""}${ent}${dec ? `,${dec}` : ""}`;
}

/** Decimales para mostrar la cantidad de un activo. */
export function decimalesDe(clase: string): number {
  return clase === "cripto" ? 8 : clase === "stable" ? 2 : clase === "fci" ? 2 : 4;
}

export interface FilaOp {
  id: string;
  op: Op;
  fecha: Fecha;
  tipo: string;
  desc: string;
  plataforma: string;
  cantidad: string;
  /** En la moneda de la vista, con el MEP del día; con signo (lo que entra, positivo). */
  monto: Money | null;
  activo: ActivoF | null;
}

/** Las operaciones como las lista la pantalla. Las que son parte de otra (el USDT de una compra) no van solas. */
export function filasDeOps(
  ops: readonly Op[],
  datos: Datos,
  mercado: DolarDelMercado,
  moneda: Currency,
  hoyF: Fecha,
): FilaOp[] {
  const tabla = tablaDe(mercado, hoyF);
  const activos = new Map(datos.activos.map((a) => [a.id, a]));
  const plats = new Map(datos.plataformas.map((p) => [p.id, p]));
  return ops
    .filter((o) => !o.parte_de)
    .map((o) => {
      const a = o.activo_id ? (activos.get(o.activo_id) ?? null) : null;
      const p = plats.get(o.plataforma_id);
      const destino = o.plataforma_destino_id ? plats.get(o.plataforma_destino_id) : undefined;
      const cripto = p?.tipo === "cripto";
      const efectivo = o.moneda === "ARS" ? "Pesos" : cripto ? "USDT" : "Dólares";
      const desc = a
        ? o.tipo === "transferencia" && destino
          ? `${a.nombre} a ${destino.nombre}`
          : a.nombre
        : o.tipo === "transferencia" && destino
          ? `${efectivo} a ${destino.nombre}`
          : efectivo;
      const c = o.cantidad ? q(o.cantidad) : 0n;
      const cantidad = c
        ? `${formatoCantidad(c, a ? decimalesDe(a.clase) : 2)}${a && (cripto || a.clase === "cripto" || a.clase === "stable") ? ` ${a.ticker}` : ""}`
        : "";
      const signo =
        o.tipo === "compra" || o.tipo === "retiro" || o.tipo === "comision"
          ? -1n
          : o.tipo === "transferencia" || o.tipo === "cambio_ratio"
            ? 0n
            : 1n;
      let monto: Money | null = null;
      if (signo !== 0n) {
        const bruto = dinero(o.monto, o.moneda);
        const com = o.comision ? dinero(o.comision, o.moneda).amount : 0n;
        const neto = {
          ...bruto,
          amount:
            o.tipo === "compra"
              ? bruto.amount + com
              : o.tipo === "venta"
                ? bruto.amount - com
                : bruto.amount,
        };
        const v = tabla.convertir(neto, moneda, o.fecha);
        monto = { ...v, amount: v.amount * signo };
      }
      return {
        id: o.id,
        op: o,
        fecha: o.fecha,
        tipo: TIPOS_OP[o.tipo] ?? o.tipo,
        desc,
        plataforma: p?.nombre ?? "",
        cantidad,
        monto,
        activo: a,
      };
    });
}

/** Las más nuevas primero (y, en el mismo día, la última cargada arriba). */
export function masNuevas(ops: readonly Op[]): Op[] {
  return [...ops].sort((a, b) =>
    a.fecha === b.fecha ? (a.created_at < b.created_at ? 1 : -1) : a.fecha < b.fecha ? 1 : -1,
  );
}

/** Una fila de la lista de operaciones: una operación, o los intereses de un mes de una plataforma, juntos. */
export interface FilaLista extends Omit<FilaOp, "op"> {
  op: Op | null;
  /** Cuántos intereses junta (1 si es una operación sola). */
  pagos: number;
}

/**
 * Nexo paga intereses todos los días (dos por día: en USDT y en NEXO): en la lista van juntos, uno por plataforma
 * y mes, en el lugar del más nuevo. Un interés solo en su mes queda como es (y se puede editar).
 * Las filas vienen de la más nueva a la más vieja.
 */
export function conInteresesJuntos(filas: readonly FilaOp[]): FilaLista[] {
  const out: FilaLista[] = [];
  const juntos = new Map<string, FilaLista>();
  const cantidades = new Map<FilaLista, Cantidad>();
  for (const f of filas) {
    if (f.op.tipo !== "interes") {
      out.push({ ...f, pagos: 1 });
      continue;
    }
    const mm = mesDe(f.fecha);
    const clave = `${f.op.plataforma_id}|${mm}`;
    const fila = juntos.get(clave);
    if (!fila) {
      const nueva: FilaLista = { ...f, pagos: 1 };
      juntos.set(clave, nueva);
      cantidades.set(nueva, q(f.op.cantidad));
      out.push(nueva);
      continue;
    }
    fila.pagos += 1;
    cantidades.set(fila, (cantidades.get(fila) ?? 0n) + q(f.op.cantidad));
    if (fila.monto && f.monto)
      fila.monto = { ...fila.monto, amount: fila.monto.amount + f.monto.amount };
    if (fila.activo?.id !== f.activo?.id) fila.activo = null;
  }
  for (const fila of juntos.values()) {
    if (fila.pagos === 1) continue;
    const { mes } = partesDeMes(mesDe(fila.fecha));
    fila.op = null;
    fila.id = `intereses:${fila.id}`;
    fila.tipo = "Intereses";
    fila.desc = `Intereses de ${MESES[mes - 1]}`;
    // lo que sumó el mes, no cuántos pagos fueron («42 pagos» no decía nada)
    const total = cantidades.get(fila) ?? 0n;
    fila.cantidad =
      fila.activo && total > 0n ? `${formatoCantidad(total, 2)} ${fila.activo.ticker}` : "";
  }
  return out;
}

// ---------- un activo ----------

const UNO = 10n ** BigInt(DECIMALES_CANTIDAD);

/** Tu costo promedio en cada punto, de lo que tenías ese día: un libro por punto, que no depende de los precios. */
export function costosDe(
  datos: Datos,
  activoId: string,
  puntos: readonly Punto[],
  moneda: Currency,
  tabla: TablaDeCambio,
): (Money | null)[] {
  const ops = datos.operaciones.filter((o) => o.activo_id === activoId);
  return puntos.map((pt) => {
    try {
      const l = libros(
        ops.filter((o) => o.fecha <= pt.fecha),
        moneda,
        tabla,
      ).get(activoId);
      return l && l.cantidad > 0n
        ? { amount: (l.costo.amount * UNO) / l.cantidad, currency: moneda }
        : null;
    } catch {
      return null;
    }
  });
}

/** Precio de 1 y tu costo promedio en cada punto. Con precios en vivo, `tabla` y `costos` se pasan ya hechos. */
export function serieDeActivo(
  datos: Datos,
  mercado: Mercado,
  activoId: string,
  puntos: readonly Punto[],
  moneda: Currency,
  hoyF: Fecha,
  tabla: TablaDeCambio = tablaDe(mercado, hoyF),
  costos: readonly (Money | null)[] = costosDe(datos, activoId, puntos, moneda, tabla),
): { precio: Money | null; costoProm: Money | null }[] {
  const precio = precios(mercado, hoyF);
  return puntos.map((pt, i) => {
    // antes del primer cierre guardado no hay precio (el buscador devuelve el primero que hay)
    const dia = pt.rueda ?? pt.fecha;
    const pr0 = precio(activoId, dia, pt.ms);
    const pr = pr0?.fecha && pr0.fecha > pt.fecha ? null : pr0;
    const unidad = pr ? tabla.convertir(valorar(UNO, pr), moneda, dia) : null;
    return { precio: unidad, costoProm: costos[i] ?? null };
  });
}

export interface FilaLote {
  id: string;
  fecha: Fecha;
  desc: string;
  cantidad: string;
  /** Lo que pagaste por cada uno. */
  precio: Money | null;
  costo: Money;
  valor: Money;
  resultado: Money;
  pct: number | null;
}

/**
 * Las compras que seguís teniendo, de la más vieja a la más nueva (una venta saca primero de la más vieja).
 * Lo que llegó como interés en especie va junto, una fila por mes.
 */
export function lotesDe(libro: LibroDeActivo, precioUno: Money | null, dec: number): FilaLote[] {
  const mon = libro.costo.currency;
  const valorDeC = (c: Cantidad): Money =>
    precioUno
      ? { amount: (precioUno.amount * c) / UNO, currency: precioUno.currency }
      : { amount: 0n, currency: mon };
  const out: FilaLote[] = [];
  const porMes = new Map<string, FilaLote & { c: Cantidad }>();
  libro.lotes.forEach((l, i) => {
    if (l.cantidad <= 0n) return;
    if (l.origen === "interes") {
      const mm = mesDe(l.fecha);
      const { anio, mes } = partesDeMes(mm);
      const previo = porMes.get(mm);
      const c = (previo?.c ?? 0n) + l.cantidad;
      const costo: Money = { amount: (previo?.costo.amount ?? 0n) + l.costo.amount, currency: mon };
      const fila = {
        id: `int-${mm}`,
        fecha: previo?.fecha ?? l.fecha,
        desc: `Intereses de ${MESES[mes - 1]} ${anio}`,
        cantidad: formatoCantidad(c, dec),
        precio: null,
        costo,
        valor: valorDeC(c),
        resultado: { amount: 0n, currency: mon },
        pct: null,
        c,
      };
      if (!previo) out.push(fila);
      porMes.set(mm, fila);
      return;
    }
    const { anio, mes, dia } = partesDeFecha(l.fecha);
    const valor = valorDeC(l.cantidad);
    out.push({
      id: `lote-${i}`,
      fecha: l.fecha,
      desc: `${dia} ${CORTO[mes - 1]} ${anio}`,
      cantidad:
        l.cantidad < l.cantidadInicial
          ? `${formatoCantidad(l.cantidad, dec)} de ${formatoCantidad(l.cantidadInicial, dec)}`
          : formatoCantidad(l.cantidad, dec),
      precio: { amount: (l.costo.amount * UNO) / l.cantidad, currency: mon },
      costo: l.costo,
      valor,
      resultado: { amount: valor.amount - l.costo.amount, currency: mon },
      pct: porciento(valor.amount - l.costo.amount, l.costo.amount),
    });
  });
  // los intereses juntos: las filas del array apuntan a la versión vieja; se reemplazan por la última
  return out.map((f) => {
    if (!f.id.startsWith("int-")) return f;
    const j = porMes.get(f.id.slice(4)) as FilaLote & { c: Cantidad };
    const { c: _c, ...fila } = j;
    return {
      ...fila,
      resultado: { amount: fila.valor.amount - fila.costo.amount, currency: mon },
      pct: porciento(fila.valor.amount - fila.costo.amount, fila.costo.amount),
    };
  });
}
