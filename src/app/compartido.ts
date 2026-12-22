/**
 * Cuentas compartidas (una por persona): las líneas de la cuenta con una o varias personas, el saldo corrido, lo que
 * viene, las cuotas y fijos de cada uno y la lista de la imagen para compartir. Todo sale del motor
 * (`efectoDeGasto`, `efectoDePago`) a través de `gastosCompartidosDe` y `pagosDe`: lo que la pantalla muestra
 * cierra con `cuentaAl`.
 */
import { type DatosCompartidos, type Fila, gastosCompartidosDe, pagosDe } from "../data";
import {
  add,
  type Currency,
  efectoDeGasto,
  efectoDePago,
  type Fecha,
  type Mes,
  type Money,
  mesDe,
  miParte,
  neg,
  partesDeFecha,
  sum,
  sumarMeses,
  YO,
  zero,
} from "../domain";
import { fechaCorta, MESES, nombreMes } from "./formato";
import { diaDePago } from "./panel/formulario";

export type Persona = Pick<Fila<"personas">, "id" | "nombre" | "daily_suma_a_cuenta">;

export interface Linea {
  id: string;
  /** Mes en que suma a la cuenta (el de impacto, el de la cuota o el del pago). */
  mes: Mes;
  fecha: Fecha;
  /** Cuándo se cargó: desempata dos líneas del mismo día. */
  creado: string;
  desc: string;
  /** La cuota («2/6»). */
  pre: string | null;
  /** «Vos» o el nombre de quien pagó. */
  pago: string;
  /** «Mitad», «En 3», «Todo de Agos», «Todo tuyo»; vacío en un pago. */
  reparto: string;
  /** Tu parte, en negativo (lo que suma a tu gasto). `null` en un pago: no es gasto. */
  parte: Money | null;
  /** Lo que mueve en la cuenta con cada persona; solo las que toca. */
  efectos: Readonly<Record<string, Money>>;
  /** De dónde sale: los fijos y las cuotas se agrupan por su fijo o su plan. */
  fuente: { kind: "mov" | "fijo" | "plan" | "pago"; id: string };
  /** Un plan: cuántas cuotas y la última. Un fijo: su último mes (null si sigue). */
  serie?: { de: number | null; hasta: Mes | null };
  /** El pago, para editarlo o borrarlo. */
  pagoFila?: Fila<"pagos_entre_personas">;
}

type ConReparto = { reparto: string; reparto_con: string[] };

function textoReparto(f: ConReparto, partes: number, nombre: (id: string) => string): string {
  if (f.reparto === "mitad") return "Mitad";
  if (f.reparto === "varios") return `En ${partes}`;
  if (f.reparto === "otro") return `Todo de ${nombre(f.reparto_con[0] ?? "")}`;
  return "Todo tuyo";
}

/** De la más vieja a la más nueva: por mes, día y cuándo se cargó. */
function enOrden(a: Linea, b: Linea): number {
  const pares = [
    [a.mes, b.mes],
    [a.fecha, b.fecha],
    [a.creado, b.creado],
    [a.id, b.id],
  ] as const;
  for (const [x, y] of pares) if (x !== y) return x < y ? -1 : 1;
  return 0;
}
const porFecha = (a: Linea, b: Linea) => -enOrden(a, b);

/**
 * Las líneas de la cuenta con `cuenta` (una persona o varias) hasta `hasta` inclusive, en `moneda`, de la más nueva
 * a la más vieja. Solo entran las que mueven el saldo con alguna: el daily con Agos no.
 */
