import { borrar, type Cambio, crear, editar, type Fila } from "../../data";
import {
  type Cantidad,
  type Currency,
  DECIMALES_CANTIDAD,
  DECIMALS,
  type Fecha,
  cantidad as leerCantidad,
  type Money,
  mesDe,
  money,
  partesDeFecha,
  valorar,
} from "../../domain";
import { aDecimal } from "../ds/cuenta";
import { MESES } from "../formato";
import {
  type ActivoF,
  CLASES,
  type Datos,
  decimalesDe,
  formatoCantidad,
  libros,
  type Mercado,
  type Op,
  type PlataformaF,
  precios,
  tablaDe,
  tenenciasEn,
  texto,
} from "../inversiones";

/**
 * Panel de operaciones de inversión (canvas: CargarOperacion.dc.html): compra, venta, cobro y mover plata, para
 * cargar y para editar. La lógica pura: el formulario, «Así queda» (con el motor, sobre todas tus operaciones) y los
 * cambios que se guardan.
 *
 * Cómo se guarda cada cosa (lo mismo que entiende la migración, `scripts/migracion/inversiones/libro.ts`):
 * - En una plataforma tradicional hay efectivo (pesos): comprar lo baja, vender y cobrar lo suben.
 * - En cripto todo es un activo, también el USDT: comprar BTC es una compra de BTC y una venta de USDT (la venta va
 *   como parte de la compra, `parte_de`); vender es al revés. Depositar o retirar es entrar o sacar USDT.
 * - Retirar (o vender y retirar la plata) es un retiro con su cuenta (`medio_id`) y un ingreso en Movimientos
 *   (`operacion_id`), que suma a los ingresos del mes. El retiro de una venta es parte de la venta.
 * - Una plataforma en la que nunca cargaste un depósito no lleva la cuenta de su plata: lo que le falta a una compra entra
 *   con ella, como depósito y parte (`parte_de`). Sin eso, la primera compra dejaba pesos en negativo o no se podía cargar.
 * - Al editar, la operación principal conserva su id; sus partes y sus ingresos se rehacen.
 */

export type TipoForm = "compra" | "venta" | "cobro" | "mover";
export type TipoCobro = "dividendo" | "interes" | "cupon";
export type TipoMover = "depositar" | "retirar" | "pasar";

export interface FormOp {
  tipo: TipoForm;
  cobro: TipoCobro;
  mover: TipoMover;
  plataforma: string;
  fecha: Fecha;
  /** Id de `activos`, o `nuevo:TICKER` para uno del mercado que todavía no está en el catálogo. */
  activo: string | null;
  /** Como la escribiste («1.234,5»). */
  cantidad: string;
  /** En la moneda de la plataforma; null = el de hoy. */
  precio: number | null;
  comision: number | null;
  monto: number | null;
  cuenta: string | null;
  hacia: string | null;
  plata: "queda" | "retiro";
  nota: string;
}

/** Un activo del mercado que todavía no está en el catálogo (se crea al guardar). */
export interface Nuevo {
  ticker: string;
  nombre: string;
  clase: string;
  /** Precio de hoy de 1, en la moneda de la plataforma. */
  precio: string | null;
  coingecko?: string;
}

export interface Contexto {
  datos: Datos;
  mercado: Mercado;
  hoyF: Fecha;
  /** La operación que se edita, con sus partes (vacío al cargar una nueva). */
  original: readonly Op[];
  /** Los ingresos de Movimientos que salieron de la original. */
  ingresos: readonly Fila<"movimientos">[];
  nuevos: ReadonlyMap<string, Nuevo>;
  cuentas: readonly { id: string; nombre: string }[];
}

/** Qué abre el panel. */
export type BaseOperacion =
  { kind: "nuevo"; plataforma?: string; activo?: string; tipo?: TipoForm } | { kind: "op"; op: Op };

// ---------- la plataforma ----------

export const esCripto = (p: PlataformaF | undefined) => p?.tipo === "cripto";

/** En qué moneda opera una plataforma: pesos en una tradicional; en cripto, la de sus operaciones (Binance, USDT). */
export function monedaDe(p: PlataformaF | undefined, ops: readonly Op[]): Currency {
  if (!esCripto(p)) return "ARS";
  const cuenta = new Map<string, number>();
  for (const o of ops)
    if (o.plataforma_id === p?.id && o.moneda !== "ARS")
      cuenta.set(o.moneda, (cuenta.get(o.moneda) ?? 0) + 1);
  const mas = [...cuenta].sort((a, b) => b[1] - a[1])[0];
  return (mas?.[0] as Currency | undefined) ?? "USD";
}

