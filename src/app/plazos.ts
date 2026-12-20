import type { Fila } from "../data";
import {
  type Cantidad,
  type Cotizacion,
  type Currency,
  cantidad,
  DECIMALS,
  diasEntre,
  type EstadoDelPlazo,
  estadoDelPlazo,
  type Fecha,
  type Money,
  money,
  type PlazoFijo,
  partesDeFecha,
  type TablaDeCambio,
  tablaDeCambio,
} from "../domain";
import { MESES } from "./formato";
import type { ActivoF, Datos, Mercado, Op } from "./inversiones";

/**
 * Los plazos fijos de un activo (el fixed de Nexo) para su detalle: lo bloqueado sigue en la tenencia,
 * esto dice cuánto está libre, cuánto en plazo fijo, lo que lleva de interés y lo que pagó cada uno.
 */

export type PlazoF = Fila<"plazos_fijos">;

/** Un ticker que el motor sabe contar (USDT, NEXO, BTC); si no, null. */
export function monedaDe(ticker: string | undefined): Currency | null {
  return ticker && ticker in DECIMALS ? (ticker as Currency) : null;
}

/**
 * Las cripto contra el dólar día por día (cierres y el precio de ahora), más el USDT a la par: con esto un
 * plazo que paga en NEXO pasa cada día a NEXO al precio de ese día, y lo que lleva se ve en dólares.
 */
export function tablaDePlazos(datos: Datos, mercado: Mercado, hoyF: Fecha): TablaDeCambio {
  const cot: Cotizacion[] = [{ fecha: "2000-01-01", de: "USDT", a: "USD", tasa: "1" }];
  const cripto = new Map<string, Currency>();
  for (const a of datos.activos) {
    const m = monedaDe(a.ticker);
    if (m && m !== "USD" && m !== "ARS" && m !== "USDT") cripto.set(a.id, m);
  }
  for (const c of mercado.cierres) {
    const m = cripto.get(c.activo_id);
    if (m && c.moneda === "USD" && Number(c.precio) > 0)
      cot.push({ fecha: c.fecha, de: m, a: "USD", tasa: c.precio });
  }
  for (const [id, m] of cripto) {
    const v = mercado.vivos.get(id);
    if (v && v.moneda === "USD" && Number(v.precio) > 0)
      cot.push({ fecha: hoyF, de: m, a: "USD", tasa: v.precio });
  }
  return tablaDeCambio(cot);
}

/** El plazo como lo cuenta el motor; null si el activo no es una moneda que conozca. */
export function aMotorPlazo(p: PlazoF, activos: ReadonlyMap<string, ActivoF>): PlazoFijo | null {
  const activo = monedaDe(activos.get(p.activo_id)?.ticker);
  if (!activo) return null;
  const pagaEn = p.paga_en_id ? monedaDe(activos.get(p.paga_en_id)?.ticker) : activo;
  return {
    desde: p.desde,
    hasta: p.hasta,
    activo,
    cantidad: p.cantidad,
    tasa: p.tasa ?? "0",
    pagaEn: pagaEn ?? activo,
  };
}

/** Estado del plazo a hoy, o null si falta algo para calcularlo (la tasa, o el precio del NEXO de esos días). */
export function estadoDe(
  p: PlazoF,
  activos: ReadonlyMap<string, ActivoF>,
  hoyF: Fecha,
  tabla: TablaDeCambio,
): EstadoDelPlazo | null {
  const pf = aMotorPlazo(p, activos);
  if (!pf || p.tasa === null) return null;
  try {
    return estadoDelPlazo(pf, hoyF, tabla);
  } catch {
    return null;
  }
}

/** Lo bloqueado hoy: los plazos que ya empezaron y todavía no vencieron. */
export const enCurso = (p: PlazoF, hoyF: Fecha) => p.desde <= hoyF && hoyF < p.hasta;

/** Los intereses que pagó un plazo: los de su plataforma el día que vence, marcados por Nexo como del plazo. */
export function pagosDe(p: PlazoF, ops: readonly Op[]): Op[] {
  return ops.filter(
    (o) =>
      o.tipo === "interes" &&
      o.plataforma_id === p.plataforma_id &&
      o.fecha === p.hasta &&
      (o.nota ?? "").includes("Term Deposit"),
  );
}

export interface FilaPlazo {
  id: string;
  grupo: "Vigente" | "Terminados";
  plazo: PlazoF;
  desde: string;
  hasta: string;
  bloqueado: string;
  tasa: string;
  interes: string;
  /** Lo que pagó (o pagaría, estimado) en dólares. */
  usd: Money | null;
}

const NB = "\u00a0";

/** «4 nov 2026». */
export function fechaConAnio(f: Fecha): string {
  const { anio, mes, dia } = partesDeFecha(f);
  return `${dia} ${(MESES[mes - 1] ?? "").slice(0, 3)} ${anio}`;
}

/** «2 de febrero», o «2 de febrero de 2027» con el año. */
export function fechaLarga(f: Fecha, conAnio = false): string {
  const { anio, mes, dia } = partesDeFecha(f);
  return `${dia} de ${MESES[mes - 1] ?? ""}${conAnio ? ` de ${anio}` : ""}`;
}

