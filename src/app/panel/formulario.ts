/**
 * El panel de carga y edición sin la UI: del formulario a los números (con el motor) y de los números a los
 * cambios que se guardan. El mismo panel carga, edita y confirma; según «Cada cuánto» guarda un movimiento,
 * un fijo (con su primer monto) o un plan de cuotas.
 */
import {
  aTexto,
  borrar as borrarFila,
  type Cambio,
  crear,
  dinero,
  editar,
  type Fila,
  mesDeImpactoDe,
  nuevaId,
} from "../../data";
import {
  CUOTAS_VALIDAS,
  type Currency,
  DECIMALS,
  diasDelMes,
  type Fecha,
  fraccionDe,
  type Mes,
  type Money,
  mesDe,
  miParte,
  money,
  parteDe,
  partesDeFecha,
  partesDeMes,
  type Reparto,
  repartir,
  splitEven,
  sub,
  sumarMeses,
  toDecimalString,
  YO,
} from "../../domain";
import { formatAmount } from "../ds/format";
import { nombreMes } from "../formato";

export type Mov = Fila<"movimientos">;
export type Fijo = Fila<"fijos">;
export type FijoMonto = Fila<"fijo_montos">;
export type Plan = Fila<"planes_de_cuotas">;
export type Persona = Fila<"personas">;
export type Medio = Fila<"medios_de_pago">;

export interface Catalogo {
  /** Activas, la del botón rápido primero. */
  personas: Persona[];
  /** Todos, también los borrados (un movimiento viejo sigue mostrando el suyo). */
  medios: Medio[];
  cierres: Fila<"cierres_de_tarjeta">[];
}

/** «Quién pagó»: vos u otra persona (su id). */
export const VOS = "vos";
export type Frec = "una" | "mensual" | "cuotas";
export type Rep = "mio" | "mitad" | "otro" | "varios";

export interface Form {
  tipo: "gasto" | "ingreso";
  /** Lo que da el `AmountInput`. Se pasa a `Money` con los decimales de la moneda, nunca se opera como número. */
  monto: number | null;
  nombre: string;
  fecha: Date;
  medio: string | null;
  quien: string;
  frec: Frec;
  cuotas: number;
  rep: Rep;
  con: string[];
  /** De un gasto que se divide, lo que es solo tuyo: se aparta antes de dividir. */
  soloMio?: number | null;
  /** Pagaste desde MODO: es el canal, no el medio (la plata sale del medio). */
  conModo: boolean;
  nota: string;
  /** En un gasto del grupo que pagó la otra persona (o si no tenés tarjetas cargadas): si va al Daily o a lo del mes. */
  vaA?: "daily" | "mes";
  /** Con `vaA` en el mes, o en cuotas: el mes en que suma o el de la primera. */
  mesVa?: Mes;
}

/** Qué abre el panel: algo nuevo, un movimiento (editar o confirmar), un fijo en un mes o un plan de cuotas. */
export type Base =
  /** `con`: la persona con quien arranca a medias (desde la pestaña del grupo). */
  | { kind: "nuevo"; moneda: Currency; con?: string }
  | { kind: "mov"; fila: Mov }
  | { kind: "fijo"; fila: Fijo; mes: Mes; montos: FijoMonto[] }
  | { kind: "plan"; fila: Plan }
  /** Un gasto del grupo: el panel lo trae con su id. */
  | { kind: "gasto"; id: string; moneda: Currency };

/**
 * Con qué se paga el daily: el saldo de un banco (`debito`), el de una billetera y efectivo. Lo de saldo va siempre al
 * daily; en efectivo también se pagan cosas grandes (un hotel, el alquiler), así que solo si lo cargaste desde Daily.
 */
export const DAILY = new Set(["debito", "saldo", "efectivo"]);
/** Donde puede entrar un ingreso. */
export const CUENTAS = new Set(["debito", "saldo", "efectivo"]);