/** En qué moneda se muestra (el USDT, como dólares). */
export const vistaDe = (m: Currency): Currency => (m === "ARS" ? "ARS" : "USD");

export const usdtDe = (activos: readonly ActivoF[]) =>
  activos.find((a) => a.ticker === "USDT") ?? null;

// ---------- números del formulario ----------

/** «1.234,5» → «1234.5»; null si no es un número. */
export function leerTexto(s: string): string | null {
  const t = s.trim();
  if (!t) return null;
  // «1.234,5» y «1.500» (miles con punto); «0.5» o «2.75» con punto decimal también se entienden
  const normal = aDecimal(t);
  if (!/^\d+(\.\d+)?$/.test(normal)) return null;
  const [e = "0", d = ""] = normal.split(".");
  return d ? `${e}.${d.slice(0, DECIMALES_CANTIDAD)}` : e;
}

/** Un número de un AmountInput, como Money (redondeado a 2 decimales, como se escribe). */
export function plataDe(n: number | null, moneda: Currency): Money | null {
  if (n === null || !Number.isFinite(n)) return null;
  return money(n.toFixed(2), moneda);
}

/** Money → string decimal para la base. */
export function aTexto(m: Money): string {
  const d = DECIMALS[m.currency];
  const neg = m.amount < 0n;
  const s = (neg ? -m.amount : m.amount).toString().padStart(d + 1, "0");
  const r = d ? `${s.slice(0, -d)}.${s.slice(-d)}` : s;
  return neg ? `-${r}` : r;
}

const conMoneda = (m: Money, c: Currency): Money => {
  if (m.currency === c) return m;
  // misma plata en otra unidad (USDT ↔ USD, 1 a 1): se corre la coma
  const dif = DECIMALS[c] - DECIMALS[m.currency];
  const amount = dif >= 0 ? m.amount * 10n ** BigInt(dif) : m.amount / 10n ** BigInt(-dif);
  return { amount, currency: c };
};

const cero = (c: Currency): Money => ({ amount: 0n, currency: c });

// ---------- de una operación al formulario ----------

export function formDe(base: BaseOperacion, ctx: Contexto): FormOp {
  const plats = ctx.datos.plataformas.filter((p) => !p.borrada_at);
  const vacio: FormOp = {
    tipo: "compra",
    cobro: "dividendo",
    mover: "depositar",
    plataforma: plats[0]?.id ?? "",
    fecha: ctx.hoyF,
    activo: null,
    cantidad: "",
    precio: null,
    comision: null,
    monto: null,
    cuenta: ctx.cuentas[0]?.id ?? null,
    hacia: null,
    plata: "queda",
    nota: "",
  };
  if (base.kind === "nuevo") {
    const plataforma = base.plataforma ?? vacio.plataforma;
    const p = plats.find((x) => x.id === plataforma);
    return {
      ...vacio,
      plataforma,
      tipo: base.tipo ?? "compra",
      cobro: esCripto(p) ? "interes" : "dividendo",
      activo: base.activo ?? null,
      hacia: plats.find((x) => x.id !== plataforma && x.tipo === p?.tipo)?.id ?? null,
    };
  }
  const o = base.op;
  const p = plats.find((x) => x.id === o.plataforma_id);
  const vista = vistaDe(o.moneda as Currency);
  const num = (s: string | null) =>
    s === null ? null : Number(aTexto(conMoneda(money(s, o.moneda as Currency), vista)));
  const partes = ctx.original.filter((x) => x.parte_de === o.id);
  const retiro = partes.find((x) => x.tipo === "retiro");
  const cant = o.cantidad === null ? "" : texto(leerCantidad(o.cantidad)).replace(".", ",");
  const f: FormOp = {
    ...vacio,
    plataforma: o.plataforma_id,
    fecha: o.fecha,
    activo: o.activo_id,
    nota: o.nota ?? "",
    cobro: esCripto(p) ? "interes" : "dividendo",
    hacia: plats.find((x) => x.id !== o.plataforma_id && x.tipo === p?.tipo)?.id ?? null,
  };
  switch (o.tipo) {
    case "compra":
    case "venta": {
      const c = o.cantidad ? leerCantidad(o.cantidad) : 0n;
      const monto = money(o.monto, o.moneda as Currency);
      // precio de 1 = monto / cantidad, en la unidad de la vista
      const precio =
        c > 0n
          ? Number(
              aTexto({
                amount: (conMoneda(monto, vista).amount * 10n ** BigInt(DECIMALES_CANTIDAD)) / c,
                currency: vista,
              }),
            )
          : null;
      return {
        ...f,
        tipo: o.tipo,
        cantidad: cant,
        precio,
        comision: num(o.comision),
        plata: retiro ? "retiro" : "queda",
        cuenta: retiro?.medio_id ?? f.cuenta,
      };
    }
    case "dividendo":
    case "interes":
    case "cupon":
      return { ...f, tipo: "cobro", cobro: o.tipo, monto: num(o.monto) };
    case "deposito":
    case "retiro":
      return {
        ...f,
        tipo: "mover",
        mover: o.tipo === "deposito" ? "depositar" : "retirar",
        monto: num(o.monto),
        cuenta: o.medio_id ?? f.cuenta,
        activo: null,
      };
    case "transferencia":
      return {
        ...f,
        tipo: "mover",
        mover: "pasar",
        monto: num(o.monto),
        hacia: o.plataforma_destino_id,
        activo: null,
      };
    default:
      return f;
  }
}

