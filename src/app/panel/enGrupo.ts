/**
 * Lo que cambia en el panel cuando el gasto es con alguien del grupo, sin la UI: si entra o no, a dónde va, las partes de cada uno,
 * «Así queda» con el saldo que deja y qué pasa si la otra persona lo cambió mientras lo tenías abierto. Se guarda con
 * `useCambiosDeGrupo`, nunca con `cambiosDe`.
 */
import type { DatosDelGrupo, Fila, GastoAGuardar, MiFila } from "../../data";
import { cuentaDelGrupo, necesitaDolar } from "../../data/grupoCuenta";
import { dinero } from "../../data/motor";
import {
  type Currency,
  diasEntre,
  dividirEnGrupo,
  type Fecha,
  type Mes,
  type Money,
  mesDe,
  mesesEntre,
  neg,
  type ParteDeGrupo,
  partesDeMes,
  splitEven,
  sub,
  sumarMeses,
  toDecimalString,
  zero,
} from "../../domain";
import type { Dolar } from "../cambio";
import { hoy, MESES, mesConAnio, nombreDelDia, nombreMes } from "../formato";
import type { GastoAbierto } from "../gastoAbierto";
import type { GrupoCon } from "../grupo";
import {
  aFecha,
  aHora,
  aInput,
  aMoney,
  type Base,
  type Calculo,
  type Catalogo,
  calcular,
  deFecha,
  type Form,
  formDe,
  type Guardado,
  type Linea,
  monedaDe,
  puedeConModo,
  type Rep,
  VOS,
  vaAlDaily,
} from "./formulario";

// ---------- si entra al grupo ----------

export interface Destino {
  g: GrupoCon;
  /** Por qué no entra, si no entra. */
  no: string | null;
}

/**
 * Si este gasto es de un grupo: está el otro miembro, ya sea porque pagó o porque se divide con él. Un fijo, algo con alguien más o
 * algo de antes del arranque sigue como siempre, en tu cuenta sola, y se dice por qué (`no`). Null si no hay nadie de un grupo.
 */
export function destinoDe(
  f: Pick<Form, "frec">,
  c: Pick<Calculo, "gasto" | "pagadoPor" | "con" | "cuotas">,
  mes: Mes,
  grupos: readonly GrupoCon[],
): Destino | null {
  if (!c.gasto) return null;
  const gente = new Set([...(c.pagadoPor ? [c.pagadoPor] : []), ...c.con]);
  const g = grupos.find((x) => gente.has(x.persona));
  if (!g) return null;
  const no =
    f.frec === "mensual"
      ? "No entra: es un gasto fijo"
      : gente.size > 1
        ? "No entra: hay alguien que no está en el grupo"
        : sumarMeses(mes, c.cuotas - 1) < g.desde
          ? `No entra: el grupo arranca en ${nombreMes(g.desde)}`
          : null;
  return { g, no };
}

// ---------- a dónde va ----------

export interface Va {
  esDaily: boolean;
  /** El mes en que suma, o el de la primera cuota. */
  mes: Mes;
  /** Si se pregunta «Va a» (Daily o Del mes). */
  eligeVa: boolean;
  /** Si se pregunta el mes. */
  eligeMes: boolean;
}

/**
 * Si pagaste vos, lo dice el medio, como siempre. Si pagó la otra persona no se sabe con qué, y sin tarjetas cargadas tampoco se
 * puede decir que fue con crédito: ahí se elige.
 */
export function aDondeVa(
  f: Form,
  c: Pick<Calculo, "pagadoPor" | "cuotas" | "medio" | "mes">,
  cat: Catalogo,
  /** Lo guardado, mientras no se toque la fecha, el medio ni quién pagó. */
  guardado?: Guardado,
  /** Si se carga desde el Daily o el grupo: ahí el efectivo va al Daily. */
  enDaily = false,
): Va {
  const mesFecha = mesDe(aFecha(f.fecha));
  const conCredito = cat.medios.some((m) => m.tipo === "credito" && !m.borrado_at);
  const pregunta = !!c.pagadoPor || !conCredito;
  const enCuotas = c.cuotas > 1;
  if (!pregunta) {
    const esDaily = !enCuotas && (guardado?.esDaily ?? vaAlDaily(c.medio, enDaily));
    return { esDaily, mes: esDaily ? mesFecha : c.mes, eligeVa: false, eligeMes: false };
  }
  const esDaily = !enCuotas && (f.vaA ?? "daily") === "daily";
  const elegido = f.mesVa ?? sumarMeses(mesFecha, 1);
  return {
    esDaily,
    // no puede sumar antes de la compra
    mes: esDaily || elegido < mesFecha ? mesFecha : elegido,
    eligeVa: !enCuotas,
    eligeMes: !esDaily,
  };
}

