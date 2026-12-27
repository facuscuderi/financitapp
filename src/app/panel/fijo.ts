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
  partesDeMes,
  sub,
  sumarMeses,
} from "../../domain";
import { esCasa, type GrupoFijo, nombreGrupo, yaSePago } from "../fijos";
import { MESES, nombreMes } from "../formato";
import { porcentaje } from "../gasto";
import {
  type Calculo,
  type Catalogo,
  calcular,
  deFecha,
  diaDePago,
  type Fijo,
  type FijoMonto,
  puedeConModo,
  type Rep,
  VOS,
} from "./formulario";

/** Qué abre el panel: un fijo nuevo que arranca en `mes`, o uno que ya está (gasto o ingreso), visto en `mes`. */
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
  /** Un ingreso que vino de la planilla sin día de cobro sigue sin día hasta que elijas uno. */
  sinDia?: boolean;
  quien: string;
  medio: string | null;
  rep: Rep;
  con: string[];
  /** Lo pagás desde MODO: es el canal, no el medio. */
  conModo: boolean;
  /** Se paga de a varios (el peaje): cada pago que llega se suma al monto del mes. */
  suma: boolean;
}

/** El resto de los fijos del mes (tu parte, en negativo) y el sueldo, para «Así queda». */
export interface Contexto {
  otros: Money;
  sueldo: Money;
}

const aInput = (texto: string) => Number.parseFloat(texto);

/** Un ingreso fijo (sueldo, saldo app, SAC): sin medio, sin reparto y sin grupo; solo monto y día de cobro. */
export const esIngresoFijo = (base: BaseFijo) =>
  base.kind === "fijo" && base.fila.tipo === "ingreso";

/** Si puede sumar los pagos que llegan: un gasto que pagás vos. Los de otra persona no te llegan. */
export const puedeSumar = (f: Pick<FormFijo, "quien">, base: BaseFijo) =>
  !esIngresoFijo(base) && f.quien === VOS;

/** El próximo mes en que suma un fijo después de `mes`: el siguiente, o el próximo de sus `meses` (el SAC). */
function proximoMes(f: Fijo, mes: Mes): Mes {
  for (let i = 1; i <= 12; i++) {
    const m = sumarMeses(mes, i);
    if (!f.meses || f.meses.includes(partesDeMes(m).mes)) return m;
  }
  return sumarMeses(mes, 1);
}