// ---------- la plata de una plataforma ----------

type Tenido = ReturnType<typeof tenenciasEn>[number] extends Map<string, infer T> ? T : never;

/** Lo disponible para comprar: el efectivo de una tradicional, el USDT de una cripto. */
function disponibleEn(
  t: Tenido | undefined,
  cripto: boolean,
  usdt: ActivoF | null,
  V: Currency,
): Money {
  if (!cripto) return { amount: t?.efectivo.get("ARS") ?? 0n, currency: "ARS" };
  const c = (usdt && t?.activos.get(usdt.id)) || 0n;
  return {
    amount: (c * 10n ** BigInt(DECIMALS[V])) / 10n ** BigInt(DECIMALES_CANTIDAD),
    currency: V,
  };
}

/**
 * Lo que entra junto con una compra: lo que le falta para pagarla, solo si en esa plataforma nunca cargaste un depósito
 * (ni le pasaste plata). Cuenta lo que quedaba ese día y lo que ya gastaste después, así una compra vieja no deja en
 * negativo a las que siguen.
 */
function aporteDe(
  neto: Money,
  f: FormOp,
  ctx: Contexto,
  cripto: boolean,
  usdt: ActivoF | null,
): Money | null {
  const { datos, original } = ctx;
  const deOriginal = new Set(original.map((o) => o.id));
  const resto = datos.operaciones.filter((o) => !deOriginal.has(o.id));
  const entraSola = (o: Op) =>
    !o.parte_de &&
    ((o.tipo === "deposito" && o.plataforma_id === f.plataforma) ||
      (o.tipo === "transferencia" && o.plataforma_destino_id === f.plataforma));
  const yaTraia = original.some((o) => o.parte_de && o.tipo === "deposito");
  if (!yaTraia && resto.some(entraSola)) return null;
  const fechas = [
    ...new Set([f.fecha, ...resto.map((o) => o.fecha).filter((d) => d > f.fecha)]),
  ].sort();
  let queda: bigint | null = null;
  for (const foto of tenenciasEn(resto, datos.plataformas, fechas)) {
    const hay = disponibleEn(foto.get(f.plataforma), cripto, usdt, neto.currency).amount;
    if (queda === null || hay < queda) queda = hay;
  }
  const falta = neto.amount - (queda !== null && queda > 0n ? queda : 0n);
  return falta > 0n ? { amount: falta, currency: neto.currency } : null;
}

// ---------- el formulario a operaciones ----------

export interface Grupo {
  principal: Op;
  partes: Op[];
  ingresos: Fila<"movimientos">[];
  /** Activo nuevo del mercado, que se crea antes. */
  activoNuevo: ActivoF | null;
}

export interface Ids {
  principal: string;
  nueva: () => string;
  creada: string;
}

function activoNuevoDe(n: Nuevo, moneda: Currency, id: string, creada: string): ActivoF {
  const ids: Record<string, string> = n.coingecko
    ? { coingecko: n.coingecko }
    : { data912: n.ticker, parqet: n.ticker };
  return {
    id,
    ticker: n.ticker,
    nombre: n.nombre,
    clase: n.clase,
    moneda: n.clase === "cripto" || n.clase === "stable" ? "USD" : moneda,
    logo_url: null,
    ids_proveedor: ids,
    created_at: creada,
  };
}

