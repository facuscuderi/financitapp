/** La cuenta del grupo, mes a mes. Pura: la usan la app (por `grupo.ts`) y los scripts. */
import {
  add,
  type Cuota,
  type Currency,
  convert,
  type Fecha,
  type Mes,
  type Money,
  mesDe,
  neg,
  parteDeCadaCuota,
  planDeCuotas,
  sub,
  sum,
  type TablaDeCambio,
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

/** Más allá de cualquier fecha: da el último dólar que hay. */
const ULTIMO: Fecha = "9999-12-31";

/** La cuenta es una sola y va en pesos: lo que está en dólares entra convertido. */
const CUENTA: Currency = "ARS";

/** Lo de antes del grupo en una moneda, con lo que mueve tu saldo. */
const lineasViejas = (x: DatosDelGrupo, yo: string, moneda: Currency): LineaDeGrupo[] =>
  x.historial
    .filter((h) => h.grupo_id === x.grupo.id && h.moneda === moneda)
    .map((viejo) => {
      const deuda = dinero(viejo.deuda, moneda);
      const efecto =
        viejo.pagado_por === yo ? deuda : viejo.debe === yo ? neg(deuda) : zero(moneda);
      return { mes: mesDe(viejo.fecha), viejo, monto: dinero(viejo.total, moneda), efecto };
    });

/** Los gastos (una línea por cuota) y los pagos del grupo en una moneda, desde el arranque. */
function lineasDelGrupo(x: DatosDelGrupo, yo: string, moneda: Currency): LineaDeGrupo[] {
  const mias = new Map(x.partes.filter((p) => p.miembro_id === yo).map((p) => [p.gasto_id, p]));
  const va = (f: { grupo_id: string; moneda: string; borrado_at: string | null }) =>
    f.grupo_id === x.grupo.id && f.moneda === moneda && f.borrado_at === null;
  return [
    ...x.gastos.filter(va).flatMap((g) => lineasDeGasto(g, mias.get(g.id), yo, moneda)),
    ...x.pagos.filter(va).map((pago): LineaDeGrupo => {
      const monto = dinero(pago.monto, moneda);
      const efecto = pago.de === yo ? monto : pago.a === yo ? neg(monto) : zero(moneda);
      return { mes: mesDe(pago.fecha), pago, monto, efecto };
    }),
  ].filter((l) => l.mes >= x.grupo.desde);
}

const sumaDe = (ls: readonly LineaDeGrupo[], moneda: Currency) =>
  sum(
    ls.map((l) => l.efecto),
    moneda,
  );

/** `m` en `a`, con el dólar de `fecha`. Si es de antes de la primera cotización, con el último. */
function pasar(m: Money, a: Currency, fecha: Fecha, cambio: TablaDeCambio): Money {
  if (m.currency === a) return m;
  if (m.amount === 0n) return zero(a);
  const tasa = cambio.buscar(m.currency, a, fecha) ?? cambio.tasa(m.currency, a, ULTIMO);
  return convert(m, a, tasa);
}

/** Una línea con sus montos cambiados. El efecto va derecho, así es el mismo número en las dos cuentas. */
const conMontos = (l: LineaDeGrupo, f: (m: Money) => Money): LineaDeGrupo =>
  l.gasto
    ? { ...l, monto: f(l.monto), efecto: f(l.efecto), miParte: f(l.miParte) }
    : { ...l, monto: f(l.monto), efecto: f(l.efecto) };

/**
 * Si la cuenta en `moneda` necesita el dólar: hay algo en dólares o se mira en dólares. Sin él no se puede decir un saldo, así que la
 * pantalla espera: nunca se muestra uno al que le falta algo.
 */
export const necesitaDolar = (x: DatosDelGrupo, yo: string, moneda: Currency): boolean =>
  moneda !== CUENTA ||
  [...x.gastos, ...x.pagos].some((f) => f.moneda !== CUENTA && f.borrado_at === null) ||
  sumaDe(lineasViejas(x, yo, "USD"), "USD").amount !== 0n;

/** Si la tabla tiene algún dólar. */
export const hayDolar = (cambio: TablaDeCambio | null): cambio is TablaDeCambio =>
  !!cambio?.buscar("USD", CUENTA, ULTIMO);

/**
 * Tu cuenta en el grupo en `mes`: lo que pagaste menos tu parte, más lo que pasaste y menos lo que te pasaron. Una compra en cuotas
 * suma una por mes; de lo de antes del arranque cuenta solo el historial. `yo` es tu miembro; con el del otro da lo mismo al revés.
 *
 * Con `cambio` es una sola cuenta, en pesos: lo que está en dólares entra al MEP del día del gasto o del pago y ahí queda, así los dos
 * ven lo mismo y no se mueve con el dólar. En USD se ve esa misma cuenta al último dólar, con una sola tasa para todo: si están a mano
 * en una moneda, lo están en la otra. Sin `cambio`, y en los meses de antes del grupo, va solo lo que está en `moneda`.
 */
export function cuentaDelGrupo(
  x: DatosDelGrupo,
  yo: string,
  mes: Mes,
  moneda: Currency,
  cambio?: TablaDeCambio | null,
): CuentaDelGrupo {
  if (!cambio || mes < x.grupo.desde)
    return armar(
      [...lineasViejas(x, yo, moneda), ...lineasDelGrupo(x, yo, moneda)],
      mes,
      zero(moneda),
    );

  const enDolares = lineasDelGrupo(x, yo, "USD").map((l) => {
    const fecha = l.gasto?.fecha ?? l.pago?.fecha ?? ULTIMO;
    return conMontos(l, (m) => pasar(m, CUENTA, fecha, cambio));
  });
  // el historial se llevó con una cuenta por moneda: acá entra solo con lo que dejó cada una, al dólar del arranque
  const venia = add(
    sumaDe(lineasViejas(x, yo, CUENTA), CUENTA),
    pasar(sumaDe(lineasViejas(x, yo, "USD"), "USD"), CUENTA, `${x.grupo.desde}-01`, cambio),
  );
  const c = armar([...lineasDelGrupo(x, yo, CUENTA), ...enDolares], mes, venia);
  if (moneda === CUENTA) return c;

  const ver = (m: Money) => pasar(m, moneda, ULTIMO, cambio);
  const lado = (l: LadoDelGrupo): LadoDelGrupo => ({
    efecto: ver(l.efecto),
    pago: new Map([...l.pago].map(([quien, m]) => [quien, ver(m)])),
  });
  return {
    saldo: ver(c.saldo),
    venia: ver(c.venia),
    daily: lado(c.daily),
    delMes: lado(c.delMes),
    pagos: ver(c.pagos),
    historial: ver(c.historial),
    lineas: c.lineas.map((l) => conMontos(l, ver)),
  };
}

/** La cuenta de un mes con sus líneas, todas en la moneda de `inicial`: el saldo con que arranca. */
function armar(lineasDeSiempre: readonly LineaDeGrupo[], mes: Mes, inicial: Money): CuentaDelGrupo {
  const moneda = inicial.currency;
  const todas = lineasDeSiempre.filter((l) => l.mes <= mes);
  const lado = (ls: readonly LineaDeGrupo[]): LadoDelGrupo => {
    const pago = new Map<string, Money>();
    for (const l of ls) {
      if (!l.gasto || l.saldada) continue;
      const quien = l.gasto.pagado_por;
      pago.set(quien, add(pago.get(quien) ?? zero(moneda), l.monto));
    }
    return { efecto: sumaDe(ls, moneda), pago };
  };
  const lineas = todas.filter((l) => l.mes === mes);
  return {
    saldo: add(inicial, sumaDe(todas, moneda)),
    venia: add(
      inicial,
      sumaDe(
        todas.filter((l) => l.mes < mes),
        moneda,
      ),
    ),
    daily: lado(lineas.filter((l) => l.gasto?.es_daily)),
    delMes: lado(lineas.filter((l) => l.gasto && !l.gasto.es_daily)),
    pagos: sumaDe(
      lineas.filter((l) => l.pago),
      moneda,
    ),
    historial: sumaDe(
      lineas.filter((l) => l.viejo),
      moneda,
    ),
    lineas,
  };
}
