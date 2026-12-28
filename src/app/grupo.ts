/**
 * El grupo con alguien que tiene su propia cuenta, sin la UI: quién es quién, las filas de cada mes, el historial de antes, la
 * actividad en palabras y qué decir cuando la base rechaza algo. Los números salen de `cuentaDelGrupo`.
 */
import type {
  CodigoDeGrupo,
  CuentaDelGrupo,
  DatosDelGrupo,
  Fila,
  LadoDelGrupo,
  LineaDeGrupo,
} from "../data";
import { cuentaDelGrupo } from "../data/grupoCuenta";
import { dinero } from "../data/motor";
import {
  add,
  type Currency,
  isZero,
  type Mes,
  type Money,
  mesDe,
  mesesEntre,
  partesDeMes,
  sub,
  sum,
  sumarMeses,
  zero,
} from "../domain";
import { fechaCorta, hoy, nombreMes } from "./formato";

// ---------- quién es quién ----------

/** Un grupo visto desde tu cuenta: tu lugar, el de la otra persona y qué ficha tuya es. */
export interface GrupoCon {
  id: string;
  /** El mes en que arrancó: lo de antes es historial. */
  desde: Mes;
  /** Tu miembro. */
  yo: string;
  tuNombre: string;
  /** El miembro de la otra persona. */
  otro: string;
  /** Su ficha entre tus personas. */
  persona: string;
  nombre: string;
}

export interface TablasDeGrupos {
  grupos: readonly Fila<"grupos">[];
  miembros: readonly Fila<"miembros">[];
  fichas: readonly Fila<"fichas_de_miembros">[];
  personas: readonly Pick<Fila<"personas">, "id" | "nombre">[];
}

/** Tus grupos, uno por persona. `usuario`: tu cuenta. */
export function gruposCon(x: TablasDeGrupos, usuario: string | null): GrupoCon[] {
  return x.grupos.flatMap((g) => {
    const suyos = x.miembros.filter((m) => m.grupo_id === g.id);
    const yo = suyos.find((m) => m.usuario_id === usuario);
    if (!usuario || !yo) return [];
    return suyos.flatMap((m) => {
      const ficha = x.fichas.find((f) => f.miembro_id === m.id);
      if (m.id === yo.id || !ficha) return [];
      const nombre = x.personas.find((p) => p.id === ficha.persona_id)?.nombre ?? m.nombre;
      return [
        {
          id: g.id,
          desde: g.desde,
          yo: yo.id,
          tuNombre: yo.nombre,
          otro: m.id,
          persona: ficha.persona_id,
          nombre,
        },
      ];
    });
  });
}

// ---------- el saldo en palabras ----------

/** «Agos te debe», «Vos le debés a Agos» o «Con Agos están a mano». */
export const quienDebe = (saldo: Money, nombre: string) =>
  isZero(saldo)
    ? `Con ${nombre} están a mano`
    : saldo.amount > 0n
      ? `${nombre} te debe`
      : `Vos le debés a ${nombre}`;

/** Lo mismo, de un mes que ya cerró: «Agos te debía», «vos le debías a Agos», «estaban a mano». */
export const quienDebia = (saldo: Money, nombre: string) =>
  isZero(saldo)
    ? "estaban a mano"
    : saldo.amount > 0n
      ? `${nombre} te debía`
      : `vos le debías a ${nombre}`;

export const tonoDeSaldo = (m: Money) =>
  isZero(m) ? ("neutral" as const) : m.amount > 0n ? ("up" as const) : ("down" as const);

/** El símbolo de la moneda en las pantallas del grupo, que mezclan las dos en un mes viejo. */
export const simboloDe = (m: Currency) => (m === "ARS" ? "$" : "US$");

// ---------- las filas de un mes ----------

export interface FilaDeGrupo extends Record<string, unknown> {
  id: string;
  desc: string;
  /** «14 dic» en el Daily; «3/12», «Único» o «Pago» en lo del mes. */
  tag: string;
  /** «Vos» o el nombre de la otra persona. */
  pago: string;
  /** Lo que mueve tu saldo. */
  parte: Money;
  /** Una cuota ya arreglada: lo que hubiera movido, para mostrar en gris. */
  saldada: Money | null;
  /** Null en la fila de lo que venía del mes anterior. */
  linea: LineaDeGrupo | null;
}

const textoDelPago = (dio: boolean, nombre: string) =>
  dio ? `Le pasaste a ${nombre}` : `${nombre} te pasó`;