const opVacia = (id: string, f: FormOp, moneda: Currency, creada: string): Op => ({
  id,
  plataforma_id: f.plataforma,
  tipo: "compra",
  fecha: f.fecha,
  activo_id: null,
  cantidad: null,
  monto: "0",
  moneda,
  comision: null,
  plataforma_destino_id: null,
  cantidad_destino: null,
  tipo_cambio: null,
  origen: "manual",
  origen_ref: null,
  nota: f.nota.trim() || null,
  medio_id: null,
  parte_de: null,
  created_at: creada,
});

/** Lo que el formulario guardaría, o null si falta algo para armarlo. */
export function grupoDe(f: FormOp, ctx: Contexto, ids: Ids, original: Op | null): Grupo | null {
  const { datos } = ctx;
  const p = datos.plataformas.find((x) => x.id === f.plataforma);
  if (!p) return null;
  const cripto = esCripto(p);
  const M = original ? (original.moneda as Currency) : monedaDe(p, datos.operaciones);
  const V = vistaDe(M);
  const usdt = usdtDe(datos.activos);
  const precioDe = precios(ctx.mercado, ctx.hoyF);
  const tabla = tablaDe(ctx.mercado, ctx.hoyF);

  // el activo (o uno nuevo del mercado)
  let activo: ActivoF | null = f.activo
    ? (datos.activos.find((a) => a.id === f.activo) ?? null)
    : null;
  let activoNuevo: ActivoF | null = null;
  if (f.activo?.startsWith("nuevo:")) {
    const n = ctx.nuevos.get(f.activo);
    if (n) {
      activoNuevo = activoNuevoDe(n, M, ids.nueva(), ids.creada);
      activo = activoNuevo;
    }
  }

  const base = (id: string): Op => {
    const o = opVacia(id, f, M, ids.creada);
    // al editar, lo que no se toca queda como estaba (origen, ref de la importación)
    return original && id === original.id
      ? {
          ...o,
          origen: original.origen,
          origen_ref: original.origen_ref,
          created_at: original.created_at,
        }
      : o;
  };
  const enM = (m: Money) => aTexto(conMoneda(m, M));
  const partes: Op[] = [];
  const ingresos: Fila<"movimientos">[] = [];
  const mes = mesDe(f.fecha);
  const ingreso = (opId: string, monto: Money, descripcion: string): Fila<"movimientos"> => ({
    id: ids.nueva(),
    tipo: "ingreso",
    descripcion,
    fecha: f.fecha,
    hora: null,
    monto: aTexto(conMoneda(monto, V)),
    moneda: V,
    medio_id: f.cuenta,
    pagado_por: null,
    reparto: "mio",
    reparto_con: [],
    solo_mio: null,
    es_daily: false,
    mes_impacto: mes,
    estado: "confirmado",
    origen: "inversiones",
    origen_ref: null,
    nota: null,
    operacion_id: opId,
    canal: null,
    created_at: ids.creada,
  });
  /** USDT de una plataforma cripto: la parte que acompaña a una compra o una venta. */
  const parteUsdt = (
    tipo: "compra" | "venta" | "deposito" | "retiro",
    monto: Money,
    extra: Partial<Op> = {},
  ): Op | null => {
    if (!usdt) return null;
    const m = conMoneda(monto, M);
    return {
      ...base(ids.nueva()),
      tipo,
      activo_id: usdt.id,
      cantidad: aTexto(conMoneda(m, "USDT")),
      monto: aTexto(m),
      parte_de: ids.principal,
      ...extra,
    };
  };

  if (f.tipo === "compra" || f.tipo === "venta") {
    if (!activo) return null;
    const cantTxt = leerTexto(f.cantidad);
    if (!cantTxt) return null;
    const c = leerCantidad(cantTxt);
    if (c <= 0n) return null;
    const pr =
      f.precio !== null ? plataDe(f.precio, V) : precioHoy(activo, ctx, V, precioDe, tabla);
    if (!pr || pr.amount <= 0n) return null;
    const bruto = valorar(c, { moneda: V, porUnidad: aTexto(pr) });
    const com = plataDe(f.comision, V) ?? cero(V);
    const principal: Op = {
      ...base(ids.principal),
      tipo: f.tipo,
      activo_id: activo.id,
      cantidad: cantTxt,
      monto: enM(bruto),
      comision: com.amount > 0n ? enM(com) : null,
    };
    const neto: Money = {
      amount: f.tipo === "compra" ? bruto.amount + com.amount : bruto.amount - com.amount,
      currency: V,
    };
    if (cripto && activo.id !== usdt?.id) {
      const u = parteUsdt(f.tipo === "compra" ? "venta" : "compra", neto);
      if (u) partes.push(u);
    }
    const aporte =
      f.tipo === "compra" && activo.id !== usdt?.id ? aporteDe(neto, f, ctx, cripto, usdt) : null;
    if (aporte) {
      const d: Op | null = cripto
        ? parteUsdt("deposito", aporte)
        : {
            ...base(ids.nueva()),
            tipo: "deposito",
            monto: enM(aporte),
            parte_de: ids.principal,
          };
      if (d) partes.push(d);
    }
    if (f.tipo === "venta" && f.plata === "retiro") {
      const r: Op = cripto
        ? (parteUsdt("retiro", neto, { medio_id: f.cuenta }) as Op)
        : {
            ...base(ids.nueva()),
            tipo: "retiro",
            monto: enM(neto),
            medio_id: f.cuenta,
            parte_de: ids.principal,
          };
      if (r) {
        partes.push(r);
        ingresos.push(ingreso(r.id, neto, `Venta de ${activo.nombre}`));
      }
    }
    return { principal, partes, ingresos, activoNuevo };
  }

  const monto = plataDe(f.monto, V);
  if (!monto || monto.amount <= 0n) return null;

  if (f.tipo === "cobro") {
    if (!activo) return null;
    const principal: Op = {
      ...base(ids.principal),
      tipo: f.cobro,
      activo_id: activo.id,
      monto: enM(monto),
    };
    // en cripto se cobra en especie: la cantidad sale del precio de hoy
    if (cripto) {
      const pr = precioHoy(activo, ctx, V, precioDe, tabla);
      if (!pr || pr.amount <= 0n) return null;
      const c = (monto.amount * 10n ** BigInt(DECIMALES_CANTIDAD)) / pr.amount;
      principal.cantidad = texto(c);
    }
    return { principal, partes, ingresos, activoNuevo };
  }

  // mover plata
  if (f.mover === "pasar") {
    if (!f.hacia || f.hacia === f.plataforma) return null;
    const principal: Op = {
      ...base(ids.principal),
      tipo: "transferencia",
      monto: enM(monto),
      plataforma_destino_id: f.hacia,
    };
    if (cripto && usdt) {
      const q = aTexto(conMoneda(conMoneda(monto, M), "USDT"));
      principal.activo_id = usdt.id;
      principal.cantidad = q;
      principal.cantidad_destino = q;
    }
    return { principal, partes, ingresos, activoNuevo };
  }
  const tipo = f.mover === "depositar" ? "deposito" : "retiro";
  const principal: Op = { ...base(ids.principal), tipo, monto: enM(monto), medio_id: f.cuenta };
  if (cripto && usdt) {
    principal.activo_id = usdt.id;
    principal.cantidad = aTexto(conMoneda(conMoneda(monto, M), "USDT"));
  }
  if (tipo === "retiro") ingresos.push(ingreso(principal.id, monto, `Retiro de ${p.nombre}`));
  return { principal, partes, ingresos, activoNuevo };
}