/** Los meses para elegir: de este (o del guardado, si es de antes) a tres más. */
export function mesesParaElegir(elegido: Mes, mesHoy: Mes) {
  const desde = elegido < mesHoy ? elegido : mesHoy;
  const hasta = [sumarMeses(mesHoy, 3), elegido].sort()[1] ?? mesHoy;
  return Array.from({ length: mesesEntre(desde, hasta) + 1 }, (_, k) => {
    const m = sumarMeses(desde, k);
    return { value: m, label: mesConAnio(m) };
  });
}

// ---------- lo que se guarda ----------

/** Lo que apartó la otra persona («Solo mío» suyo), que al editar sigue estando. */
export const soloDelOtro = (a: GastoAbierto | null, g: GrupoCon): Money | null => {
  const p = a?.partes.find((x) => x.miembro_id === g.otro);
  return a && p?.solo ? dinero(p.solo, a.gasto.moneda) : null;
};

/**
 * Uno del grupo por el mismo monto y con hasta un día de diferencia: lo mismo que mira la base. Se busca antes de guardar para
 * preguntar en el acto.
 */
export function parecidoA(
  x: Pick<GastoAGuardar, "id" | "total" | "fecha">,
  gastos: readonly Fila<"gastos_de_grupo">[],
): Fila<"gastos_de_grupo"> | undefined {
  return gastos.find(
    (g) =>
      g.id !== x.id &&
      !g.borrado_at &&
      g.moneda === x.total.currency &&
      dinero(g.total, g.moneda).amount === x.total.amount &&
      Math.abs(diasEntre(g.fecha, x.fecha)) <= 1,
  );
}

/** Las partes; null si no hay total o lo apartado lo supera. */
function partesDe(
  c: Calculo,
  g: GrupoCon,
  solo: Money | null,
  soloOtro: Money | null,
): ParteDeGrupo[] | null {
  if (!c.total) return null;
  const pago = c.pagadoPor ? g.otro : g.yo;
  const entre = [...(c.deOtro ? [] : [g.yo]), ...(c.reparto.reparto === "mio" ? [] : [g.otro])];
  const solos = new Map<string, Money>();
  if (entre.length > 1 && c.cuotas === 1) {
    if (solo) solos.set(g.yo, solo);
    if (soloOtro) solos.set(g.otro, soloOtro);
  }
  try {
    return dividirEnGrupo(c.total, pago, entre, solos);
  } catch {
    return null;
  }
}

export interface CalculoDeGrupo {
  va: Va;
  /** Lo que se guarda; null si falta algo. */
  x: GastoAGuardar | null;
  /** Si queda todo de quien pagó: no hay nada para el grupo. Al editar, es sacarlo. */
  queda: "grupo" | "tuyo" | "suyo";
  resumen: Linea[];
  errorDeSolo: string | null;
}

/** Los números del panel cuando el gasto es del grupo. `c`: los de siempre, de `calcular`. */
export function calcularEnGrupo(x: {
  id: string;
  f: Form;
  c: Calculo;
  cat: Catalogo;
  g: GrupoCon;
  abierto: GastoAbierto | null;
  /** Lo del grupo, para decir cómo queda el saldo. */
  datos: DatosDelGrupo | null;
  /** La moneda en que se dice el saldo: la de la pantalla, aunque el gasto esté en la otra. */
  vista?: Currency;
  cambio?: Dolar | null;
  guardado?: Guardado;
  enDaily?: boolean;
  hoyF?: Fecha;
}): CalculoDeGrupo {
  const { f, c, g, abierto } = x;
  const hoyF = x.hoyF ?? hoy();
  const va = aDondeVa(f, c, x.cat, x.guardado, x.enDaily);
  const divide = c.reparto.reparto === "mitad";
  const solo = divide && c.cuotas === 1 ? aMoney(f.soloMio ?? null, c.moneda) : null;
  const soloOtro = divide && c.cuotas === 1 ? soloDelOtro(abierto, g) : null;
  const partes = partesDe(c, g, solo, soloOtro);
  const queda = c.reparto.reparto === "mio" ? (c.pagadoPor ? "grupo" : "tuyo") : ("grupo" as const);
  const gasto: GastoAGuardar | null =
    partes && c.total && queda === "grupo"
      ? {
          id: x.id,
          grupo: g.id,
          descripcion: f.nombre.trim(),
          fecha: aFecha(f.fecha),
          hora: aHora(f.fecha),
          total: c.total,
          pagadoPor: c.pagadoPor ? g.otro : g.yo,
          mes: va.mes,
          esDaily: va.esDaily,
          cuotas: c.cuotas,
          partes,
          medio: c.pagadoPor ? null : (c.medio?.id ?? null),
          canal: f.conModo && puedeConModo(c) ? "modo" : null,
          nota: f.nota.trim() || null,
        }
      : null;
  return {
    va,
    x: gasto,
    queda,
    resumen: resumenEnGrupo(c, g, va, partes, gasto, { ...x, soloOtro, hoyF }),
    errorDeSolo: c.total && !partes ? "Tiene que ser menos que el total" : null,
  };
}