function filaDe(l: LineaDeGrupo, g: GrupoCon): FilaDeGrupo {
  if (l.pago) {
    const dio = l.pago.de === g.yo;
    return {
      id: l.pago.id,
      desc: textoDelPago(dio, g.nombre),
      tag: "Pago",
      pago: dio ? "Vos" : g.nombre,
      parte: l.efecto,
      saldada: null,
      linea: l,
    };
  }
  if (l.viejo) {
    const mio = l.viejo.pagado_por === g.yo;
    return {
      id: l.viejo.id,
      desc: l.viejo.es_pago ? textoDelPago(mio, g.nombre) : l.viejo.descripcion,
      tag: fechaCorta(l.viejo.fecha),
      pago: mio ? "Vos" : g.nombre,
      parte: l.efecto,
      saldada: null,
      linea: l,
    };
  }
  const mio = l.gasto.pagado_por === g.yo;
  return {
    id: l.gasto.id,
    desc: l.gasto.descripcion,
    tag: l.gasto.es_daily
      ? fechaCorta(l.gasto.fecha)
      : l.cuota
        ? `${l.cuota.numero}/${l.gasto.cantidad}`
        : "Único",
    pago: mio ? "Vos" : g.nombre,
    parte: l.efecto,
    saldada: l.saldada ? (mio ? sub(l.monto, l.miParte) : l.miParte) : null,
    linea: l,
  };
}

/** La fila que abre el mes anterior; con nada pendiente, no va. */
function filaQueVenia(venia: Money, mes: Mes): FilaDeGrupo[] {
  if (isZero(venia)) return [];
  return [
    {
      id: "antes",
      desc: `Venía de ${nombreMes(sumarMeses(mes, -1))}`,
      tag: fechaCorta(`${mes}-01`),
      pago: "",
      parte: venia,
      saldada: null,
      linea: null,
    },
  ];
}

export interface LadosDelMes {
  daily: FilaDeGrupo[];
  /** Lo que venía, lo que se pasaron, las cuotas y los únicos. */
  delMes: FilaDeGrupo[];
  /** Lo que suma «Del mes»: con el Daily da el saldo. */
  sumaDelMes: Money;
}

/** Las dos partes de un mes del grupo. */
export function ladosDe(c: CuentaDelGrupo, g: GrupoCon, mes: Mes): LadosDelMes {
  const filas = (cual: (l: LineaDeGrupo) => boolean) =>
    c.lineas.filter(cual).map((l) => filaDe(l, g));
  return {
    daily: filas((l) => !!l.gasto?.es_daily),
    delMes: [
      ...filaQueVenia(c.venia, mes),
      ...filas((l) => !!l.pago),
      ...filas((l) => !!l.cuota),
      ...filas((l) => !!l.gasto && !l.gasto.es_daily && !l.cuota),
    ],
    sumaDelMes: add(add(c.delMes.efecto, c.pagos), c.venia),
  };
}

/** Cuánto pagó cada uno de una parte del mes; null si nadie pagó nada. */
export function quePagaron(l: LadoDelGrupo, g: GrupoCon): { yo: Money; otro: Money } | null {
  const yo = l.pago.get(g.yo);
  const otro = l.pago.get(g.otro);
  if (!yo && !otro) return null;
  const cero = zero(l.efecto.currency);
  return { yo: yo ?? cero, otro: otro ?? cero };
}

/** Desde qué mes suman las cuotas, si en este todas están saldadas y no hay otro gasto del mes. */
export function sumanDesde(lineas: readonly LineaDeGrupo[]): Mes | null {
  const delMes = lineas.filter((l) => l.gasto && !l.gasto.es_daily);
  if (!delMes.length || delMes.some((l) => !l.saldada)) return null;
  const hasta = delMes.map((l) => l.gasto?.saldado_hasta ?? "").sort();
  return sumarMeses(hasta[0] || lineas[0]?.mes || "", 1);
}

// ---------- lo de antes del grupo ----------

/** Un mes del historial, con todo junto: de esos gastos no se sabe con qué se pagaron. Van las dos monedas. */
export function mesViejo(d: DatosDelGrupo, g: GrupoCon, mes: Mes, moneda: Currency) {
  const otra: Currency = moneda === "ARS" ? "USD" : "ARS";
  const c = cuentaDelGrupo(d, g.yo, mes, moneda);
  const c2 = cuentaDelGrupo(d, g.yo, mes, otra);
  const lineas = [...c.lineas, ...c2.lineas].sort((a, b) =>
    a.viejo && b.viejo
      ? b.viejo.fecha.localeCompare(a.viejo.fecha) || b.viejo.orden - a.viejo.orden
      : 0,
  );
  return {
    saldo: c.saldo,
    /** El saldo en la otra moneda. */
    enOtra: c2.saldo,
    filas: [...lineas.map((l) => filaDe(l, g)), ...filaQueVenia(c.venia, mes)],
    pagaron: loPagado(c.lineas, g, moneda),
  };
}