/** El precio de hoy de 1, en la moneda en que se muestra la plataforma. */
export function precioHoy(
  a: ActivoF,
  ctx: Contexto,
  V: Currency,
  precioDe = precios(ctx.mercado, ctx.hoyF),
  tabla = tablaDe(ctx.mercado, ctx.hoyF),
): Money | null {
  if (a.ticker === "USDT") return money("1", V);
  const nuevo = [...ctx.nuevos.values()].find((n) => n.ticker === a.ticker);
  const pr =
    precioDe(a.id, ctx.hoyF) ?? (nuevo?.precio ? { moneda: V, porUnidad: nuevo.precio } : null);
  if (!pr) return null;
  const uno = valorar(10n ** BigInt(DECIMALES_CANTIDAD), pr);
  return conMoneda(tabla.convertir(uno, V, ctx.hoyF), V);
}

// ---------- «Así queda» ----------

export interface Linea {
  label: string;
  /** Plata (con signo si `signo`) o un texto. */
  value: Money | string;
  signo?: boolean;
  /** Texto antes de la plata («Te faltan»). */
  antes?: string;
}

export interface Calculo {
  grupo: Grupo | null;
  errores: Partial<
    Record<"plataforma" | "activo" | "cantidad" | "precio" | "monto" | "hacia", string>
  >;
  resumen: Linea[];
  /** Moneda en que se muestra. */
  moneda: Currency;
  /** Cuánto del activo tenés en la plataforma, sin la operación que editás. */
  tenes: Cantidad;
  /** Precio de hoy de 1 del activo elegido. */
  precio: Money | null;
  activo: ActivoF | null;
  /** Lo que el título y el aviso dicen («la compra de Meta»). */
  que: string;
}