/** El grupo con este gasto en lugar del que estaba. */
export function conEsteGasto(d: DatosDelGrupo, x: GastoAGuardar | null, id: string): DatosDelGrupo {
  const era = d.gastos.find((g) => g.id === id);
  const gastos = d.gastos.filter((g) => g.id !== id);
  const partes = d.partes.filter((p) => p.gasto_id !== id);
  if (!x) return { ...d, gastos, partes };
  return {
    ...d,
    gastos: [
      ...gastos,
      {
        id,
        grupo_id: x.grupo,
        descripcion: x.descripcion,
        fecha: x.fecha,
        hora: x.hora,
        total: toDecimalString(x.total),
        moneda: x.total.currency,
        pagado_por: x.pagadoPor,
        mes: x.mes,
        es_daily: x.esDaily,
        cantidad: x.cuotas,
        saldado_hasta: era?.saldado_hasta ?? null,
        version: era?.version ?? 1,
        borrado_at: null,
        created_at: era?.created_at ?? "",
      },
    ],
    partes: [
      ...partes,
      ...x.partes.map((p) => ({
        gasto_id: id,
        miembro_id: p.miembro,
        grupo_id: x.grupo,
        monto: toDecimalString(p.monto),
        solo: p.solo && toDecimalString(p.solo),
      })),
    ],
  };
}

/** «Agos te debe $ 1.000», «Vos le debés $ 1.000», «Quedan a mano». */
export const lineaDeSaldo = (label: string, saldo: Money, nombre: string): Linea =>
  saldo.amount === 0n
    ? { label, value: "Quedan a mano" }
    : {
        label,
        value: saldo,
        antes: saldo.amount > 0n ? `${nombre} te debe` : "Vos le debés",
        deuda: true,
      };

