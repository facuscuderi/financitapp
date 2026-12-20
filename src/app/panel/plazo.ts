import { borrar, type Cambio, crear, editar, nuevaId } from "../../data";
import {
  type Cantidad,
  cantidad,
  DECIMALS,
  diasEntre,
  estadoDelPlazo,
  type Fecha,
  MESES_DE_PLAZO,
  type Money,
  type TablaDeCambio,
  vencimientoDe,
} from "../../domain";
import type { ActivoF } from "../inversiones";
import { cantTexto, fechaLarga, monedaDe, type PlazoF } from "../plazos";
import { leerTexto } from "./operacion";

/**
 * El panel del plazo fijo: el mismo para crear uno, editar el que está en curso y renovarlo (el nuevo arranca
 * el día que vence el actual). Un plazo de N meses dura N × 30 días (`vencimientoDe` del motor).
 */

export type ModoPlazo = "nuevo" | "editar" | "renovar";

export interface BasePlazo {
  modo: ModoPlazo;
  /** El plazo que se edita o se renueva. */
  plazo: PlazoF | null;
  activoId: string;
  plataformaId: string;
}

export interface FormPlazo {
  /** Lo que escribiste, tal cual («5.000»). */
  cantidad: string;
  desde: Fecha;
  meses: number;
  /** En porcentaje, tal cual («11,5»). */
  tasa: string;
  /** Id del activo en que paga el interés. */
  pagaEn: string;
}

export interface Contexto {
  hoyF: Fecha;
  activos: ReadonlyMap<string, ActivoF>;
  /** Lo libre en la plataforma hoy, sin contar el plazo que se edita o se renueva (ese vuelve a estar disponible). */
  disponible: Cantidad;
  tabla: TablaDeCambio;
}

/** Una línea de «Así queda»: un texto, o una cantidad con su unidad. */
export interface LineaPlazo {
  label: string;
  value: string | { money: Money; signo?: boolean; antes?: string };
}

export interface CalculoPlazo {
  hasta: Fecha;
  dias: number;
  resumen: LineaPlazo[];
  errores: { cantidad?: string; tasa?: string };
}

/** Los meses del plazo más cercanos a esos días (un plazo importado puede durar 92). */
export function mesesDe(dias: number): number {
  let mejor: number = MESES_DE_PLAZO[0];
  for (const m of MESES_DE_PLAZO)
    if (Math.abs(m * 30 - dias) < Math.abs(mejor * 30 - dias)) mejor = m;
  return mejor;
}

/** «0.115» → «11,5». */
export function tasaAPorciento(fraccion: string | null): string {
  if (fraccion === null) return "";
  return String(Math.round(Number(fraccion) * 1e6) / 1e4).replace(".", ",");
}

/** «11,5» → «0.115», corriendo la coma dos lugares sin pasar por float; null si no es un número. */
export function porcientoATasa(texto: string): string | null {
  const t = leerTexto(texto);
  if (t === null) return null;
  const [e = "0", d = ""] = t.split(".");
  const entero = e.padStart(3, "0");
  const frac = `${entero.slice(-2)}${d}`.replace(/0+$/, "");
  const ent = entero.slice(0, -2).replace(/^0+(?=\d)/, "");
  return frac ? `${ent}.${frac}` : ent;
}

export function formDe(base: BasePlazo, pagaEnDefault: string, hoyF: Fecha): FormPlazo {
  const p = base.plazo;
  if (!p || base.modo === "nuevo")
    return {
      cantidad: "",
      desde: hoyF,
      meses: 3,
      tasa: p ? tasaAPorciento(p.tasa) : "",
      pagaEn: p?.paga_en_id ?? pagaEnDefault,
    };
  const meses = mesesDe(diasEntre(p.desde, p.hasta));
  return {
    cantidad: cantTexto(cantidad(p.cantidad), 0),
    // renovar: arranca el día que vence el actual, con lo mismo; se puede cambiar todo
    desde: base.modo === "renovar" ? p.hasta : p.desde,
    meses,
    tasa: tasaAPorciento(p.tasa),
    pagaEn: p.paga_en_id ?? pagaEnDefault,
  };
}

/** Cuándo vence: el del plazo si no tocaste ni el inicio ni los meses (uno importado trae su fecha), si no N × 30 días. */
export function hastaDe(f: FormPlazo, base: BasePlazo): Fecha {
  const p = base.plazo;
  if (
    base.modo === "editar" &&
    p &&
    f.desde === p.desde &&
    f.meses === mesesDe(diasEntre(p.desde, p.hasta))
  )
    return p.hasta;
  return vencimientoDe(f.desde, f.meses);
}