const ARTICULO: Record<string, string> = {
  compra: "la compra",
  venta: "la venta",
  transferencia: "la transferencia",
  deposito: "el depósito",
  retiro: "el retiro",
  dividendo: "el dividendo",
  interes: "el interés",
  cupon: "el cupón",
};

/** «la compra de Meta», «el depósito». */
export function queEs(o: Op, activo: ActivoF | null): string {
  const art = ARTICULO[o.tipo] ?? "la operación";
  const mover = o.tipo === "deposito" || o.tipo === "retiro" || o.tipo === "transferencia";
  return mover || !activo ? art : `${art} de ${activo.nombre}`;
}

export function calcular(f: FormOp, ctx: Contexto, ids: Ids): Calculo {
  const { datos } = ctx;
  const p = datos.plataformas.find((x) => x.id === f.plataforma);
  const original = ctx.original.find((o) => !o.parte_de) ?? null;
  const M = original ? (original.moneda as Currency) : monedaDe(p, datos.operaciones);
  const V = vistaDe(M);
  const cripto = esCripto(p);
  const usdt = usdtDe(datos.activos);
  const errores: Calculo["errores"] = {};
  const precioDe = precios(ctx.mercado, ctx.hoyF);
  const tabla = tablaDe(ctx.mercado, ctx.hoyF);

  let activo: ActivoF | null = f.activo
    ? (datos.activos.find((a) => a.id === f.activo) ?? null)
    : null;
  const nuevo = f.activo ? ctx.nuevos.get(f.activo) : undefined;
  if (!activo && nuevo) activo = activoNuevoDe(nuevo, M, "nuevo", ids.creada);

  // todo lo tuyo sin la operación que editás, y con lo que el formulario guardaría
  const sacar = new Set(ctx.original.map((o) => o.id));
  const resto = datos.operaciones.filter((o) => !sacar.has(o.id));
  const grupo = grupoDe(f, ctx, ids, original);
  const nuevas = grupo ? [grupo.principal, ...grupo.partes] : [];
  // biome-ignore lint/complexity/useMathMinMax: son fechas en texto, Math.max daría NaN
  const dia = f.fecha > ctx.hoyF ? f.fecha : ctx.hoyF;
  const [antes, despues] = [resto, [...resto, ...nuevas]].map((ops) =>
    tenenciasEn(ops, datos.plataformas, [dia])[0]?.get(f.plataforma),
  );
  const cantDe = (t: typeof antes, id: string | undefined) =>
    id ? (t?.activos.get(id) ?? 0n) : 0n;
  const tenes = cantDe(antes, activo?.id);
  // uno del mercado que se crea al guardar lleva en las operaciones el id con que se va a crear
  const vaATener = cantDe(despues, grupo?.activoNuevo?.id ?? activo?.id);
  const precio = activo ? precioHoy(activo, ctx, V, precioDe, tabla) : null;

  const disponible = (t: typeof antes) => disponibleEn(t, cripto, usdt, V);

  // validaciones
  const tick = activo?.ticker ?? "";
  const dec = activo ? decimalesDe(activo.clase) : 2;
  if (!p) errores.plataforma = "Elegí una plataforma";
  if ((f.tipo === "compra" || f.tipo === "venta" || f.tipo === "cobro") && !activo)
    errores.activo = "Elegí un activo";
  if (f.tipo === "compra" || f.tipo === "venta") {
    const t = leerTexto(f.cantidad);
    if (!t || leerCantidad(t) <= 0n)
      errores.cantidad = f.cantidad.trim() ? "Revisá la cantidad" : "Poné cuántos";
    else if (f.tipo === "venta" && leerCantidad(t) > tenes)
      errores.cantidad = tenes > 0n ? `Tenés ${formatoCantidad(tenes, dec)}` : `No tenés ${tick}`;
    if (f.precio === null && !precio) errores.precio = "Poné el precio";
  } else if (!f.monto || f.monto <= 0) errores.monto = "Poné el monto";
  if (f.tipo === "mover" && f.mover === "pasar" && !f.hacia)
    errores.hacia = "Elegí a qué plataforma";

  // en cripto no se puede gastar USDT que no hay (el motor no vende lo que no tenés)
  if (cripto && grupo && !Object.keys(errores).length) {
    const tocados = new Set(nuevas.map((o) => o.activo_id).filter(Boolean) as string[]);
    const ops = [...resto, ...nuevas].filter((o) => o.activo_id && tocados.has(o.activo_id));
    try {
      libros(ops, V, tabla);
    } catch {
      const falta = `Tenés ${formatoCantidad(cantDe(antes, usdt?.id), 2)} USDT en ${p?.nombre ?? ""}`;
      if (f.tipo === "compra") errores.cantidad = falta;
      else errores.monto = falta;
    }
    const sobra = disponible(despues);
    if (!errores.cantidad && !errores.monto && sobra.amount < 0n) {
      const falta = `Tenés ${formatoCantidad(cantDe(antes, usdt?.id), 2)} USDT en ${p?.nombre ?? ""}`;
      if (f.tipo === "compra") errores.cantidad = falta;
      else errores.monto = falta;
    }
  }

  const resumen: Linea[] = [];
  const queda = () => {
    if (!p) return;
    const d = disponible(despues);
    resumen.push(
      d.amount < 0n
        ? {
            label: `Te queda en ${p.nombre}`,
            value: { ...d, amount: -d.amount },
            antes: "Te faltan ",
          }
        : { label: `Te queda en ${p.nombre}`, value: d },
    );
  };
  const pesos = (m: Money) => {
    if (V === "ARS" || m.amount === 0n) return;
    resumen.push({ label: "En pesos, al MEP de hoy", value: tabla.convertir(m, "ARS", ctx.hoyF) });
  };
  const mesTxt = MESES[partesDeFecha(f.fecha).mes - 1] ?? "";
  const cuenta = ctx.cuentas.find((c) => c.id === f.cuenta)?.nombre;
  const aIngresos = `Ingresos de ${mesTxt}${cuenta ? `, en ${cuenta}` : ""}`;
  const vasATener = (c: Cantidad) =>
    c > 0n ? `${formatoCantidad(c, dec)} ${tick}` : `Ya no te queda ${tick}`;

  const principal = grupo?.principal ?? null;
  const total = (): Money => {
    if (!principal) return cero(V);
    const m = conMoneda(money(principal.monto, M), V);
    const com = principal.comision ? conMoneda(money(principal.comision, M), V).amount : 0n;
    return {
      ...m,
      amount:
        principal.tipo === "compra"
          ? m.amount + com
          : principal.tipo === "venta"
            ? m.amount - com
            : m.amount,
    };
  };

  if (f.tipo === "compra") {
    const t = total();
    resumen.push({ label: "Pagás", value: { ...t, amount: -t.amount }, signo: true });
    pesos(t);
    queda();
    if (activo && (vaATener || tenes))
      resumen.push({ label: "Vas a tener", value: vasATener(vaATener || tenes) });
    if (grupo && activo) {
      const ops = [...resto, ...nuevas].filter((o) => o.activo_id === grupo.principal.activo_id);
      try {
        const l = libros(ops, V, tabla).get(grupo.principal.activo_id as string);
        // el libro es uno por activo (el costo viaja con el lote si lo pasás de plataforma):
        // si también lo tenés en otra, el promedio es el de todo lo que tenés
        const enOtras = l ? l.cantidad !== vaATener : false;
        if (l && l.cantidad > 0n)
          resumen.push({
            label: enOtras ? `Costo promedio de todo tu ${tick}` : "Tu costo promedio",
            value: {
              amount: (l.costo.amount * 10n ** BigInt(DECIMALES_CANTIDAD)) / l.cantidad,
              currency: V,
            },
          });
      } catch {
        // sin costo promedio si el motor no puede armarlo
      }
    }
  } else if (f.tipo === "venta") {
    const t = total();
    resumen.push({ label: "Cobrás", value: t, signo: true });
    pesos(t);
    let ganancia: Money | null = null;
    if (grupo && activo && !errores.cantidad) {
      const id = activo.id;
      try {
        const ops = (xs: readonly Op[]) => xs.filter((o) => o.activo_id === id);
        const real = (xs: readonly Op[]) =>
          (libros(ops(xs), V, tabla).get(id)?.ventas ?? []).reduce(
            (s, v) => s + v.resultado.amount,
            0n,
          );
        ganancia = { amount: real([...resto, ...nuevas]) - real(resto), currency: V };
      } catch {
        ganancia = null;
      }
    }
    if (ganancia)
      resumen.push({
        label: ganancia.amount < 0n ? "Pérdida realizada" : "Ganancia realizada",
        value: ganancia,
        signo: true,
      });
    if (f.plata === "retiro") resumen.push({ label: "Va a", value: aIngresos });
    else {
      if (p) resumen.push({ label: "Va a", value: `Lo que tenés en ${p.nombre}` });
      queda();
    }
    if (activo)
      resumen.push({
        label: "Vas a tener",
        value: vasATener(grupo ? vaATener : tenes),
      });
  } else if (f.tipo === "cobro") {
    const t = total();
    resumen.push({ label: "Ganancia", value: t, signo: true });
    pesos(t);
    resumen.push({ label: "Suma a", value: "Dividendos e intereses" });
    queda();
  } else if (f.mover === "depositar") {
    if (cuenta) resumen.push({ label: "Sale de", value: cuenta });
    queda();
  } else if (f.mover === "retirar") {
    const t = total();
    resumen.push({ label: "Va a", value: aIngresos });
    pesos(t);
    queda();
  } else {
    const hacia = datos.plataformas.find((x) => x.id === f.hacia);
    resumen.push({ label: "Movimiento interno", value: "No es ganancia ni gasto" });
    queda();
    if (hacia) resumen.push({ label: `Llega a ${hacia.nombre}`, value: total() });
  }

  return {
    grupo,
    errores,
    resumen,
    moneda: V,
    tenes,
    precio,
    activo,
    que: principal ? queEs(principal, activo) : "la operación",
  };
}

