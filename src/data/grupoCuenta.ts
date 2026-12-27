/** La cuenta del grupo, mes a mes. Pura: la usan la app (por `grupo.ts`) y los scripts. */
import {
  add,
  type Cuota,
  type Currency,
  type Mes,
  type Money,
  mesDe,
  neg,
  parteDeCadaCuota,
  planDeCuotas,
  sub,
  sum,
  zero,
} from "../domain";
import { dinero } from "./motor";
import type { Fila } from "./tablas";

export interface DatosDelGrupo {
  grupo: Pick<Fila<"grupos">, "id" | "desde">;
  gastos: readonly Fila<"gastos_de_grupo">[];
  partes: readonly Fila<"partes">[];
  pagos: readonly Fila<"pagos_de_grupo">[];
  /** Lo de antes del arranque: da el saldo con que empieza el grupo. Sin él, la cuenta da mal. */
  historial: readonly Fila<"historial_de_grupo">[];
}

export type LineaDeGrupo = {
  mes: Mes;
  /** Lo que mueve tu saldo: positivo, te deben más. */
  efecto: Money;
  /** Lo que se pagó ese mes: el gasto, la cuota o el pago entre ustedes. */
  monto: Money;
  /** Una cuota que ya estaba arreglada antes del grupo (`saldado_hasta`): se muestra, pero no mueve nada. */
  saldada?: boolean;
} & (
  | {
      gasto: Fila<"gastos_de_grupo">;
      cuota: Cuota | null;
      miParte: Money;
      pago?: undefined;
      viejo?: undefined;
    }
  | {
      pago: Fila<"pagos_de_grupo">;
      gasto?: undefined;
      cuota?: undefined;
      miParte?: undefined;
      viejo?: undefined;
    }
  | {
      /** Del historial: un gasto o un pago (`es_pago`) de antes del grupo. No se edita. */
      viejo: Fila<"historial_de_grupo">;
      gasto?: undefined;
      cuota?: undefined;
      miParte?: undefined;
      pago?: undefined;
    }
);

/** Un lado del mes (Daily o Del mes): cuánto te mueve el saldo y cuánto pagó cada miembro, sin lo que ya estaba saldado. */
export interface LadoDelGrupo {
  efecto: Money;
  pago: ReadonlyMap<string, Money>;
}

export interface CuentaDelGrupo {
  /** Positivo: te deben. Negativo: debés. Es lo que venía, más los dos lados, los pagos y el historial del mes. */
  saldo: Money;
  /** El saldo con que terminó el mes anterior. */
  venia: Money;
  daily: LadoDelGrupo;
  /** Lo que no va al Daily: lo único del mes y las cuotas. */
  delMes: LadoDelGrupo;
  /** Lo que se pasaron ese mes. */
  pagos: Money;
  /** Lo que movió ese mes el historial, pagos incluidos. Desde el arranque, cero. */
  historial: Money;
  /** Lo de ese mes, también lo que no te mueve el saldo. En el orden en que vino, primero los gastos. */
  lineas: LineaDeGrupo[];
}

/** Lo que suma un gasto, mes a mes: él mismo o cada una de sus cuotas. `yo` es tu miembro. */
function lineasDeGasto(
  gasto: Fila<"gastos_de_grupo">,
  parte: Fila<"partes"> | undefined,
  yo: string,
  moneda: Currency,
): LineaDeGrupo[] {
  const total = dinero(gasto.total, moneda);
  const miParte = parte ? dinero(parte.monto, moneda) : zero(moneda);
  const pagueYo = gasto.pagado_por === yo;
  const linea = (mes: Mes, monto: Money, mia: Money, cuota: Cuota | null): LineaDeGrupo => {
    const saldada = gasto.saldado_hasta != null && mes <= gasto.saldado_hasta;
    const efecto = saldada ? zero(moneda) : sub(pagueYo ? monto : zero(moneda), mia);
    return { mes, gasto, cuota, monto, miParte: mia, efecto, ...(saldada && { saldada }) };
  };
  if (gasto.cantidad === 1) return [linea(gasto.mes, total, miParte, null)];
  const mias = parteDeCadaCuota(total, miParte, gasto.cantidad, pagueYo);
  return planDeCuotas({ total, cantidad: gasto.cantidad, primera: gasto.mes }).cuotas.map((c, i) =>
    linea(c.mes, c.monto, mias[i] ?? zero(moneda), c),
  );
}

/**
 * Tu cuenta en el grupo en `mes`, en una moneda: lo que pagaste menos tu parte, más lo que pasaste y menos lo que te pasaron.
 * Una compra en cuotas suma una por mes; de lo de antes del arranque cuenta solo el historial. `yo` es tu miembro; con el del otro da lo mismo al
 * revés.
 */
export function cuentaDelGrupo(
  x: DatosDelGrupo,
  yo: string,
  mes: Mes,
  moneda: Currency,
): CuentaDelGrupo {
  const mias = new Map(x.partes.filter((p) => p.miembro_id === yo).map((p) => [p.gasto_id, p]));
  const va = (f: { grupo_id: string; moneda: string; borrado_at: string | null }) =>
    f.grupo_id === x.grupo.id && f.moneda === moneda && f.borrado_at === null;

  const viejas: LineaDeGrupo[] = x.historial
    .filter((h) => h.grupo_id === x.grupo.id && h.moneda === moneda)
    .map((viejo) => {
      const deuda = dinero(viejo.deuda, moneda);
      const efecto =
        viejo.pagado_por === yo ? deuda : viejo.debe === yo ? neg(deuda) : zero(moneda);
      return { mes: mesDe(viejo.fecha), viejo, monto: dinero(viejo.total, moneda), efecto };
    });
  const suyas: LineaDeGrupo[] = [
    ...x.gastos.filter(va).flatMap((g) => lineasDeGasto(g, mias.get(g.id), yo, moneda)),
    ...x.pagos.filter(va).map((pago) => {
      const monto = dinero(pago.monto, moneda);
      const efecto = pago.de === yo ? monto : pago.a === yo ? neg(monto) : zero(moneda);
      return { mes: mesDe(pago.fecha), pago, monto, efecto };
    }),
  ];
  const todas = [...viejas, ...suyas.filter((l) => l.mes >= x.grupo.desde)].filter(
    (l) => l.mes <= mes,
  );

  const suma = (ls: readonly LineaDeGrupo[]) =>
    sum(
      ls.map((l) => l.efecto),
      moneda,
    );
  const lado = (ls: readonly LineaDeGrupo[]): LadoDelGrupo => {
    const pago = new Map<string, Money>();
    for (const l of ls) {
      if (!l.gasto || l.saldada) continue;
      const quien = l.gasto.pagado_por;
      pago.set(quien, add(pago.get(quien) ?? zero(moneda), l.monto));
    }
    return { efecto: suma(ls), pago };
  };
  const lineas = todas.filter((l) => l.mes === mes);
  return {
    saldo: suma(todas),
    venia: suma(todas.filter((l) => l.mes < mes)),
    daily: lado(lineas.filter((l) => l.gasto?.es_daily)),
    delMes: lado(lineas.filter((l) => l.gasto && !l.gasto.es_daily)),
    pagos: suma(lineas.filter((l) => l.pago)),
    historial: suma(lineas.filter((l) => l.viejo)),
    lineas,
  };
}
