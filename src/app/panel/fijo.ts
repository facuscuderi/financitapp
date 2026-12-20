/**
 * El panel de fijos sin la UI: cargar uno nuevo, cambiarle el monto (solo este mes o de acá en adelante),
 * borrarlo y volver a sumarlo. Reusa `calcular` del panel de movimientos para el reparto y las deudas.
 */
import {
  aTexto,
  borrar,
  type Cambio,
  crear,
  dinero,
  editar,
  miParteDe,
  montoDelFijo,
  montoVigenteDe,
  nuevaId,
} from "../../data";
import {
  add,
  type Currency,
  type Fecha,
  type Mes,
  type Money,
  money,
  neg,
  partesDeFecha,
  sub,
  sumarMeses,
} from "../../domain";
import { esCasa, type GrupoFijo, nombreGrupo, yaSePago } from "../fijos";
import { nombreMes } from "../formato";
import { porcentaje } from "../gasto";
import {
  type Calculo,
  type Catalogo,
  calcular,
  deFecha,
  diaDePago,
  type Fijo,
  type FijoMonto,
  type Rep,
  VOS,
} from "./formulario";

/** Qué abre el panel: un fijo nuevo que arranca en `mes`, o uno que ya está, visto en `mes`. */
export type BaseFijo =
  | { kind: "nuevo"; mes: Mes; moneda: Currency }
  | { kind: "fijo"; fila: Fijo; mes: Mes; montos: FijoMonto[] };

export interface FormFijo {
  nombre: string;
  grupo: GrupoFijo;
  /** Lo que da el `AmountInput`; se pasa a `Money` con los decimales de la moneda. */
  monto: number | null;
  moneda: Currency;
  /** Si el monto cambia: solo este mes o de este en adelante. */
  rige: "mes" | "desde";
  dia: number;
  quien: string;
  medio: string | null;
  rep: Rep;
  con: string[];
}

/** El resto de los fijos del mes (tu parte, en negativo) y el sueldo, para «Así queda». */
export interface Contexto {
  otros: Money;
  sueldo: Money;
}

const aInput = (texto: string) => Number.parseFloat(texto);

export function formFijoDe(base: BaseFijo, cat: Catalogo, hoyF: Fecha): FormFijo {
  const medio =
    cat.medios.find((m) => !m.borrado_at && m.tipo === "credito") ??
    cat.medios.find((m) => !m.borrado_at);
  if (base.kind === "nuevo")
    return {
      nombre: "",
      grupo: "suscripciones",
      monto: null,
      moneda: base.moneda,
      rige: "desde",
      dia: partesDeFecha(hoyF).dia,
      quien: VOS,
      medio: medio?.id ?? null,
      rep: "mio",
      con: [],
    };
  const f = base.fila;
  const vigente = montoVigenteDe(f.id, base.montos, base.mes);
  return {
    nombre: f.descripcion,
    grupo: (f.grupo ?? "suscripciones") as GrupoFijo,
    monto: vigente ? aInput(vigente.monto) : null,
    moneda: f.moneda as Currency,
    rige: "desde",
    dia: f.dia_pago ?? 1,
    quien: f.pagado_por ?? VOS,
    // un fijo sin medio (vino de la planilla) sigue sin medio hasta que elijas uno
    medio: f.pagado_por ? (medio?.id ?? null) : f.medio_id,
    rep: f.reparto === "otro" ? "mio" : (f.reparto as Rep),
    con: f.reparto_con,
  };
}

/** Una línea de «Así queda»: plata con signo o un texto, y lo que sigue a la plata («, sube un 14 %»). */
export interface LineaFijo {
  label: string;
  value: Money | string;
  extra?: string;
}

export interface CalculoFijo {
  c: Calculo;
  /** El monto que tenía ese mes, si ya estaba. */
  antes: Money | null;
  /** Si el monto es distinto al que tenía: aparece «Cuándo cambia». */
  cambio: boolean;
  /** Si cambió la moneda de un fijo que ya estaba. */
  otraMoneda: boolean;
  soloMes: boolean;
  /** Tu parte, en negativo. */
  parte: Money;
  resumen: LineaFijo[];
  errores: Partial<Record<"monto" | "nombre" | "medio" | "con", string>>;
}