export function lineasDe(
  x: DatosCompartidos,
  cuenta: readonly Persona[],
  nombre: (id: string) => string,
  hasta: Mes,
  moneda: Currency,
): Linea[] {
  const movs = new Map(x.movimientos.map((m) => [m.id, m]));
  const fijos = new Map(x.fijos.map((f) => [f.id, f]));
  const planes = new Map(x.planes.map((p) => [p.id, p]));
  const quien = (id: string) => (id === YO ? "Vos" : nombre(id));
  const out: Linea[] = [];

  for (const g of gastosCompartidosDe(x, hasta, moneda)) {
    const efectos: Record<string, Money> = {};
    for (const p of cuenta) {
      const e = efectoDeGasto(g, { id: p.id, dailySumaACuenta: p.daily_suma_a_cuenta });
      if (e.amount !== 0n) efectos[p.id] = e;
    }
    if (!Object.keys(efectos).length) continue;
    const id = g.id ?? "";
    const base = {
      id,
      mes: g.mes,
      pago: quien(g.pagadoPor),
      parte: neg(miParte(g.partes, g.total)),
      efectos,
    };
    const [fijoId] = id.split("@");
    const [planId] = id.split("#");
    const fijo = id.includes("@") && fijoId ? fijos.get(fijoId) : undefined;
    const plan = id.includes("#") && planId ? planes.get(planId) : undefined;
    const mov = movs.get(id);
    if (fijo) {
      out.push({
        ...base,
        fecha: diaDePago(g.mes, fijo.dia_pago),
        creado: fijo.created_at,
        desc: fijo.descripcion,
        pre: null,
        reparto: textoReparto(fijo, g.partes.length, nombre),
        fuente: { kind: "fijo", id: fijo.id },
        serie: { de: null, hasta: fijo.hasta },
      });
    } else if (plan && g.cuota) {
      out.push({
        ...base,
        fecha: diaDePago(g.mes, partesDeFecha(plan.fecha_compra).dia),
        creado: plan.created_at,
        desc: plan.descripcion,
        pre: `${g.cuota.numero}/${g.cuota.de}`,
        reparto: textoReparto(plan, g.partes.length, nombre),
        fuente: { kind: "plan", id: plan.id },
        serie: { de: g.cuota.de, hasta: sumarMeses(plan.primer_mes, plan.cantidad - 1) },
      });
    } else if (mov) {
      out.push({
        ...base,
        fecha: mov.fecha,
        creado: mov.created_at,
        desc: mov.descripcion,
        pre: null,
        reparto: textoReparto(mov, g.partes.length, nombre),
        fuente: { kind: "mov", id: mov.id },
      });
    }
  }

  const filas = new Map(x.pagos.map((p) => [p.id, p]));
  for (const p of pagosDe(x.pagos, moneda)) {
    if (mesDe(p.fecha) > hasta) continue;
    const fila = p.id ? filas.get(p.id) : undefined;
    if (!fila) continue;
    const efectos: Record<string, Money> = {};
    for (const c of cuenta) {
      const e = efectoDePago(p, c.id);
      if (e.amount !== 0n) efectos[c.id] = e;
    }
    if (!Object.keys(efectos).length) continue;
    const persona = nombre(fila.persona_id);
    const meDio = fila.sentido === "me_paso";
    out.push({
      id: fila.id,
      mes: mesDe(p.fecha),
      fecha: p.fecha,
      creado: fila.created_at,
      desc: meDio ? `${persona} te pasó` : `Le pasaste a ${persona}`,
      pre: null,
      pago: meDio ? persona : "Vos",
      reparto: "",
      parte: null,
      efectos,
      fuente: { kind: "pago", id: fila.id },
      pagoFila: fila,
    });
  }

  return out.sort(porFecha);
}

/** Lo que mueve una línea en la cuenta con esas personas (todas si no decís cuáles). */
export function efectoEn(l: Linea, ids: readonly string[], moneda: Currency): Money {
  return sum(
    ids.map((id) => l.efectos[id] ?? zero(moneda)),
    moneda,
  );
}

/** El saldo con esas personas: positivo, te deben; negativo, les debés. */
export function saldoDe(lineas: readonly Linea[], ids: readonly string[], moneda: Currency): Money {
  return sum(
    lineas.map((l) => efectoEn(l, ids, moneda)),
    moneda,
  );
}

/** «Al 14 de diciembre» (el mes de hoy) o «A fin de noviembre»: hasta cuándo cuenta el saldo. */
export function alDia(mes: Mes, hoyF: Fecha): string {
  if (mes !== mesDe(hoyF)) return `A fin de ${nombreMes(mes)}`;
  const { mes: m, dia } = partesDeFecha(hoyF);
  return `Al ${dia} de ${MESES[m - 1]}`;
}

// ---------- cuotas y fijos de cada uno ----------

export interface Serie {
  id: string;
  desc: string;
  kind: "fijo" | "plan";
  /** «Pagás vos, 6 cuotas hasta abril», «Paga Agos, todos los meses». */
  que: string;
  /** Lo que mueve en la cuenta en cada mes que suma. */
  porMes: ReadonlyMap<Mes, Money>;
  /** Lo que mueve por mes, en el primero desde `desde`. */
  monto: Money;
}