function loPagado(lineas: readonly LineaDeGrupo[], g: GrupoCon, moneda: Currency) {
  const de = (quien: string) =>
    sum(
      lineas
        .filter((l) => l.viejo && !l.viejo.es_pago && l.viejo.pagado_por === quien)
        .map((l) => l.monto),
      moneda,
    );
  return { yo: de(g.yo), otro: de(g.otro) };
}

export interface MesDelHistorial extends Record<string, unknown> {
  id: Mes;
  anio: string;
  mes: string;
  yo: Money;
  otro: Money;
  /** Lo que se pasaron ese mes; null si nada. */
  pasaron: Money | null;
  saldo: Money;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** El historial mes a mes, el último primero, hasta el mes anterior al arranque. */
export function historialPorMes(
  d: DatosDelGrupo,
  g: GrupoCon,
  moneda: Currency,
): MesDelHistorial[] {
  const fechas = d.historial.map((h) => h.fecha).sort();
  const desde = fechas[0] && mesDe(fechas[0]);
  if (!desde) return [];
  const fin = sumarMeses(g.desde, -1);
  const out: MesDelHistorial[] = [];
  for (let k = 0; k <= mesesEntre(desde, fin); k++) {
    const mes = sumarMeses(fin, -k);
    const c = cuentaDelGrupo(d, g.yo, mes, moneda);
    const pagos = c.lineas.filter((l) => l.viejo?.es_pago).map((l) => l.monto);
    out.push({
      id: mes,
      anio: String(partesDeMes(mes).anio),
      mes: cap(nombreMes(mes)),
      ...loPagado(c.lineas, g, moneda),
      pasaron: pagos.length ? sum(pagos, moneda) : null,
      saldo: c.saldo,
    });
  }
  return out;
}

// ---------- la actividad ----------

export interface Acto {
  id: string;
  /** «14 dic». */
  tag: string;
  /** «17:12». */
  hora: string;
  frase: (string | Money)[];
  /** Lo que se puede traer de vuelta: lo borrado hace menos de 7 días que sigue borrado. */
  recuperar: { que: "gasto" | "pago"; id: string; nombre: string } | null;
}

type Foto = Record<string, unknown> | null;
const texto = (f: Foto, k: string) => (typeof f?.[k] === "string" ? (f[k] as string) : "");
const plata = (f: Foto, k: string): Money =>
  dinero(texto(f, k) || "0", texto(f, "moneda") || "ARS");

const DIAS_DE_PAPELERA = 7;

/** Qué cambió de un gasto, en palabras. Con más de una cosa, solo que se cambió. */
function queCambio(antes: Foto, despues: Foto): string | null {
  const distinto = (k: string) => JSON.stringify(antes?.[k]) !== JSON.stringify(despues?.[k]);
  const cosas = [
    distinto("descripcion") && "el concepto de",
    (distinto("fecha") || distinto("hora")) && "la fecha de",
    distinto("pagado_por") && "quién pagó",
    distinto("cantidad") && "las cuotas de",
    !distinto("pagado_por") && !distinto("total") && distinto("partes") && "cómo se divide",
    !distinto("fecha") &&
      !distinto("cantidad") &&
      (distinto("mes") || distinto("es_daily")) &&
      "a dónde va",
  ].filter((c): c is string => !!c);
  return cosas.length === 1 ? (cosas[0] ?? null) : null;
}

const VERBOS: Record<string, readonly [mio: string, suyo: string]> = {
  creo: ["Armaste", "armó"],
  cargo: ["Cargaste", "cargó"],
  cambio: ["Cambiaste", "cambió"],
  borro: ["Borraste", "borró"],
  saco: ["Sacaste del grupo", "sacó del grupo"],
  restauro: ["Recuperaste", "recuperó"],
};

/** La actividad del grupo en palabras. `filas`: lo último primero. */
export function actosDe(
  filas: readonly Fila<"actividad_de_grupo">[],
  g: GrupoCon,
  ahora = new Date(),
): Acto[] {
  // si después pasó algo más con eso (lo recuperaron), el borrado ya no se deshace
  const vistos = new Set<string>();
  return filas.map((a) => {
    const mio = a.miembro_id === g.yo;
    const [yoHice, hizo] = VERBOS[a.que] ?? ["Tocaste", "tocó"];
    const verbo = mio ? yoHice : `${g.nombre} ${hizo}`;
    const antes = a.antes as Foto;
    const despues = a.despues as Foto;
    const foto = despues ?? antes;
    const cuando = new Date(a.created_at);
    const que = a.gasto_id ? ("gasto" as const) : ("pago" as const);
    const id = a.gasto_id ?? a.pago_id;
    const ultimo = !!id && !vistos.has(id);
    if (id) vistos.add(id);
    const reciente = ahora.getTime() - cuando.getTime() < DIAS_DE_PAPELERA * 864e5;
    const nombre = texto(foto, "descripcion");

    let frase: Acto["frase"];
    if (a.que === "creo") frase = [`${verbo} el grupo`];
    else if (a.pago_id) {
      const dioElOtro = texto(foto, "de") === g.otro;
      const monto = plata(foto, "monto");
      const viejo = plata(antes, "monto");
      if (a.que === "cargo")
        frase = mio
          ? [
              `Anotaste que ${dioElOtro ? `${g.nombre} te pasó` : `le pasaste a ${g.nombre}`} `,
              monto,
            ]
          : [`${g.nombre} anotó que ${dioElOtro ? "te pasó" : "le pasaste"} `, monto];
      else if (a.que === "cambio" && antes && viejo.amount !== monto.amount)
        frase = [`${verbo} un pago de `, viejo, " a ", monto];
      else frase = [`${verbo} un pago de `, monto];
    } else {
      const total = plata(foto, "total");
      const viejo = plata(antes, "total");
      const cambio = a.que === "cambio" ? queCambio(antes, despues) : null;
      if (a.que === "cambio" && antes && viejo.amount !== total.amount)
        frase = [`${verbo} el total de ${nombre}, de `, viejo, " a ", total];
      else if (cambio) frase = [`${verbo} ${cambio} ${nombre}`];
      else if (a.que === "cambio") frase = [`${verbo} ${nombre}`];
      else frase = [`${verbo} ${nombre}, de `, total];
    }
    return {
      id: a.id,
      tag: fechaCorta(hoy(cuando)),
      hora: `${cuando.getHours()}:${String(cuando.getMinutes()).padStart(2, "0")}`,
      frase,
      recuperar:
        id && ultimo && reciente && a.que === "borro"
          ? { que, id, nombre: que === "gasto" ? nombre : "el pago" }
          : null,
    };
  });
}

// ---------- lo que rechaza la base ----------

/** Por qué no se pudo guardar, para el aviso. `desde`: el mes en que arrancó el grupo. */
export function textoDeFalla(codigo: CodigoDeGrupo, nombre: string, desde?: Mes): string {
  const otro = nombre || "la otra persona";
  switch (codigo) {
    case "version":
      return `${cap(otro)} lo cambió recién. Abrilo de nuevo para ver cómo quedó.`;
    case "borrado":
      return `${cap(otro)} ya lo había borrado. Está en Actividad por 7 días.`;
    case "no_encontrado":
      return "Eso ya no está en el grupo.";
    case "importe":
      return "El monto no es válido. Revisalo y probá de nuevo.";
    case "mes":
      return "El mes en que suma no puede ser anterior a la fecha.";
    case "antes_del_arranque":
      return desde
        ? `El grupo arranca en ${nombreMes(desde)} de ${partesDeMes(desde).anio}: lo de antes no entra.`
        : "Es de antes de que arrancara el grupo.";
    case "cuotas":
      return "Esa cantidad de cuotas no va. Elegí otra.";
    case "partes":
      return "Las partes no cierran con el total. Revisá cómo se divide.";
    case "sin_dividir":
      return `Falta dividirlo con ${otro}: así es todo de quien lo pagó.`;
    case "sin_cuenta":
      return `${cap(otro)} todavía no tiene su cuenta en Financitapp.`;
    case "ya_hay_grupo":
      return `Ya tienen un grupo con ${otro}.`;
    case "ya_en_el_grupo":
      return "Ese gasto ya está en el grupo.";
    case "vino_del_banco":
      return "Ese pago salió de una cuenta: no se puede cambiar quién lo pagó.";
    case "repetido":
      return "Ya hay uno en el grupo por el mismo monto.";
    case "vencido":
      return "Pasaron más de 7 días: ya no se puede recuperar.";
    case "pago_ya_usado":
      return "Ese pago ya está en otro gasto.";
    case "no_pagaste":
      return `En el grupo figura que lo pagó ${otro}. Cambiá quién pagó o cargalo como otro gasto.`;
    case "no_se_pudo":
      return "No se pudo guardar. Quedó como estaba; probá de nuevo en un rato.";
  }
}