function resumenEnGrupo(
  c: Calculo,
  g: GrupoCon,
  va: Va,
  partes: ParteDeGrupo[] | null,
  x: GastoAGuardar | null,
  o: {
    id: string;
    datos: DatosDelGrupo | null;
    soloOtro: Money | null;
    hoyF: Fecha;
    vista?: Currency;
    cambio?: Dolar | null;
  },
): Linea[] {
  const cero = zero(c.moneda);
  const n = c.cuotas;
  const pm = n > 1 ? " por mes" : "";
  const de = (m: string) => partes?.find((p) => p.miembro === m)?.monto ?? cero;
  const porMes = (m: Money) => (n > 1 ? (splitEven(m, n)[0] ?? m) : m);
  const mia = partes ? de(g.yo) : c.reparto.reparto === "mio" ? (c.total ?? cero) : cero;
  const divide = c.reparto.reparto === "mitad";
  const out: Linea[] = [
    {
      label: (divide ? "Tu parte" : "Tu gasto") + pm,
      value: c.deOtro ? "No suma a tu gasto" : neg(porMes(mia)),
    },
  ];
  if (o.soloOtro) out.push({ label: `Solo de ${g.nombre}`, value: o.soloOtro, sinSigno: true });
  const suya = de(g.otro);
  if (divide || c.deOtro)
    out.push({ label: `Parte de ${g.nombre}${pm}`, value: porMes(suya), sinSigno: true });

  const quienes = divide
    ? `${va.esDaily ? ", el tuyo y el de" : ", para vos y para"} ${g.nombre}`
    : c.deOtro
      ? `, solo ${va.esDaily ? "el de" : "para"} ${g.nombre}`
      : "";
  const ultimo = sumarMeses(va.mes, n - 1);
  out.push({
    label: "Suma en",
    value: va.esDaily
      ? `Daily de ${nombreMes(va.mes)}${quienes}`
      : n > 1
        ? `Cuotas, ${nombreMes(va.mes)} a ${nombreMes(ultimo)}${partesDeMes(ultimo).anio > partesDeMes(va.mes).anio + 1 || n > 12 ? ` de ${partesDeMes(ultimo).anio}` : ""}`
        : `Únicos de ${nombreMes(va.mes)}${quienes}`,
  });
  if (c.reparto.reparto === "mio" && !c.pagadoPor) {
    out.push({ label: "Grupo", value: "No entra: es todo tuyo" });
    return out;
  }
  if (!o.datos || !x) return out;

  // lo de un mes que viene no mueve el saldo de hoy: entra solo, el 1 de ese mes
  const mesHoy = mesDe(o.hoyF);
  const con = conEsteGasto(o.datos, x, o.id);
  const vista = o.vista ?? "ARS";
  // sin el dólar, mejor no decir un saldo que mentir uno
  if (!o.cambio && necesitaDolar(con, g.yo, vista)) return out;
  const cuenta = (m: Mes) => cuentaDelGrupo(con, g.yo, m, vista, o.cambio);
  const saldado = con.gastos.find((y) => y.id === o.id)?.saldado_hasta;
  const entra = saldado && saldado >= va.mes ? sumarMeses(saldado, 1) : va.mes;
  if (entra > mesHoy) {
    const l = cuenta(entra).lineas.find((y) => y.gasto?.id === o.id);
    const dia = `${n > 1 ? "Desde el" : "El"} 1 de ${nombreMes(entra)},`;
    if (l) out.push({ label: "Entra al saldo", value: l.efecto, antes: dia });
  } else out.push(lineaDeSaldo("El saldo queda", cuenta(mesHoy).saldo, g.nombre));
  return out;
}

/** Un movimiento tuyo que se divide a medias con `persona`, tal como llegó. Null si no entra al grupo. */
export function aMediasEnGrupo(
  m: Fila<"movimientos">,
  persona: string,
  cat: Catalogo,
  grupos: readonly GrupoCon[],
  id: string,
): { g: GrupoCon; x: GastoAGuardar; va: Va } | null {
  const base: Base = { kind: "mov", fila: m };
  const f: Form = { ...formDe(base, cat), medio: m.medio_id, rep: "mitad", con: [persona] };
  const c = calcular(f, cat, monedaDe(base));
  const va = aDondeVa(f, c, cat);
  const d = destinoDe(f, c, va.mes, grupos);
  if (!d || d.no) return null;
  const { x } = calcularEnGrupo({ id, f, c, cat, g: d.g, abierto: null, datos: null });
  return x && { g: d.g, x, va };
}

// ---------- uno que ya está cargado ----------

/** De un gasto del grupo al formulario: es la compra entera, vista desde tu cuenta. */
export function formDeGasto(a: GastoAbierto, g: GrupoCon): Form {
  const { gasto, partes, mia } = a;
  const mi = partes.find((p) => p.miembro_id === g.yo);
  const suya = partes.find((p) => p.miembro_id === g.otro);
  const pagueYo = gasto.pagado_por === g.yo;
  const rep: Rep = mi && suya ? "mitad" : mi ? "mio" : "otro";
  return {
    tipo: "gasto",
    monto: aInput(gasto.total),
    nombre: gasto.descripcion,
    fecha: deFecha(gasto.fecha, gasto.hora),
    medio: mia?.medio_id ?? null,
    quien: pagueYo ? VOS : g.persona,
    frec: gasto.cantidad > 1 ? "cuotas" : "una",
    cuotas: gasto.cantidad,
    rep: pagueYo ? rep : suya ? "mitad" : "mio",
    con: pagueYo && suya ? [g.persona] : [],
    soloMio: mi?.solo ? aInput(mi.solo) : null,
    conModo: mia?.canal === "modo",
    nota: mia?.nota ?? "",
    vaA: gasto.es_daily ? "daily" : "mes",
    mesVa: gasto.es_daily ? sumarMeses(gasto.mes, 1) : gasto.mes,
  };
}

export const guardadoDeGasto = (a: GastoAbierto): Guardado => ({
  mes: a.gasto.mes,
  esDaily: a.gasto.es_daily,
  sinMedio: !a.mia?.medio_id && !a.mia?.pagado_por,
});