/** Con qué arranca una carga desde Daily: el saldo del banco (Santander); si no hay, el primero que va al daily. */
export const medioDelDaily = (medios: readonly Medio[]): Medio | undefined =>
  medios.find((m) => m.tipo === "debito") ?? medios.find((m) => DAILY.has(m.tipo));

// ---------- fechas del navegador ↔ fechas de la base ----------

const dos = (n: number) => String(n).padStart(2, "0");
export const aFecha = (d: Date): Fecha =>
  `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
export const aHora = (d: Date) => `${dos(d.getHours())}:${dos(d.getMinutes())}:00`;
export function deFecha(f: Fecha, hora?: string | null): Date {
  const { anio, mes, dia } = partesDeFecha(f);
  const [hh = 12, mm = 0] = (hora ?? "12:00").split(":").map((x) => Number.parseInt(x, 10));
  return new Date(anio, mes - 1, dia, hh, mm);
}
/** El día de pago de un fijo en un mes (un 31 en febrero cae el último día). */
export function diaDePago(m: Mes, dia: number | null): Fecha {
  const { anio, mes } = partesDeMes(m);
  return `${m}-${dos(Math.min(dia ?? 1, diasDelMes(anio, mes)))}`;
}

/** Plata de la base al `AmountInput` (solo para mostrar el valor inicial). */
export const aInput = (texto: string) => Number.parseFloat(texto);

// ---------- del dato al formulario ----------

export function monedaDe(base: Base): Currency {
  return ("moneda" in base ? base.moneda : base.fila.moneda) as Currency;
}

export function formDe(base: Base, cat: Catalogo, ahora = new Date()): Form {
  const vacio: Form = {
    tipo: "gasto",
    monto: null,
    nombre: "",
    fecha: ahora,
    medio: cat.medios.find((m) => !m.borrado_at)?.id ?? null,
    quien: VOS,
    frec: "una",
    cuotas: 1,
    rep: "mio",
    con: [],
    conModo: false,
    nota: "",
  };
  const reparto = (f: { pagado_por: string | null; reparto: string; reparto_con: string[] }) => ({
    quien: f.pagado_por ?? VOS,
    rep: f.reparto as Rep,
    con: f.reparto_con,
  });
  switch (base.kind) {
    // lo arma `formDeGasto` (`enGrupo.ts`)
    case "gasto":
      return vacio;
    case "nuevo":
      return base.con ? { ...vacio, rep: "mitad", con: [base.con] } : vacio;
    case "mov": {
      const m = base.fila;
      return {
        ...vacio,
        ...reparto(m),
        tipo: m.tipo as Form["tipo"],
        monto: aInput(m.monto),
        soloMio: m.solo_mio ? aInput(m.solo_mio) : null,
        nombre: m.descripcion,
        fecha: deFecha(m.fecha, m.hora),
        medio: m.medio_id ?? vacio.medio,
        conModo: m.canal === "modo",
        nota: m.nota ?? "",
      };
    }
    case "fijo": {
      const f = base.fila;
      const vigente = montoDeFijoEn(base);
      return {
        ...vacio,
        ...reparto(f),
        tipo: f.tipo as Form["tipo"],
        monto: vigente ? aInput(vigente.monto) : null,
        nombre: f.descripcion,
        fecha: deFecha(diaDePago(base.mes, f.dia_pago), "09:00"),
        medio: f.medio_id ?? vacio.medio,
        frec: "mensual",
        conModo: f.canal === "modo",
      };
    }
    case "plan": {
      const p = base.fila;
      return {
        ...vacio,
        ...reparto(p),
        monto: aInput(p.total),
        nombre: p.descripcion,
        fecha: deFecha(p.fecha_compra),
        medio: p.medio_id ?? vacio.medio,
        frec: "cuotas",
        cuotas: p.cantidad,
        conModo: p.canal === "modo",
        nota: p.nota ?? "",
      };
    }
  }
}

/** La fila de monto que rige el mes de un fijo abierto (la de «solo ese mes» si hay). */
function montoDeFijoEn(base: Extract<Base, { kind: "fijo" }>): FijoMonto | undefined {
  const propios = base.montos.filter((m) => m.fijo_id === base.fila.id && m.mes <= base.mes);
  const solo = propios.find((m) => m.solo_ese_mes && m.mes === base.mes);
  if (solo) return solo;
  return propios.filter((m) => !m.solo_ese_mes).sort((a, b) => (a.mes < b.mes ? 1 : -1))[0];
}

/** Lo guardado de lo que abre el panel (nada si es nuevo). Un fijo no tiene mes propio: suma desde que arranca. */
export function guardadoDe(base: Base): Guardado | undefined {
  if (base.kind === "mov")
    return {
      mes: base.fila.mes_impacto,
      // en lo que está sin confirmar la marca no dice nada (entra siempre en false): se calcula con el medio
      esDaily: base.fila.estado === "a_confirmar" ? undefined : base.fila.es_daily,
      sinMedio: !base.fila.medio_id && !base.fila.pagado_por,
    };
  if (base.kind === "plan")
    return { mes: base.fila.primer_mes, sinMedio: !base.fila.medio_id && !base.fila.pagado_por };
  return undefined;
}

// ---------- los números ----------

export interface Linea {
  label: string;
  /** Plata con signo (− lo que pagás o debés, + lo que entra o te deben) o un texto. */
  value: Money | string;
  /** Un monto que ni entra ni sale (lo que se divide): va sin signo y en tinta. */
  sinSigno?: boolean;
  /** Lo que va antes del monto: «Agos te debe», «El 1 de enero,». */
  antes?: string;
  /** Lo que se deben: sin signo, en verde si te deben y en rojo si debés. */
  deuda?: boolean;
}

export interface Calculo {
  gasto: boolean;
  moneda: Currency;
  total: Money | null;
  pagadoPor: string | null;
  reparto: { reparto: Rep; reparto_con: string[] };
  /** Lo que no se divide porque es solo tuyo (`null` si se divide todo). */
  soloMio: Money | null;
  /** «Todo de otro»: lo pagaste vos y no es tuyo. */
  deOtro: boolean;
  /** Con quién se divide, sin contarte a vos. */
  con: string[];
  cuotas: number;
  medio: Medio | undefined;
  /** Mes en que suma (el primero, si es en cuotas o se repite). */
  mes: Mes;
  esDaily: boolean;
  va: string;
  resumen: Linea[];
  errores: Partial<Record<"monto" | "nombre" | "medio" | "con" | "soloMio", string>>;
}

export const nombreDe = (cat: Catalogo, id: string) =>
  cat.personas.find((p) => p.id === id)?.nombre ?? "otra persona";

/** Con quién se divide, sin contarte a vos. Mitad y «todo de otro» toman la persona elegida o la primera. */
export function conQuien(f: Pick<Form, "quien" | "rep" | "con">, cat: Catalogo): string[] {
  const primera = f.con[0] ?? cat.personas.find((p) => p.id !== f.quien)?.id;
  if (f.rep === "mio") return [];
  if (f.rep === "mitad") return f.quien === VOS ? (primera ? [primera] : []) : [f.quien];
  if (f.rep === "otro") return primera ? [primera] : [];
  const xs = f.con.filter((p) => p !== f.quien);
  return f.quien === VOS ? xs : [f.quien, ...xs];
}

export function aMoney(n: number | null, moneda: Currency): Money | null {
  if (n === null || !(n > 0)) return null;
  return money(n.toFixed(DECIMALS[moneda]), moneda);
}

const neg = (m: Money): Money => ({ ...m, amount: -m.amount });

/**
 * Lo que ya está guardado y se respeta mientras no cambies la fecha, el medio, quién pagó ni cada cuánto: el mes en que
 * suma, si es daily y si no tenía medio (filas que vinieron de la planilla), así editar el nombre o el monto no las mueve.
 */
export interface Guardado {
  mes: Mes;
  esDaily?: boolean;
  sinMedio?: boolean;
}

/** Si un gasto con este medio va al daily (`enDaily`: se carga desde Daily o ya era del daily). */
export const vaAlDaily = (medio: Medio | undefined, enDaily = false) =>
  !!medio && DAILY.has(medio.tipo) && (medio.tipo !== "efectivo" || enDaily);

export function calcular(
  f: Form,
  cat: Catalogo,
  moneda: Currency,
  guardado?: Guardado,
  enDaily = false,
): Calculo {
  const gasto = f.tipo === "gasto";
  const total = aMoney(f.monto, moneda);
  const pagadoPor = gasto && f.quien !== VOS ? f.quien : null;
  const quien = pagadoPor ?? VOS;
  const frec: Frec = !gasto && f.frec === "cuotas" ? "una" : f.frec;
  const cuotas = gasto && frec === "cuotas" ? f.cuotas : 1;
  const rep: Rep = !gasto ? "mio" : pagadoPor && f.rep === "otro" ? "mio" : f.rep;
  const con = gasto ? conQuien({ ...f, quien, rep }, cat) : [];
  const deOtro = gasto && !pagadoPor && rep === "otro";
  const medio = pagadoPor ? undefined : cat.medios.find((m) => m.id === f.medio);
  const fecha = aFecha(f.fecha);
  const mes =
    guardado?.mes ?? (gasto ? mesDeImpactoDe(fecha, medio, cat.cierres, pagadoPor) : mesDe(fecha));
  const esDaily =
    guardado?.esDaily ??
    (gasto && frec === "una" && !pagadoPor && !deOtro && vaAlDaily(medio, enDaily));

  const reparto: Calculo["reparto"] =
    rep === "mio"
      ? { reparto: "mio", reparto_con: [] }
      : rep === "mitad"
        ? { reparto: "mitad", reparto_con: pagadoPor ? [] : con.slice(0, 1) }
        : rep === "otro"
          ? { reparto: "otro", reparto_con: con.slice(0, 1) }
          : { reparto: "varios", reparto_con: con.filter((p) => p !== pagadoPor) };

  const errores: Calculo["errores"] = {};
  if (!total) errores.monto = "Poné cuánto fue";
  // solo en lo que se paga una vez y se divide con alguien: en lo demás no se guarda
  const aparte =
    gasto && frec === "una" && (rep === "mitad" || rep === "varios")
      ? aMoney(f.soloMio ?? null, moneda)
      : null;
  const soloMio = aparte && total && aparte.amount < total.amount ? aparte : null;
  if (aparte && total && !soloMio) errores.soloMio = "Tiene que ser menos que el total";
  if (!f.nombre.trim()) errores.nombre = "Poné un concepto";
  if (!pagadoPor && !medio && !guardado?.sinMedio)
    errores.medio = gasto ? "Elegí con qué pagaste" : "Elegí dónde entró";
  if (gasto && rep !== "mio" && reparto.reparto !== "mitad" && !reparto.reparto_con.length)
    errores.con = "Elegí con quién";
  if (gasto && rep === "mitad" && !pagadoPor && !reparto.reparto_con.length)
    errores.con = "Elegí con quién";

  // «Va a»: la parte del mes donde suma, con las reglas del motor
  const m0 = partesDeMes(mes);
  const ultimo = sumarMeses(mes, cuotas - 1);
  const m1 = partesDeMes(ultimo);
  const va = !gasto
    ? frec === "mensual"
      ? "Ingresos, todos los meses"
      : `Ingresos de ${nombreMes(mes)}`
    : deOtro
      ? `Cuenta con ${nombreDe(cat, con[0] ?? "")}`
      : frec === "mensual"
        ? "Fijos, todos los meses"
        : cuotas > 1
          ? `Cuotas, de ${nombreMes(mes)}${m0.anio === m1.anio ? "" : ` de ${m0.anio}`} a ${nombreMes(ultimo)} de ${m1.anio}`
          : esDaily
            ? `Daily de ${nombreMes(mes)}`
            : `Únicos de ${nombreMes(mes)}`;

  // «Así queda»
  const resumen: Linea[] = [];
  const pm = cuotas > 1 || frec === "mensual" ? " por mes" : "";
  const cero = money("0", moneda);
  const porCuota = (m: Money) => (cuotas > 1 ? (splitEven(m, cuotas)[0] ?? m) : m);
  const seRepite = () => {
    if (frec === "mensual")
      resumen.push({ label: "Se repite", value: `Todos los meses, el ${f.fecha.getDate()}` });
  };
  if (!gasto) {
    resumen.push({ label: "Entra", value: total ?? cero });
    resumen.push({ label: "Va a", value: va });
    seRepite();
  } else {
    let partes: ReturnType<typeof repartir> = [];
    let r: Reparto | null = null;
    const aparto = total && soloMio ? { soloMio: fraccionDe(soloMio, total) } : {};
    try {
      r =
        reparto.reparto === "mio"
          ? { tipo: "mio" }
          : reparto.reparto === "mitad"
            ? { tipo: "mitad", con: pagadoPor ? undefined : reparto.reparto_con[0], ...aparto }
            : reparto.reparto === "otro"
              ? { tipo: "otro", de: reparto.reparto_con[0] ?? "" }
              : { tipo: "varios", con: reparto.reparto_con, ...aparto };
      if (total) partes = repartir(total, pagadoPor ?? YO, r);
    } catch {
      // mientras elegís con quién (entre varios sin nadie), cuenta como todo tuyo
      partes = total ? repartir(total, pagadoPor ?? YO, { tipo: "mio" }) : [];
    }
    const mia = total && partes.length ? miParte(partes, total) : cero;
    if (deOtro) resumen.push({ label: "Tu gasto", value: "No suma a tu gasto" });
    else resumen.push({ label: con.length ? "Tu parte" : "Tu gasto", value: neg(mia) });
    if (total && soloMio)
      resumen.push({ label: "A dividir", value: sub(total, soloMio), sinSigno: true });
    if (cuotas > 1 && !deOtro) resumen.push({ label: "Cada cuota", value: neg(porCuota(mia)) });
    resumen.push({ label: "Va a", value: va });
    seRepite();
    if (!pagadoPor) {
      for (const id of con) {
        const per = cat.personas.find((p) => p.id === id);
        const suya = total && partes.length ? parteDe(partes, id, total) : cero;
        if (per && !per.daily_suma_a_cuenta && esDaily)
          resumen.push({ label: per.nombre, value: "Es daily, no suma a su cuenta" });
        else resumen.push({ label: `${nombreDe(cat, id)} te debe${pm}`, value: porCuota(suya) });
      }
    } else {
      resumen.push({
        label: `Le debés a ${nombreDe(cat, pagadoPor)}${pm}`,
        value: neg(porCuota(mia)),
      });
    }
  }

  return {
    gasto,
    moneda,
    total,
    pagadoPor,
    reparto,
    soloMio,
    deOtro,
    con,
    cuotas,
    medio,
    mes,
    esDaily,
    va,
    resumen,
    errores,
  };
}

/**
 * Las opciones de «Cuotas», con cuánto sale cada una si ya hay monto. Con `una`, la primera es 1: se paga una vez. La
 * primera cuota se lleva los centavos que no dividen justo, igual que en «Así queda».
 */
export function opcionesDeCuotas(total: Money | null, sim: string, una: boolean) {
  const cada = (n: number) => {
    const m = total && splitEven(total, n)[0];
    if (!m) return undefined;
    return `${formatAmount(Number(toDecimalString(m)), { currency: sim })} por mes`;
  };
  return [
    ...(una ? [{ value: "1", label: "1", hint: "Una vez" }] : []),
    ...CUOTAS_VALIDAS.map((n) => ({ value: String(n), label: String(n), hint: cada(n) })),
  ];
}

// ---------- MODO, el canal del pago ----------

const SIN_MODO = new Set(["efectivo", "saldo"]);

/**
 * Si el pago pudo salir de MODO: un gasto que pagaste vos (una vez, en cuotas o todos los meses), con una tarjeta o
 * el saldo de un banco (el de una billetera, como Mercado Pago, y el efectivo no pasan por MODO).
 */
export const puedeConModo = (c: Pick<Calculo, "gasto" | "pagadoPor" | "medio">) =>
  c.gasto && !c.pagadoPor && !SIN_MODO.has(c.medio?.tipo ?? "");

// ---------- de los números a lo que se guarda ----------

/** Grupo de un fijo cargado desde el panel (se cambia en Recurrentes y fijos): con tarjeta, una suscripción. */
const grupoNuevo = (medio: Medio | undefined) =>
  medio?.tipo === "credito" ? "suscripciones" : "servicios_casa";

/** El mes anterior a `mes` o `null` si un fijo termina antes de empezar (entonces se borra). */
function cambiosParaTerminarFijo(fijo: Fijo, mes: Mes, montos: FijoMonto[]): Cambio[] {
  if (fijo.desde >= mes) {
    return [
      ...montos.filter((m) => m.fijo_id === fijo.id).map((m) => borrarFila("fijo_montos", m)),
      borrarFila("fijos", fijo),
    ];
  }
  return [editar("fijos", fijo, { hasta: sumarMeses(mes, -1) })];
}

/** Lo que se guarda al apretar Guardar o Confirmar. */
export function cambiosDe(f: Form, c: Calculo, base: Base, ahora = new Date()): Cambio[] {
  const total = c.total;
  if (!total) return [];
  const importe = aTexto(total);
  const creado = ahora.toISOString();
  const comun = {
    medio_id: c.pagadoPor ? null : (c.medio?.id ?? null),
    pagado_por: c.pagadoPor,
    reparto: c.reparto.reparto,
    reparto_con: c.reparto.reparto_con,
  };
  const descripcion = f.nombre.trim();
  const nota = f.nota.trim() || null;
  const fecha = aFecha(f.fecha);
  const frec: Frec = !c.gasto && f.frec === "cuotas" ? "una" : f.frec;
  const tipo = c.gasto ? "gasto" : "ingreso";
  const canal = f.conModo && puedeConModo(c) ? "modo" : null;

  const movCampos = {
    ...comun,
    tipo,
    descripcion,
    fecha,
    hora: aHora(f.fecha),
    monto: importe,
    moneda: c.moneda,
    solo_mio: c.soloMio && aTexto(c.soloMio),
    es_daily: c.esDaily,
    mes_impacto: c.mes,
    estado: "confirmado",
    canal,
    nota,
  };
  const planCampos = {
    ...comun,
    descripcion,
    fecha_compra: fecha,
    total: importe,
    moneda: c.moneda,
    cantidad: c.cuotas,
    primer_mes: c.mes,
    canal,
    nota,
  };
  const fijoCampos = {
    ...comun,
    tipo,
    descripcion,
    moneda: c.moneda,
    dia_pago: f.fecha.getDate(),
    canal,
  };
  // la casilla está en el panel de fijos; acá sigue como estaba, salvo que ahora lo pague otra persona
  const sigueSumando = (x?: Fijo) => !!x?.suma_pagos && c.gasto && !c.pagadoPor;

  /** La entidad nueva, para cargar o cuando cambia de forma (de único a fijo, de fijo a cuotas…). */
  function nueva(
    origen?: { origen: string; origen_ref: string | null },
    fijoPrevio?: Fijo,
  ): Cambio[] {
    if (frec === "una") {
      return [
        crear("movimientos", {
          ...movCampos,
          id: nuevaId(),
          origen: origen?.origen ?? "manual",
          origen_ref: origen?.origen_ref ?? null,
          operacion_id: null,
          created_at: creado,
        }),
      ];
    }
    if (frec === "cuotas") {
      const mails = [
        "manual",
        "mail_mp",
        "mail_modo",
        "mail_santander",
        "apple_pay",
        "mercado_pago",
        "sheet",
      ];
      const o = origen && mails.includes(origen.origen) ? origen : null;
      return [
        crear("planes_de_cuotas", {
          ...planCampos,
          id: nuevaId(),
          origen: o?.origen ?? "manual",
          origen_ref: o?.origen_ref ?? null,
          created_at: creado,
        }),
      ];
    }
    const id = nuevaId();
    const desde = mesDe(fecha);
    return [
      crear("fijos", {
        ...fijoCampos,
        id,
        grupo: c.gasto ? (fijoPrevio?.grupo ?? grupoNuevo(c.medio)) : null,
        desde,
        hasta: null,
        meses: fijoPrevio?.meses ?? null,
        suma_pagos: sigueSumando(fijoPrevio),
        orden: 0,
        origen: "manual",
        origen_ref: null,
        created_at: creado,
      }),
      crear("fijo_montos", {
        id: nuevaId(),
        fijo_id: id,
        mes: desde,
        monto: importe,
        solo_ese_mes: false,
        created_at: creado,
      }),
    ];
  }

  switch (base.kind) {
    // lo del grupo se guarda con `useCambiosDeGrupo`
    case "gasto":
      return [];
    case "nuevo":
      return nueva();
    case "mov": {
      if (frec === "una") return [editar("movimientos", base.fila, movCampos)];
      return [borrarFila("movimientos", base.fila), ...nueva(base.fila)];
    }
    case "plan": {
      if (frec === "cuotas") return [editar("planes_de_cuotas", base.fila, planCampos)];
      return [borrarFila("planes_de_cuotas", base.fila), ...nueva(base.fila)];
    }
    case "fijo": {
      const fijo = base.fila;
      if (frec !== "mensual")
        return [...cambiosParaTerminarFijo(fijo, base.mes, base.montos), ...nueva()];
      // los montos que ya pasaron quedan en su moneda: termina ese fijo y arranca otro en la nueva
      if (c.moneda !== fijo.moneda)
        return [...cambiosParaTerminarFijo(fijo, base.mes, base.montos), ...nueva(undefined, fijo)];
      const grupo = c.gasto ? (fijo.grupo ?? grupoNuevo(c.medio)) : null;
      const out: Cambio[] = [
        editar("fijos", fijo, { ...fijoCampos, grupo, suma_pagos: sigueSumando(fijo) }),
      ];
      // un monto distinto rige de este mes en adelante (o pisa el «solo este mes» que ya había)
      const vigente = montoDeFijoEn(base);
      if (!vigente || dinero(vigente.monto, fijo.moneda).amount !== total.amount) {
        if (vigente && vigente.mes === base.mes)
          out.push(editar("fijo_montos", vigente, { monto: importe }));
        else
          out.push(
            crear("fijo_montos", {
              id: nuevaId(),
              fijo_id: fijo.id,
              mes: base.mes,
              monto: importe,
              solo_ese_mes: false,
              created_at: creado,
            }),
          );
      }
      return out;
    }
  }
}

/** Lo que se guarda al apretar Borrar. Un fijo no se borra entero: deja de sumar desde este mes. */
export function cambiosDeBorrar(base: Base): Cambio[] {
  switch (base.kind) {
    case "nuevo":
    case "gasto":
      return [];
    case "mov":
      return [borrarFila("movimientos", base.fila)];
    case "plan":
      return [borrarFila("planes_de_cuotas", base.fila)];
    case "fijo":
      return cambiosParaTerminarFijo(base.fila, base.mes, base.montos);
  }
}