/** «Todos los meses, el 9», «Cada diciembre, el 18» o «En julio y diciembre, el 1». */
function cadaCuanto(meses: number[] | null, dia: number | null): string {
  const el = dia === null ? "" : `, el ${dia}`;
  if (!meses?.length || meses.length === 12) return `Todos los meses${el}`;
  const nombres = [...meses].sort((a, b) => a - b).map((m) => MESES[m - 1] ?? String(m));
  if (nombres.length === 1) return `Cada ${nombres[0]}${el}`;
  return `En ${nombres.slice(0, -1).join(", ")} y ${nombres.at(-1)}${el}`;
}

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
      conModo: false,
      suma: false,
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
    sinDia: f.tipo === "ingreso" && f.dia_pago === null,
    quien: f.pagado_por ?? VOS,
    // un fijo sin medio (vino de la planilla) sigue sin medio hasta que elijas uno
    medio: f.pagado_por ? (medio?.id ?? null) : f.medio_id,
    rep: f.reparto === "otro" ? "mio" : (f.reparto as Rep),
    con: f.reparto_con,
    conModo: f.canal === "modo",
    suma: f.suma_pagos,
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
  const ingreso = esIngresoFijo(base);
  const c = calcular(
    {
      tipo: ingreso ? "ingreso" : "gasto",
      monto: f.monto,
      nombre: f.nombre,
      fecha: deFecha(diaDePago(base.mes, f.dia)),
      medio: f.medio,
      quien: f.quien,
      frec: "mensual",
      cuotas: 1,
      rep: f.rep,
      con: f.con,
      conModo: f.conModo,
      nota: "",
    },
    cat,
    moneda,
  );
  const cero = money("0", moneda);
  const total = c.total;
  // un gasto resta (en negativo) y un ingreso suma
  const signo = (m: Money) => (ingreso ? m : neg(m));
  const parte = total ? signo(miParteDe({ pagado_por: c.pagadoPor, ...c.reparto }, total)) : cero;
  const fijo = base.kind === "fijo" ? base.fila : null;
  // cambiar la moneda de un fijo que ya estaba lo termina y arranca otro en la moneda nueva
  const otraMoneda = !!fijo && fijo.moneda !== moneda;
  const antes =
    fijo && base.kind === "fijo" && !otraMoneda ? montoDelFijo(fijo, base.montos, base.mes) : null;
  const cambio = !!antes && !!total && antes.amount !== total.amount;
  const soloMes = cambio && f.rige === "mes";
  const mes = nombreMes(base.mes);
  const tuParte = (m: Money) => (fijo ? signo(miParteDe(fijo, m)) : cero);

  const resumen: LineaFijo[] = [];
  const cuando = soloMes ? ` en ${mes}` : fijo?.meses ? " cada vez" : " por mes";
  const suma = f.suma && puedeSumar(f, base);
  resumen.push({
    label: ingreso ? "Tu ingreso" : c.con.length ? "Tu parte" : "Tu gasto",
    value: parte,
    // lo que lleva este mes: el que viene es otro
    extra: suma ? ` en ${mes}` : cuando,
  });
  if (cambio && antes && fijo && base.kind === "fijo") {
    if (soloMes) {
      const proximo = proximoMes(fijo, base.mes);
      const sigue = montoDelFijo(fijo, base.montos, proximo) ?? antes;
      resumen.push({
        label: `Desde ${nombreMes(proximo)}`,
        value: tuParte(sigue),
        extra: ", como antes",
      });
    } else {
      // contra tu parte de antes: pasar de «13.627 todo mío» a «27.254 a medias» no es un aumento
      const p = porcentaje(sub(parte, tuParte(antes)), tuParte(antes));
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
  const errores: CalculoFijo["errores"] = { ...c.errores };
  if (errores.monto) errores.monto = ingreso ? "Poné cuánto cobrás" : "Poné cuánto sale";
  if (errores.nombre) errores.nombre = "Poné un concepto";
  if (ingreso) {
    // un ingreso no tiene medio, reparto ni grupo: solo cuánto, cuándo cambia y cada cuánto se cobra
    delete errores.medio;
    delete errores.con;
    resumen.push({
      label: "Se cobra",
      value: cadaCuanto(fijo?.meses ?? null, f.sinDia ? null : f.dia),
    });
    return { c, antes, cambio, otraMoneda, soloMes, parte, resumen, errores };
  }
  resumen.push({
    label: "Va a",
    value: `${esCasa(f.grupo) ? "Vivir solo" : "Recurrentes"}, ${nombreGrupo(f.grupo).toLowerCase()}`,
  });
  resumen.push({
    label: "Se repite",
    value: `${cadaCuanto(fijo?.meses ?? null, f.dia)}${base.kind === "nuevo" ? `, desde ${mes}` : ""}`,
  });
  if (suma) {
    resumen.push({ label: "Los pagos que llegan", value: "Se suman al monto del mes" });
    if (c.medio?.tipo === "credito")
      resumen.push({ label: "Con la tarjeta", value: "Suman el mes que vence el resumen" });
  }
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

  if (fijo && !fijo.medio_id && !f.medio) delete errores.medio;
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
  const ingreso = esIngresoFijo(base);
  const previo = base.kind === "fijo" ? base.fila : null;
  // un ingreso solo cambia el nombre y el día; lo demás queda como estaba
  const campos =
    ingreso && previo
      ? {
          descripcion: f.nombre.trim(),
          grupo: previo.grupo,
          dia_pago: f.sinDia ? null : f.dia,
          medio_id: previo.medio_id,
          pagado_por: previo.pagado_por,
          reparto: previo.reparto,
          reparto_con: previo.reparto_con,
          canal: previo.canal,
          suma_pagos: previo.suma_pagos,
        }
      : {
          descripcion: f.nombre.trim(),
          grupo: f.grupo,
          dia_pago: f.dia,
          medio_id: x.c.pagadoPor ? null : (x.c.medio?.id ?? null),
          pagado_por: x.c.pagadoPor,
          reparto: x.c.reparto.reparto,
          reparto_con: x.c.reparto.reparto_con,
          canal: f.conModo && puedeConModo(x.c) ? "modo" : null,
          suma_pagos: f.suma && puedeSumar(f, base),
        };
  const alta = (desde: Mes): Cambio[] => {
    const id = nuevaId();
    return [
      crear("fijos", {
        ...campos,
        id,
        tipo: previo?.tipo ?? "gasto",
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
  if (!x.soloMes) return [...out, ...montoDesde(fijo, base.montos, base.mes, importe, creado)];
  const solo = base.montos.find(
    (m) => m.fijo_id === fijo.id && m.mes === base.mes && m.solo_ese_mes,
  );
  out.push(
    solo
      ? editar("fijo_montos", solo, { monto: importe })
      : montoNuevo(fijo, base.mes, importe, true, creado),
  );
  return out;
}

const montoNuevo = (f: Fijo, mes: Mes, monto: string, solo: boolean, creado: string) =>
  crear("fijo_montos", {
    id: nuevaId(),
    fijo_id: f.id,
    mes,
    monto,
    solo_ese_mes: solo,
    created_at: creado,
  });

/**
 * Un monto que rige de `mes` en adelante: el «solo este mes» que hubiera ya no corre, ni los aumentos de los meses
 * que vienen.
 */
export function montoDesde(
  f: Fijo,
  montos: readonly FijoMonto[],
  mes: Mes,
  monto: string,
  creado: string,
): Cambio[] {
  const propios = montos.filter((m) => m.fijo_id === f.id && m.mes === mes);
  const solo = propios.find((m) => m.solo_ese_mes);
  const aumento = propios.find((m) => !m.solo_ese_mes);
  return [
    ...(solo ? [borrar("fijo_montos", solo)] : []),
    aumento ? editar("fijo_montos", aumento, { monto }) : montoNuevo(f, mes, monto, false, creado),
    ...aumentosDespues(f, montos, mes).map((m) => borrar("fijo_montos", m)),
  ];
}

/**
 * Los aumentos de un fijo cargados para después de `mes`. Un cambio «de acá en adelante» los reemplaza;
 * los «solo ese mes» de más adelante siguen (son de ese mes nomás).
 */
export function aumentosDespues(f: Fijo, montos: readonly FijoMonto[], mes: Mes): FijoMonto[] {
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
