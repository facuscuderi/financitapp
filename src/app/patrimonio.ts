import type { Fila } from "../data";
import {
  type Currency,
  diasDelMes,
  type Fecha,
  type Mes,
  type Money,
  mesDe,
  partesDeMes,
  sumarMeses,
  type TablaDeCambio,
} from "../domain";
import { bancosAl, totalDeBancos } from "./bancos";
import { cartera, type Datos, evolucion, type Mercado, porciento, tablaDe } from "./inversiones";

/**
 * El patrimonio del Dashboard: lo invertido (la cartera de Inversiones, todas las plataformas) más los bancos y
 * billeteras (el último saldo cargado de cada cuenta). Todo en una moneda, con el MEP de cada día.
 */

export const BANCOS = "Bancos y billeteras";

/** Una parte del patrimonio: una plataforma de inversiones o los bancos y billeteras. */
export interface Parte {
  nombre: string;
  valor: Money;
  /** Sobre el total, en %. */
  pct: number | null;
}

export interface Patrimonio {
  total: Money;
  /** Lo que cambió en el mes, contra el cierre del anterior. */
  delMes: Money;
  delMesPct: number | null;
  /** Las plataformas de mayor a menor y, al final, los bancos y billeteras. */
  partes: Parte[];
  /** Ni inversiones ni saldos todavía. */
  vacio: boolean;
}

export interface DatosDePatrimonio {
  /** null si Inversiones todavía no cargó: el patrimonio sale solo de los bancos. */
  inversiones: { datos: Datos; mercado: Mercado } | null;
  cuentas: readonly Fila<"cuentas">[];
  saldos: readonly Fila<"saldos">[];
}

function finDeMes(mm: Mes): Fecha {
  const { anio, mes } = partesDeMes(mm);
  return `${mm}-${String(diasDelMes(anio, mes)).padStart(2, "0")}`;
}

const MERCADO_VACIO: Mercado = { cierres: [], vivos: new Map(), mep: [], mepHoy: null };

function tablaDeDatos(d: DatosDePatrimonio, hoyF: Fecha): TablaDeCambio {
  return tablaDe(d.inversiones?.mercado ?? MERCADO_VACIO, hoyF);
}

/** Bancos y billeteras a una fecha, en la moneda; sin el dólar de ese día, lo que está en la moneda. */
function bancosEn(
  d: DatosDePatrimonio,
  f: Fecha,
  moneda: Currency,
  tabla: TablaDeCambio,
  soloCuentas?: ReadonlySet<string>,
): bigint {
  const bancos = bancosAl(d.cuentas, d.saldos, f).filter(
    (b) => !soloCuentas || soloCuentas.has(b.cuenta.id),
  );
  const t = totalDeBancos(bancos, moneda, f, tabla);
  if (t) return t.amount;
  const propios = bancos.filter((b) => b.saldo?.currency === moneda);
  return totalDeBancos(propios, moneda, f, null)?.amount ?? 0n;
}

export function patrimonio(d: DatosDePatrimonio, moneda: Currency, hoyF: Fecha): Patrimonio {
  const tabla = tablaDeDatos(d, hoyF);
  const inv = d.inversiones
    ? cartera(d.inversiones.datos, d.inversiones.mercado, "total", moneda, hoyF)
    : null;
  const enBancos = bancosEn(d, hoyF, moneda, tabla);
  const total = (inv?.total.amount ?? 0n) + enBancos;

  // en el mes, los bancos cambian solo en las cuentas que ya tenían saldo al cierre del anterior: una cuenta
  // recién cargada no es plata que ganaste
  const antes = finDeMes(sumarMeses(mesDe(hoyF), -1));
  const conSaldoAntes = new Set(
    bancosAl(d.cuentas, d.saldos, antes)
      .filter((b) => b.saldo)
      .map((b) => b.cuenta.id),
  );
  const deltaBancos =
    bancosEn(d, hoyF, moneda, tabla, conSaldoAntes) -
    bancosEn(d, antes, moneda, tabla, conSaldoAntes);
  const delMes = (inv?.delMes.amount ?? 0n) + deltaBancos;
  const base = total - delMes;

  const mon = (amount: bigint): Money => ({ amount, currency: moneda });
  const pct = (v: bigint) => porciento(v, total);
  const partes: Parte[] = (inv?.plataformas ?? [])
    .filter((p) => p.valor.amount !== 0n)
    .sort((a, b) =>
      b.valor.amount > a.valor.amount ? 1 : b.valor.amount < a.valor.amount ? -1 : 0,
    )
    .map((p) => ({ nombre: p.nombre, valor: p.valor, pct: pct(p.valor.amount) }));
  const hayBancos = bancosAl(d.cuentas, d.saldos, hoyF).some((b) => b.saldo);
  if (hayBancos) partes.push({ nombre: BANCOS, valor: mon(enBancos), pct: pct(enBancos) });

  return {
    total: mon(total),
    delMes: mon(delMes),
    delMesPct: base > 0n ? porciento(delMes, base) : null,
    partes,
    vacio: !partes.length,
  };
}

export interface PuntoDelAnio {
  fecha: Fecha;
  /** «ene». */
  label: string;
  /** «enero 2026», o «Hoy». */
  title: string;
}

const CORTO = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const LARGO = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
];

/**
 * El cierre de cada mes de este año (el actual, a hoy) y el del mismo mes del año pasado, para comparar.
 * Un mes del año pasado en el que todavía no había nada queda en null (la línea arranca después).
 */
export function evolucionDelAnio(
  d: DatosDePatrimonio,
  moneda: Currency,
  hoyF: Fecha,
): { puntos: PuntoDelAnio[]; serie: bigint[]; anterior: (bigint | null)[] } {
  const actual = mesDe(hoyF);
  const { anio, mes } = partesDeMes(actual);
  const puntos: PuntoDelAnio[] = [];
  const antes: { fecha: Fecha }[] = [];
  for (let i = 1; i <= mes; i++) {
    const mm = `${anio}-${String(i).padStart(2, "0")}`;
    puntos.push({
      fecha: mm === actual ? hoyF : finDeMes(mm),
      label: CORTO[i - 1] ?? "",
      title: mm === actual ? "Hoy" : `${LARGO[i - 1]} ${anio}`,
    });
    antes.push({ fecha: finDeMes(sumarMeses(mm, -12)) });
  }
  const tabla = tablaDeDatos(d, hoyF);
  const valores = (pts: readonly { fecha: Fecha }[]) => {
    const inv = d.inversiones
      ? evolucion(
          d.inversiones.datos,
          d.inversiones.mercado,
          pts.map((p) => ({ ...p, label: "", title: "" })),
          moneda,
          hoyF,
        )
      : pts.map(() => 0n);
    return pts.map((p, i) => (inv[i] ?? 0n) + bancosEn(d, p.fecha, moneda, tabla));
  };
  return {
    puntos,
    serie: valores(puntos),
    anterior: valores(antes).map((v) => (v === 0n ? null : v)),
  };
}