export function calcular(f: FormPlazo, base: BasePlazo, ctx: Contexto): CalculoPlazo {
  const activo = ctx.activos.get(base.activoId);
  const tick = activo?.ticker ?? "";
  const moneda = monedaDe(tick);
  const pagaTick = ctx.activos.get(f.pagaEn)?.ticker ?? tick;
  const pagaEn = monedaDe(pagaTick) ?? moneda;
  const hasta = hastaDe(f, base);
  const dias = diasEntre(f.desde, hasta);
  const texto = leerTexto(f.cantidad);
  const cant = texto ? cantidad(texto) : 0n;
  const tasa = porcientoATasa(f.tasa);
  const errores: CalculoPlazo["errores"] = {};

  const resumen: LineaPlazo[] = [
    { label: "Vence", value: `${fechaLarga(hasta, true)}, a los ${dias} días` },
  ];
  if (moneda && pagaEn && cant > 0n && tasa !== null) {
    try {
      const e = estadoDelPlazo(
        {
          desde: f.desde,
          hasta,
          activo: moneda,
          cantidad: texto ?? "0",
          tasa,
          pagaEn,
        },
        ctx.hoyF,
        ctx.tabla,
      );
      const cero = e.alVencimiento.amount === 0n;
      if (pagaEn !== moneda) {
        if (e.corridos > 0)
          resumen.push({ label: "Lleva hasta hoy", value: { money: e.devengado, signo: true } });
        resumen.push({
          label: "Interés al vencer, estimado",
          value: { money: e.alVencimiento, signo: !cero },
        });
        resumen.push({
          label: "En dólares, a precio de hoy",
          value: { money: ctx.tabla.convertir(e.alVencimiento, "USD", ctx.hoyF) },
        });
      } else {
        resumen.push({
          label: "Interés al vencer",
          value: { money: e.alVencimiento, signo: !cero },
        });
      }
    } catch {
      resumen.push({ label: "Interés al vencer", value: "Sin el precio de esos días" });
    }
  }

  // lo libre después de guardar: lo del plazo que se edita o se renueva no cuenta dos veces
  const libre = ctx.disponible - cant;
  const enUnidad = (c: Cantidad): Money => ({
    amount: c / 10n ** BigInt(12 - DECIMALS[moneda ?? "USDT"]),
    currency: moneda ?? "USDT",
  });
  resumen.push({
    label: "Te queda libre",
    value:
      libre < 0n ? { money: enUnidad(-libre), antes: "Te faltan" } : { money: enUnidad(libre) },
  });

  if (!texto || cant <= 0n) errores.cantidad = "Poné cuánto bloqueás";
  else if (libre < 0n)
    errores.cantidad = `Tenés ${cantTexto(ctx.disponible)} ${tick} para bloquear`;
  if (tasa === null) errores.tasa = "Poné la tasa anual";
  return { hasta, dias, resumen, errores };
}

/** Los cambios de guardar: un plazo nuevo (también al renovar) o el que se edita. */
export function cambiosDe(f: FormPlazo, base: BasePlazo, c: CalculoPlazo): Cambio[] {
  const datos = {
    cantidad: leerTexto(f.cantidad) ?? "0",
    desde: f.desde,
    hasta: c.hasta,
    tasa: porcientoATasa(f.tasa),
    paga_en_id: f.pagaEn,
  };
  if (base.modo === "editar" && base.plazo) return [editar("plazos_fijos", base.plazo, datos)];
  return [
    crear("plazos_fijos", {
      id: nuevaId(),
      plataforma_id: base.plataformaId,
      activo_id: base.activoId,
      ...datos,
      origen: "manual",
      origen_ref: null,
      nota: null,
      created_at: new Date().toISOString(),
    }),
  ];
}

export const borrarPlazo = (p: PlazoF): Cambio[] => [borrar("plazos_fijos", p)];

/** El aviso de guardar. */
export function avisoDe(f: FormPlazo, base: BasePlazo, c: CalculoPlazo, tick: string): string {
  if (base.modo === "renovar") return `Renovaste el plazo fijo hasta el ${fechaLarga(c.hasta)}`;
  if (base.modo === "editar") return "Guardaste el plazo fijo";
  const t = leerTexto(f.cantidad);
  return `Bloqueaste ${t ? cantTexto(cantidad(t), 0) : "0"} ${tick} hasta el ${fechaLarga(c.hasta)}`;
}