/**
 * Las cuotas y los fijos compartidos con `persona` que siguen desde `desde`: quién paga, hasta cuándo y cuánto
 * mueven por mes. `lineas` tienen que llegar lo bastante lejos (24 meses alcanza para cualquier plan).
 */
export function seriesDesde(
  lineas: readonly Linea[],
  persona: string,
  desde: Mes,
  moneda: Currency,
): Serie[] {
  const grupos = new Map<string, Linea[]>();
  for (const l of lineas) {
    if (l.fuente.kind !== "fijo" && l.fuente.kind !== "plan") continue;
    if (l.mes < desde || !l.efectos[persona]) continue;
    const g = grupos.get(l.fuente.id) ?? [];
    g.push(l);
    grupos.set(l.fuente.id, g);
  }
  const out: Serie[] = [];
  for (const [id, ls] of grupos) {
    const orden = ls.slice().sort((a, b) => (a.mes < b.mes ? -1 : a.mes > b.mes ? 1 : 0));
    const primera = orden[0];
    if (!primera) continue;
    const kind = primera.fuente.kind as "fijo" | "plan";
    const paga = primera.pago === "Vos" ? "Pagás vos" : `Paga ${primera.pago}`;
    const serie = primera.serie;
    let cuando: string;
    if (kind === "plan") {
      const cuotas = `${serie?.de ?? orden.length} cuotas`;
      cuando =
        primera.mes > desde
          ? `${cuotas} desde ${nombreMes(primera.mes)}`
          : `${cuotas} hasta ${nombreMes(serie?.hasta ?? orden[orden.length - 1]?.mes ?? desde)}`;
    } else {
      cuando = serie?.hasta ? `hasta ${nombreMes(serie.hasta)}` : "todos los meses";
    }
    const porMes = new Map<Mes, Money>();
    for (const l of orden) {
      const e = l.efectos[persona];
      if (!e) continue;
      const antes = porMes.get(l.mes);
      porMes.set(l.mes, antes ? add(antes, e) : e);
    }
    out.push({
      id,
      desc: primera.desc,
      kind,
      que: `${paga}, ${cuando}`,
      porMes,
      monto: porMes.get(primera.mes) ?? zero(moneda),
    });
  }
  // primero las que pagás vos, después de la que empieza antes
  return out.sort((a, b) => {
    const va = a.que.startsWith("Pagás") ? 0 : 1;
    const vb = b.que.startsWith("Pagás") ? 0 : 1;
    if (va !== vb) return va - vb;
    const ma = [...a.porMes.keys()][0] ?? "";
    const mb = [...b.porMes.keys()][0] ?? "";
    return ma < mb ? -1 : ma > mb ? 1 : 0;
  });
}

/**
 * Cómo se equiparan: el tramo de meses (desde `desde`, hasta 24 adelante) en que suman todas las series a la vez,
 * con lo que queda por mes. Si nunca coinciden, el mes `desde`. `null` con menos de dos series.
 */
export function equiparacion(
  series: readonly Serie[],
  desde: Mes,
  moneda: Currency,
): { desde: Mes; hasta: Mes; neto: Money } | null {
  if (series.length < 2) return null;
  const neto = (m: Mes) =>
    sum(
      series.map((s) => s.porMes.get(m) ?? zero(moneda)),
      moneda,
    );
  const todas = (m: Mes) => series.every((s) => s.porMes.has(m));
  for (let k = 0; k < 24; k++) {
    const a = sumarMeses(desde, k);
    if (!todas(a)) continue;
    let b = a;
    while (todas(sumarMeses(b, 1)) && neto(sumarMeses(b, 1)).amount === neto(a).amount)
      b = sumarMeses(b, 1);
    return { desde: a, hasta: b, neto: neto(a) };
  }
  return { desde, hasta: desde, neto: neto(desde) };
}

// ---------- la imagen para compartir ----------

export interface FilaImagen {
  /** La cuota o la fecha («1/6», «22 nov»); vacío en «Lo de antes». */
  pre: string;
  desc: string;
  /** En positivo, lo que suma en su sección; un pago va en negativo, porque baja lo que se debía. */
  monto: Money;
}

export interface SeccionImagen {
  titulo: "Te debo" | "Me debés";
  filas: FilaImagen[];
  subtotal: Money;
}

/** Cuántas filas entran en la imagen entre las dos secciones; las más viejas se juntan. */
export const FILAS_IMAGEN = 7;