export function calcularFijo(
  f: FormFijo,
  base: BaseFijo,
  cat: Catalogo,
  ctx: Contexto,
): CalculoFijo {
  const moneda = f.moneda;
  const c = calcular(
    {
      tipo: "gasto",
      monto: f.monto,
      nombre: f.nombre,
      fecha: deFecha(diaDePago(base.mes, f.dia)),
      medio: f.medio,
      quien: f.quien,
      frec: "mensual",
      cuotas: 1,
      rep: f.rep,
      con: f.con,
      nota: "",
    },
    cat,
    moneda,
  );
  const cero = money("0", moneda);
  const total = c.total;
  const parte = total ? neg(miParteDe({ pagado_por: c.pagadoPor, ...c.reparto }, total)) : cero;
  const fijo = base.kind === "fijo" ? base.fila : null;
  // cambiar la moneda de un fijo que ya estaba lo termina y arranca otro en la moneda nueva
  const otraMoneda = !!fijo && fijo.moneda !== moneda;
  const antes =
    fijo && base.kind === "fijo" && !otraMoneda ? montoDelFijo(fijo, base.montos, base.mes) : null;
  const cambio = !!antes && !!total && antes.amount !== total.amount;
  const soloMes = cambio && f.rige === "mes";
  const mes = nombreMes(base.mes);
  const tuParte = (m: Money) => (fijo ? neg(miParteDe(fijo, m)) : cero);

  const resumen: LineaFijo[] = [];
  const cuando = soloMes ? ` en ${mes}` : " por mes";
  resumen.push({ label: c.con.length ? "Tu parte" : "Tu gasto", value: parte, extra: cuando });
  if (cambio && antes && fijo && base.kind === "fijo") {
    if (soloMes) {
      const sigue = montoDelFijo(fijo, base.montos, sumarMeses(base.mes, 1)) ?? antes;
      resumen.push({
        label: `Desde ${nombreMes(sumarMeses(base.mes, 1))}`,
        value: tuParte(sigue),
        extra: ", como antes",
      });
    } else {
      const p = total ? porcentaje(sub(total, antes), antes) : 0;
      resumen.push({
        label: "Antes",
        value: tuParte(antes),
        extra:
          p === 0 ? ", lo mismo que antes" : `, ${p > 0 ? "sube" : "baja"} un ${Math.abs(p)} %`,
      });
      // de acá en adelante también es para los meses que vienen: un aumento que ya estaba cargado más adelante deja de correr
      for (const m of aumentosDespues(fijo, base.montos, base.mes))
        resumen.push({
          label: `Lo de ${nombreMes(m.mes)}`,
          value: tuParte(dinero(m.monto, fijo.moneda)),
          extra: ", ya no corre",
        });
    }
  }
  resumen.push({
    label: "Va a",
    value: `${esCasa(f.grupo) ? "Vivir solo" : "Recurrentes"}, ${nombreGrupo(f.grupo).toLowerCase()}`,
  });
  resumen.push({
    label: "Se repite",
    value: `Todos los meses, el ${f.dia}${base.kind === "nuevo" ? `, desde ${mes}` : ""}`,
  });
  // las deudas que arma el panel de movimientos, por mes o solo este mes
  for (const l of c.resumen)
    if (
      l.label.endsWith(" por mes") &&
      (l.label.includes(" te debe") || l.label.startsWith("Le debés"))
    )
      resumen.push({ label: l.label.replace(/ por mes$/, cuando), value: l.value });
  const delMes = add(ctx.otros, parte);
  const pct = ctx.sueldo.amount > 0n ? porcentaje(neg(delMes), ctx.sueldo) : null;
  resumen.push({
    label: `Fijos de ${mes}`,
    value: delMes,
    extra: pct === null ? undefined : `, el ${pct} % del sueldo`,
  });

  const errores: CalculoFijo["errores"] = { ...c.errores };
  if (fijo && !fijo.medio_id && !f.medio) delete errores.medio;
  if (errores.monto) errores.monto = "Poné cuánto sale";
  if (errores.nombre) errores.nombre = "Poné qué es";
  return { c, antes, cambio, otraMoneda, soloMes, parte, resumen, errores };
}

