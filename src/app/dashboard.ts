/**
 * Lo que arma el Dashboard además del mes (que sale de `gastoDelMes`): lo que se viene en los próximos 30 días.
 *
 * - Fijos con día de pago (el alquiler, el sueldo): cada uno el día que se paga o se cobra, con tu parte. Los que
 *   van a una tarjeta de crédito no van sueltos: suman en el vencimiento de esa tarjeta.
 * - Tarjetas de crédito: el vencimiento de cada resumen, con tu parte de lo que suma ese mes en esa tarjeta
 *   (compras, cuotas y fijos), con la misma regla de cierres que el motor y Configuración (`resumenesDe`).
 */
import { dinero, miParteDe, montoDelFijo, planDe } from "../data";
import {
  type Currency,
  cuotaDelMes,
  type Fecha,
  type Mes,
  type Money,
  mesDe,
  neg,
  sum,
  sumarDias,
  sumarMeses,
} from "../domain";
import { resumenesDe } from "./config";
import { esCasa } from "./fijos";
import { textoMedio } from "./filas";
import { nombreMes } from "./formato";
import {
  type Catalogo,
  diaDePago,
  type Fijo,
  type FijoMonto,
  type Mov,
  type Plan,
} from "./panel/formulario";

export interface Proximo {
  id: string;
  fecha: Fecha;
  que: string;
  medio: string;
  /** Tu parte, con signo: lo que sale en negativo, lo que entra en positivo. */
  monto: Money;
  /** El fijo, para abrir su panel; un vencimiento de tarjeta no abre nada. */
  fijo: Fijo | null;
  mes: Mes;
}

export interface DatosProximos {
  /** Movimientos confirmados que cubran los meses de los próximos vencimientos (por mes de impacto). */
  movimientos: readonly Mov[];
  fijos: readonly Fijo[];
  montos: readonly FijoMonto[];
  planes: readonly Plan[];
  cat: Catalogo;
}

const esCredito = (cat: Catalogo, medioId: string | null) =>
  !!medioId && cat.medios.find((m) => m.id === medioId)?.tipo === "credito";

/** Lo que se paga o se cobra entre mañana y `dias` días después de hoy, por fecha. */
export function loQueSeViene(
  x: DatosProximos,
  hoyF: Fecha,
  moneda: Currency,
  dias = 30,
): Proximo[] {
  const hasta = sumarDias(hoyF, dias);
  const mesHoy = mesDe(hoyF);
  const meses = [mesHoy, sumarMeses(mesHoy, 1), sumarMeses(mesHoy, 2)];
  const out: Proximo[] = [];

  for (const f of x.fijos) {
    if (f.moneda !== moneda || f.dia_pago === null || esCredito(x.cat, f.medio_id)) continue;
    for (const mes of meses) {
      const fecha = diaDePago(mes, f.dia_pago);
      if (fecha <= hoyF || fecha > hasta) continue;
      const total = montoDelFijo(f, x.montos, mes);
      if (!total) continue;
      const ingreso = f.tipo === "ingreso";
      const monto = ingreso ? total : neg(miParteDe(f, total));
      if (monto.amount === 0n) continue;
      out.push({
        id: `${f.id}@${mes}`,
        fecha,
        // lo de la casa es de un mes («Alquiler de enero»); una suscripción, no
        que: esCasa(f.grupo) ? `${f.descripcion} de ${nombreMes(mes)}` : f.descripcion,
        medio: textoMedio(f, x.cat),
        monto,
        fijo: f,
        mes,
      });
    }
  }

  for (const medio of x.cat.medios) {
    if (medio.tipo !== "credito" || medio.borrado_at) continue;
    for (const r of resumenesDe(medio, x.cat.cierres, hoyF, 3)) {
      if (!r.vence || r.vence <= hoyF || r.vence > hasta) continue;
      const partes: Money[] = [];
      for (const m of x.movimientos) {
        if (m.medio_id !== medio.id || m.mes_impacto !== r.gasto || m.moneda !== moneda) continue;
        if (m.tipo !== "gasto" || m.estado !== "confirmado") continue;
        partes.push(miParteDe(m, dinero(m.monto, m.moneda)));
      }
      for (const p of x.planes) {
        if (p.medio_id !== medio.id || p.moneda !== moneda) continue;
        const c = cuotaDelMes(planDe(p), r.gasto);
        if (c) partes.push(miParteDe(p, c.monto));
      }
      for (const f of x.fijos) {
        if (f.medio_id !== medio.id || f.moneda !== moneda || f.tipo !== "gasto") continue;
        const total = montoDelFijo(f, x.montos, r.gasto);
        if (total) partes.push(miParteDe(f, total));
      }
      const total = sum(partes, moneda);
      if (total.amount === 0n) continue;
      out.push({
        id: `${medio.id}@${r.mes}`,
        fecha: r.vence,
        que: `Vence la ${medio.nombre}`,
        medio: medio.banco ?? medio.nombre,
        monto: neg(total),
        fijo: null,
        mes: r.gasto,
      });
    }
  }

  return out.sort(
    (a, b) =>
      (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0) ||
      Number(a.monto.amount > b.monto.amount) - Number(a.monto.amount < b.monto.amount) ||
      a.que.localeCompare(b.que),
  );
}