/**
 * Lo que va en la imagen para `persona` hasta `mes`: lo que arma el saldo de hoy, desde la última vez que quedaron a
 * mano (si están a mano, lo del mes), partido en «Te debo» y «Me debés», contado desde tu lado. El saldo es
 * «Me debés» menos «Te debo». Una sección sin nada no va.
 */
export function imagenDe(
  lineas: readonly Linea[],
  persona: string,
  mes: Mes,
  moneda: Currency,
): { secciones: SeccionImagen[]; saldo: Money } {
  const efecto = (l: Linea) => l.efectos[persona] ?? zero(moneda);
  const suma = (ls: readonly Linea[]) => sum(ls.map(efecto), moneda);
  const suyas = lineas.filter((l) => l.mes <= mes && l.efectos[persona]).sort(enOrden);
  let saldo = zero(moneda);
  let corte = -1;
  suyas.forEach((l, i) => {
    saldo = add(saldo, efecto(l));
    if (saldo.amount === 0n) corte = i;
  });
  // desde la última vez que quedaron a mano; si hoy están a mano, lo del mes y, en una fila, lo que venía de antes
  let tramo = suyas.slice(corte + 1);
  let arrastre = zero(moneda);
  if (!tramo.length) {
    tramo = suyas.filter((l) => l.mes === mes);
    arrastre = suma(suyas.filter((l) => l.mes < mes));
  }

  // un pago va con lo que salda: lo que te pasó baja lo que te debe; lo que le pasaste, lo que le debés. Si ahí no
  // hay tanto para bajar (pagó de más), pasa a la otra sección, en positivo
  const gastos = tramo.filter((l) => !l.pagoFila);
  const pagos = tramo.filter((l) => l.pagoFila);
  const conSigno = (s: 1 | -1, m: Money) => (s === 1 ? m : neg(m));
  const deMas = (s: 1 | -1) => {
    const suyos = [
      ...gastos.map(efecto).filter((e) => conSigno(s, e).amount > 0n),
      ...(conSigno(s, arrastre).amount > 0n ? [arrastre] : []),
      ...pagos.map(efecto).filter((e) => conSigno(s, e).amount < 0n),
    ];
    return conSigno(s, sum(suyos, moneda)).amount < 0n;
  };
  const pasa = { 1: deMas(1), [-1]: deMas(-1) } as Record<1 | -1, boolean>;
  const lado = (l: Linea): 1 | -1 => {
    const s = efecto(l).amount > 0n ? 1 : -1;
    if (!l.pagoFila) return s;
    const salda = s === 1 ? -1 : 1;
    return pasa[salda] ? s : salda;
  };

  const fila = (l: Linea, s: 1 | -1): FilaImagen => ({
    pre: l.pre ?? fechaCorta(l.fecha),
    desc: l.pagoFila
      ? l.pagoFila.sentido === "me_paso"
        ? "Me pasaste"
        : "Te pasé"
      : l.pre
        ? `${l.desc}, ${nombreMes(l.mes)}`
        : l.desc,
    monto: conSigno(s, efecto(l)),
  });
  /** Las secciones con las `n` líneas más nuevas; las demás van juntas en «Lo de antes» de su sección. */
  const armar = (n: number): SeccionImagen[] => {
    const viejas = tramo.slice(0, tramo.length - n);
    const nuevas = tramo.slice(tramo.length - n);
    const desde = nuevas[0];
    return ([-1, 1] as const).flatMap((s) => {
      let antes = conSigno(s, suma(viejas.filter((l) => lado(l) === s)));
      const venia = conSigno(s, arrastre);
      if (venia.amount > 0n) antes = add(antes, venia);
      const filas = nuevas.filter((l) => lado(l) === s).map((l) => fila(l, s));
      if (antes.amount !== 0n)
        filas.unshift({
          pre: "",
          desc: desde ? `Lo de antes del ${fechaCorta(desde.fecha)}` : "Lo de antes",
          monto: antes,
        });
      if (!filas.length) return [];
      return [
        {
          titulo: s === 1 ? ("Me debés" as const) : ("Te debo" as const),
          filas,
          subtotal: sum(
            filas.map((f) => f.monto),
            moneda,
          ),
        },
      ];
    });
  };
  let n = tramo.length;
  let secciones = armar(n);
  while (n > 0 && secciones.reduce((k, x) => k + x.filas.length, 0) > FILAS_IMAGEN)
    secciones = armar(--n);
  return { secciones, saldo };
}