/** Una cantidad del motor con formato argentino y `dec` decimales: «5.000,00». */
export function cantTexto(c: Cantidad, dec = 2): string {
  const escala = 10n ** BigInt(12 - dec);
  const neg = c < 0n;
  const r = ((neg ? -c : c) + escala / 2n) / escala;
  const s = r.toString().padStart(dec + 1, "0");
  const ent = (dec ? s.slice(0, -dec) : s).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${neg ? "−" : ""}${ent}${dec ? `,${s.slice(-dec)}` : ""}`;
}

/** «11,50 %» de una tasa guardada como fracción («0.115»). */
export function tasaTexto(fraccion: string | null, dec = 2): string {
  if (fraccion === null) return "Sin tasa";
  return `${(Number(fraccion) * 100).toFixed(dec).replace(".", ",")}${NB}%`;
}

/** Un monto del motor en texto, con su unidad: «129,23 NEXO». */
export function conUnidad(m: Money, dec = 2): string {
  const c = m.amount * 10n ** BigInt(12 - DECIMALS[m.currency]);
  return `${cantTexto(c, dec)}${NB}${m.currency}`;
}

/** El vigente arriba (con lo que pagaría al vencer, estimado) y los terminados con lo que pagaron. */
export function filasDePlazos(
  plazos: readonly PlazoF[],
  ops: readonly Op[],
  activos: ReadonlyMap<string, ActivoF>,
  hoyF: Fecha,
  tabla: TablaDeCambio,
): FilaPlazo[] {
  const ticker = (id: string) => activos.get(id)?.ticker ?? "";
  const vigentes = plazos
    .filter((p) => p.hasta > hoyF)
    .sort((a, b) => (a.desde < b.desde ? -1 : 1));
  const terminados = plazos
    .filter((p) => p.hasta <= hoyF)
    .sort((a, b) => (a.desde > b.desde ? -1 : 1));
  const base = (p: PlazoF) => ({
    id: p.id,
    plazo: p,
    desde: fechaConAnio(p.desde),
    hasta: fechaConAnio(p.hasta),
    bloqueado: `${cantTexto(cantidad(p.cantidad))}${NB}${ticker(p.activo_id)}`,
  });

  const filas: FilaPlazo[] = vigentes.map((p) => {
    const e = estadoDe(p, activos, hoyF, tabla);
    let usd: Money | null = null;
    if (e) {
      try {
        usd = tabla.convertir(e.alVencimiento, "USD", hoyF);
      } catch {
        usd = null;
      }
    }
    return {
      ...base(p),
      grupo: "Vigente",
      tasa: tasaTexto(p.tasa),
      interes: e ? `Unos ${conUnidad(e.alVencimiento)}` : "Sin tasa",
      usd,
    };
  });

  for (const p of terminados) {
    const pagos = pagosDe(p, ops);
    let enDolares = 0n;
    let conDolares = false;
    const partes: string[] = [];
    for (const o of pagos) {
      const m = monedaDe(ticker(o.activo_id ?? ""));
      if (m && o.cantidad) partes.push(conUnidad(money(o.cantidad, m)));
      if (o.monto && o.moneda) {
        try {
          enDolares += tabla.convertir(money(o.monto, o.moneda as Currency), "USD", o.fecha).amount;
          conDolares = true;
        } catch {
          // un pago en una moneda sin cotización no suma a «En dólares»
        }
      }
    }
    const usd: Money | null = conDolares ? { amount: enDolares, currency: "USD" } : null;
    // la tasa que dio: lo que pagó en dólares sobre lo bloqueado, por año
    const dias = diasEntre(p.desde, p.hasta);
    const bloq = Number(p.cantidad);
    const tasa =
      usd && bloq > 0 && dias > 0
        ? tasaTexto(String(((Number(usd.amount) / 100) * 365) / (bloq * dias)))
        : tasaTexto(p.tasa);
    filas.push({
      ...base(p),
      grupo: "Terminados",
      tasa,
      interes: partes.length
        ? partes.length > 1
          ? `${partes.slice(0, -1).join(", ")} y ${partes.at(-1)}`
          : (partes[0] ?? "")
        : "Sin pago cargado",
      usd,
    });
  }
  return filas;
}

export interface Donde {
  /** Lo que tenés en la plataforma, libre: rinde y se saca cuando quieras. */
  libre: Cantidad;
  /** Lo bloqueado hoy. */
  bloqueado: Cantidad;
  /** El plazo en curso (el primero, si hay varios). */
  plazo: PlazoF | null;
  enCurso: number;
  /** Lo que lleva hoy de interés, en lo que paga (NEXO), y en dólares a precio de hoy. */
  devengado: Money | null;
  devengadoUsd: Money | null;
}

/** Cuánto de lo que tenés en una plataforma está libre y cuánto en plazo fijo, con lo que lleva de interés. */
export function dondeEsta(
  tenencia: Cantidad,
  plazos: readonly PlazoF[],
  activos: ReadonlyMap<string, ActivoF>,
  hoyF: Fecha,
  tabla: TablaDeCambio,
): Donde {
  const curso = plazos.filter((p) => enCurso(p, hoyF)).sort((a, b) => (a.desde < b.desde ? -1 : 1));
  const bloqueado = curso.reduce((t, p) => t + cantidad(p.cantidad), 0n);
  // si hay varios en curso, suma los que pagan en lo mismo que el primero
  const estados = curso.map((p) => estadoDe(p, activos, hoyF, tabla)).filter((e) => e !== null);
  const moneda = estados[0]?.devengado.currency;
  const devengado: Money | null = moneda
    ? {
        amount: estados
          .filter((e) => e.devengado.currency === moneda)
          .reduce((t, e) => t + e.devengado.amount, 0n),
        currency: moneda,
      }
    : null;
  let devengadoUsd: Money | null = null;
  if (devengado)
    try {
      devengadoUsd = tabla.convertir(devengado, "USD", hoyF);
    } catch {
      devengadoUsd = null;
    }
  return {
    libre: tenencia - bloqueado,
    bloqueado,
    plazo: curso[0] ?? null,
    enCurso: curso.length,
    devengado,
    devengadoUsd,
  };
}