// ---------- guardar y borrar ----------

/**
 * Los cambios de guardar (el activo nuevo va antes y aparte: es del catálogo, no se deshace). Al editar, se borran los ingresos y las partes viejas, se edita
 * la principal (con su id) y se crean las partes y los ingresos nuevos. Ese orden también sirve al deshacer (al revés).
 */
export function cambiosDe(g: Grupo, ctx: Contexto): Cambio[] {
  const out: Cambio[] = [];
  const original = ctx.original.find((o) => o.id === g.principal.id);
  for (const m of ctx.ingresos) out.push(borrar("movimientos", m));
  for (const o of ctx.original) if (o.parte_de) out.push(borrar("operaciones", o));
  out.push(
    original ? editar("operaciones", original, g.principal) : crear("operaciones", g.principal),
  );
  for (const o of g.partes) out.push(crear("operaciones", o));
  for (const m of g.ingresos) out.push(crear("movimientos", m));
  return out;
}

/** Borrar una operación con sus partes y sus ingresos. */
export function borrarCambios(ctx: Contexto): Cambio[] {
  const out: Cambio[] = [];
  for (const m of ctx.ingresos) out.push(borrar("movimientos", m));
  for (const o of ctx.original) if (o.parte_de) out.push(borrar("operaciones", o));
  for (const o of ctx.original) if (!o.parte_de) out.push(borrar("operaciones", o));
  return out;
}

/** «Compra de Meta», «Depósito»: el título del panel al editar. */
export function tituloDe(o: Op, activo: ActivoF | null): string {
  const q = queEs(o, activo).replace(/^(la|el) /, "");
  return q.charAt(0).toUpperCase() + q.slice(1);
}

/** Las clases que se compran en cada tipo de plataforma, con el título de su grupo en la lista. */
export const GRUPOS_DE_CLASE: Record<string, string> = {
  cedear: "CEDEARs",
  accion: "Acciones",
  bono: "Bonos",
  on: "ONs",
  fci: "Fondos",
  caucion: "Cauciones",
  cripto: "Cripto",
  stable: "Stables",
};

export const claseCripto = (c: string) => c === "cripto" || c === "stable";
export { CLASES };
