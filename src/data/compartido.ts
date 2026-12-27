/**
 * Lo compartido, de las filas al motor de cuentas (`src/domain/cuentas.ts`), proyectado a futuro: el saldo con una
 * persona en cualquier mes, el que pasó o uno que viene. Los fijos compartidos (Netflix que paga Agustina) suman
 * cada mes con el monto que rige ese mes, aunque cambie; las cuotas, cada una en su mes; los movimientos, en su mes
 * de impacto. Los pagos entre personas lo bajan, y lo que la otra persona paga de lo tuyo también: se compensa solo.
 * Lo que está en un grupo tiene su propia cuenta (`grupo.ts`) y acá no entra, salvo las cuotas de antes de que arrancara.
 */
import {
  type Cuenta,
  type Currency,
  cuentaCon,
  type GastoCompartido,
  gastoCompartido,
  gastosDeCuotas,
  type Mes,
  type PagoEntrePersonas,
  sumarMeses,
  YO,
} from "../domain";
import { dinero, enGrupo, montoDelFijo, pagadorDe, planDe, repartoDe } from "./motor";
import type { Fila } from "./tablas";

export interface DatosCompartidos {
  movimientos: readonly Fila<"movimientos">[];
  fijos: readonly Fila<"fijos">[];
  montos: readonly Fila<"fijo_montos">[];
  planes: readonly Fila<"planes_de_cuotas">[];
  pagos: readonly Fila<"pagos_entre_personas">[];
}

/** Si una fila mueve alguna cuenta: la pagó otra persona o se reparte. */
export const esCompartida = (f: { pagado_por: string | null; reparto: string }) =>
  f.pagado_por !== null || f.reparto !== "mio";

/**
 * Los gastos compartidos hasta `hasta` inclusive, en `moneda`. Los fijos se proyectan mes a mes hasta su último mes
 * (o hasta `hasta` si siguen): así el saldo de un mes que viene ya cuenta lo que va a pasar.
 */
export function gastosCompartidosDe(
  x: DatosCompartidos,
  hasta: Mes,
  moneda: Currency,
): GastoCompartido[] {
  const out: GastoCompartido[] = [];
  for (const m of x.movimientos) {
    if (enGrupo(m)) continue;
    if (m.tipo !== "gasto" || m.moneda !== moneda || !esCompartida(m) || m.mes_impacto > hasta)
      continue;
    out.push(
      gastoCompartido({
        id: m.id,
        descripcion: m.descripcion,
        mes: m.mes_impacto,
        pagadoPor: pagadorDe(m),
        total: dinero(m.monto, m.moneda),
        reparto: repartoDe(m),
        esDaily: m.es_daily,
      }),
    );
  }
  for (const f of x.fijos) {
    if (f.tipo !== "gasto" || f.moneda !== moneda || !esCompartida(f)) continue;
    const ultimo = f.hasta !== null && f.hasta < hasta ? f.hasta : hasta;
    for (let mes = f.desde; mes <= ultimo; mes = sumarMeses(mes, 1)) {
      const total = montoDelFijo(f, x.montos, mes);
      if (!total || total.amount === 0n) continue;
      out.push(
        gastoCompartido({
          id: `${f.id}@${mes}`,
          descripcion: f.descripcion,
          mes,
          pagadoPor: pagadorDe(f),
          total,
          reparto: repartoDe(f),
        }),
      );
    }
  }
  for (const p of x.planes) {
    if (p.moneda !== moneda || !esCompartida(p)) continue;
    const cuotas = gastosDeCuotas(planDe(p), pagadorDe(p), repartoDe(p), {
      id: p.id,
      descripcion: p.descripcion,
    });
    // una compra que ya estaba cuando arrancó el grupo sigue contando acá las cuotas de antes; las demás, allá
    const ultima = enGrupo(p) ? (p.antes_hasta ?? "") : hasta;
    out.push(...cuotas.filter((c) => c.mes <= hasta && c.mes <= ultima));
  }
  return out;
}

/** Los pagos entre personas en `moneda`: «me pasó» va de la persona a vos; «le pasé», de vos a ella. */
export function pagosDe(
  pagos: readonly Fila<"pagos_entre_personas">[],
  moneda: Currency,
): PagoEntrePersonas[] {
  return pagos
    .filter((p) => p.moneda === moneda)
    .map((p) => ({
      id: p.id,
      fecha: p.fecha,
      de: p.sentido === "me_paso" ? p.persona_id : YO,
      a: p.sentido === "me_paso" ? YO : p.persona_id,
      monto: dinero(p.monto, p.moneda),
    }));
}

/**
 * La cuenta con una persona hasta `mes` inclusive: cada gasto y pago con el saldo corrido. Saldo positivo: te debe;
 * negativo: le debés. Con un mes que viene, el saldo ya cuenta las cuotas y los fijos de hasta ese mes.
 */
export function cuentaAl(
  persona: Pick<Fila<"personas">, "id" | "daily_suma_a_cuenta">,
  x: DatosCompartidos,
  mes: Mes,
  moneda: Currency,
): Cuenta {
  return cuentaCon(
    { id: persona.id, dailySumaACuenta: persona.daily_suma_a_cuenta },
    { gastos: gastosCompartidosDe(x, mes, moneda), pagos: pagosDe(x.pagos, moneda) },
    { moneda, hasta: mes },
  );
}