/** Lo que se guarda al apretar Guardar. */
export function cambiosDeFijo(
  f: FormFijo,
  x: CalculoFijo,
  base: BaseFijo,
  ahora = new Date(),
): Cambio[] {
  const total = x.c.total;
  if (!total) return [];
  const importe = aTexto(total);
  const creado = ahora.toISOString();
  const campos = {
    descripcion: f.nombre.trim(),
    grupo: f.grupo,
    dia_pago: f.dia,
    medio_id: x.c.pagadoPor ? null : (x.c.medio?.id ?? null),
    pagado_por: x.c.pagadoPor,
    reparto: x.c.reparto.reparto,
    reparto_con: x.c.reparto.reparto_con,
  };
  const alta = (desde: Mes): Cambio[] => {
    const id = nuevaId();
    return [
      crear("fijos", {
        ...campos,
        id,
        tipo: "gasto",
        moneda: f.moneda,
        desde,
        hasta: null,
        // si es el mismo fijo en otra moneda, sigue cayendo en los mismos meses
        meses: base.kind === "fijo" ? base.fila.meses : null,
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
  };
  if (base.kind === "nuevo") return alta(base.mes);
  const fijo = base.fila;
  if (x.otraMoneda) return [...terminar(fijo, base.mes, base.montos), ...alta(base.mes)];
  const out: Cambio[] = [editar("fijos", fijo, campos)];
  if (!x.cambio) return out;
  const propios = base.montos.filter((m) => m.fijo_id === fijo.id && m.mes === base.mes);
  const solo = propios.find((m) => m.solo_ese_mes);
  const aumento = propios.find((m) => !m.solo_ese_mes);
  const nuevo = (soloEseMes: boolean) =>
    crear("fijo_montos", {
      id: nuevaId(),
      fijo_id: fijo.id,
      mes: base.mes,
      monto: importe,
      solo_ese_mes: soloEseMes,
      created_at: creado,
    });
  if (x.soloMes) {
    out.push(solo ? editar("fijo_montos", solo, { monto: importe }) : nuevo(true));
  } else {
    // de acá en adelante: el «solo este mes» que hubiera ya no corre, ni los aumentos de los meses que vienen
    if (solo) out.push(borrar("fijo_montos", solo));
    out.push(aumento ? editar("fijo_montos", aumento, { monto: importe }) : nuevo(false));
    for (const m of aumentosDespues(fijo, base.montos, base.mes))
      out.push(borrar("fijo_montos", m));
  }
  return out;
}

/**
 * Los aumentos de un fijo cargados para después de `mes`. Un cambio «de acá en adelante» los reemplaza;
 * los «solo ese mes» de más adelante siguen (son de ese mes nomás).
 */
function aumentosDespues(f: Fijo, montos: readonly FijoMonto[], mes: Mes): FijoMonto[] {
  return montos.filter((m) => m.fijo_id === f.id && m.mes > mes && !m.solo_ese_mes);
}

/** Que un fijo deje de sumar desde `mes` (su último mes es el anterior); si nunca llegó a sumar, se borra entero. */
function terminar(f: Fijo, mes: Mes, montos: readonly FijoMonto[]): Cambio[] {
  const hasta = sumarMeses(mes, -1);
  if (hasta < f.desde)
    return [
      ...montos.filter((m) => m.fijo_id === f.id).map((m) => borrar("fijo_montos", m)),
      borrar("fijos", f),
    ];
  return [editar("fijos", f, { hasta })];
}

/**
 * Borrar un fijo no borra lo que ya pagaste: si el de este mes ya se pagó, deja de sumar el mes que viene;
 * si no, ya no suma este. Si nunca llegó a sumar, se borra entero.
 */
export function borrarFijo(
  base: Extract<BaseFijo, { kind: "fijo" }>,
  hoyF: Fecha,
): { cambios: Cambio[]; aviso: string } {
  const f = base.fila;
  const pagado = yaSePago(
    base.mes,
    f.dia_pago === null ? null : partesDeFecha(diaDePago(base.mes, f.dia_pago)).dia,
    hoyF,
  );
  const desde = pagado ? sumarMeses(base.mes, 1) : base.mes;
  const cambios = terminar(f, desde, base.montos);
  if (sumarMeses(desde, -1) < f.desde) return { cambios, aviso: `Borraste ${f.descripcion}` };
  return {
    cambios,
    aviso: pagado
      ? `Borraste ${f.descripcion}: deja de sumar en ${nombreMes(sumarMeses(base.mes, 1))}`
      : `Borraste ${f.descripcion}: ya no suma en ${nombreMes(base.mes)}`,
  };
}

/** Un fijo borrado que todavía suma su último mes vuelve a sumar todos los meses. */
export const volverASumar = (f: Fijo): Cambio[] => [editar("fijos", f, { hasta: null })];