/** «Lo cargó Agos hoy a las 17:12», «Lo cargaste vos el domingo a las 9:05». */
export function loCargo(a: GastoAbierto, g: GrupoCon, ahora = new Date()): string | undefined {
  if (!a.cargo) return undefined;
  const d = new Date(a.cargo.created_at);
  const f = hoy(d);
  const hoyF = hoy(ahora);
  const hace = Math.round((deFecha(hoyF).getTime() - deFecha(f).getTime()) / 864e5);
  const cuando =
    f === hoyF
      ? "hoy"
      : hace < 6
        ? `el ${(nombreDelDia(f, hoyF).split(" ")[0] ?? "").toLowerCase()}`
        : `el ${d.getDate()} de ${MESES[d.getMonth()]}`;
  const hora = `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;
  return `${a.cargo.miembro_id === g.yo ? "Lo cargaste vos" : `Lo cargó ${g.nombre}`} ${cuando} a las ${hora}`;
}

/** El gasto del grupo que hay detrás de lo que se abre, si es uno. */
export function gastoDeLaBase(base: Base): string | null {
  if (base.kind === "gasto") return base.id;
  if (base.kind !== "mov" && base.kind !== "plan") return null;
  return base.fila.gasto_id && base.fila.mi_parte !== null ? base.fila.gasto_id : null;
}

/** Tu fila, si lo que se abre es algo tuyo que todavía no está en el grupo. */
export const miFilaSuelta = (base: Base): MiFila | undefined =>
  (base.kind === "mov" || base.kind === "plan") && !gastoDeLaBase(base) ? base.fila : undefined;

// ---------- los dos a la vez ----------

const CAMPOS = [
  { claves: ["nombre"], dice: "el concepto" },
  { claves: ["monto"], dice: "el total" },
  { claves: ["cuotas", "frec"], dice: "las cuotas" },
  { claves: ["fecha"], dice: "la fecha" },
  { claves: ["quien", "rep", "con"], dice: "cómo se divide" },
  { claves: ["vaA", "mesVa"], dice: "a dónde va" },
] as const satisfies readonly { claves: readonly (keyof Form)[]; dice: string }[];

const huella = (f: Form, claves: readonly (keyof Form)[]) =>
  JSON.stringify(claves.map((k) => (k === "fecha" ? aFecha(f.fecha) + aHora(f.fecha) : f[k])));

export interface Junte {
  /** Lo tuyo con lo nuevo de la otra persona: donde los dos tocaron lo mismo, va lo de ella. */
  form: Form;
  /** Los campos en que chocaron. */
  chocan: string[];
  /** Si chocaron en el total: el que había, el suyo y el tuyo. */
  total: { era: number | null; suyo: number | null; mio: number | null } | null;
}

/** Junta lo que cambiaste con lo que cambió la otra persona mientras lo tenías abierto. */
export function juntar(era: Form, mio: Form, suyo: Form): Junte {
  let form: Form = { ...mio };
  const chocan: string[] = [];
  for (const { claves, dice } of CAMPOS) {
    const [a, b, c] = [era, mio, suyo].map((f) => huella(f, claves));
    if (a === c || b === c) continue;
    form = { ...form, ...Object.fromEntries(claves.map((k) => [k, suyo[k]])) };
    if (a !== b) chocan.push(dice);
  }
  return {
    form,
    chocan,
    total: chocan.includes("el total")
      ? { era: era.monto, suyo: suyo.monto, mio: mio.monto }
      : null,
  };
}

/** Lo que dice de cómo se dividió un gasto que ya está. */
export function comoSeDivide(partes: readonly Fila<"partes">[], g: GrupoCon): string {
  const tiene = (m: string) => partes.some((p) => p.miembro_id === m);
  if (tiene(g.yo) && tiene(g.otro)) {
    const montos = new Set(partes.map((p) => p.monto));
    return partes.some((p) => p.solo) || (montos.size > 1 && !casiIguales(partes))
      ? "En partes distintas"
      : "Mitad y mitad";
  }
  return tiene(g.yo) ? "Todo tuyo" : `Todo de ${g.nombre}`;
}

/** Un centavo de diferencia es el que no divide justo. */
const casiIguales = (partes: readonly Fila<"partes">[]) => {
  const [a, b] = partes.map((p) => dinero(p.monto, "ARS"));
  if (!a || !b) return false;
  const d = sub(a, b).amount;
  return d >= -1n && d <= 1n;
};
