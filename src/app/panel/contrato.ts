/**
 * El panel del contrato de alquiler sin la UI: cargar el primero, editarlo y renovarlo. El contrato cuelga de su fijo
 * y dice cuánto dura y cada cuánto ajusta; la plata sigue en `fijo_montos`, y renovar puede dejarle un monto nuevo
 * desde el mes en que arranca.
 */
import {
  aTexto,
  borrar,
  type Cambio,
  crear,
  editar,
  miParteDe,
  montoDelFijo,
  nuevaId,
} from "../../data";
import { type Mes, type Money, mesesEntre, neg, partesDeMes, sumarMeses } from "../../domain";
import { ajustesDe, type Contrato, finDelContrato } from "../fijos";
import { nombreMes } from "../formato";
import { aumentosDespues, type LineaFijo, montoDesde } from "./fijo";
import { aMoney, type Fijo, type FijoMonto } from "./formulario";

/** Qué abre el panel: el primer contrato (arranca en `mes`), o uno que ya está, para editarlo o renovarlo. */
export type BaseContrato =
  { modo: "nuevo"; mes: Mes; fijo: string } | { modo: "editar" | "renovar"; contrato: Contrato };

export interface FormContrato {
  fijo: string;
  desde: Mes;
  /** Lo que escribiste, tal cual («24»). */
  dura: string;
  /** Cada cuántos meses ajusta; `null` si no ajusta. */
  cada: number | null;
  indice: string;
  /** El alquiler nuevo al renovar; vacío, sigue el de siempre. */
  monto: number | null;
}

export interface ContextoContrato {
  contratos: readonly Contrato[];
  fijos: readonly Fijo[];
  montos: readonly FijoMonto[];
  mesHoy: Mes;
}

export interface CalculoContrato {
  fijo: Fijo | null;
  /** Cuántos meses dura; `null` si lo escrito no sirve. */
  meses: number | null;
  /** El contrato en curso que se corta por renovar antes de tiempo. */
  corta: Contrato | null;
  /** Si va el campo del alquiler nuevo: solo al renovar y desde este mes, los que ya pasaron no se tocan. */
  conMonto: boolean;
  /** El fijo se reparte: el monto que se carga es el total. */
  compartido: boolean;
  /** Lo que se paga este mes (el total). */
  hoy: Money | null;
  /** El alquiler nuevo, si cambia el que ya regía ese mes. */
  nuevo: Money | null;
  resumen: LineaFijo[];
  errores: { desde?: string; dura?: string };
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** «agosto 2027». */
export const mesConAnio = (m: Mes) => `${nombreMes(m)} ${partesDeMes(m).anio}`;
/** «Todos los meses», «Cada 3 meses». */
export const cadaTantos = (n: number) => (n === 1 ? "Todos los meses" : `Cada ${n} meses`);

const MAX = 120;
/** «24» → 24; `null` si no es un entero entre 1 y 120 (lo que admite la base). */
export function leerDuracion(texto: string): number | null {
  const t = texto.trim();
  if (!/^\d{1,3}$/.test(t)) return null;
  const n = Number(t);
  return n >= 1 && n <= MAX ? n : null;
}

export function formContratoDe(base: BaseContrato): FormContrato {
  if (base.modo === "nuevo")
    return {
      fijo: base.fijo,
      desde: base.mes,
      dura: "24",
      cada: 3,
      indice: "IPC",
      monto: null,
    };
  const c = base.contrato;
  return {
    fijo: c.fijo_id,
    // renovar: arranca cuando termina el otro, con lo mismo; se puede cambiar todo
    desde: base.modo === "renovar" ? sumarMeses(finDelContrato(c), 1) : c.desde,
    dura: String(c.meses),
    cada: c.ajuste_cada,
    indice: c.indice,
    monto: null,
  };
}

/** Los meses para elegir cuándo empieza, siempre con el que ya está elegido adentro. */
export function mesesParaEmpezar(base: BaseContrato, elegido: Mes, mesHoy: Mes): Mes[] {
  let a: Mes;
  let b: Mes;
  if (base.modo === "nuevo") {
    a = sumarMeses(mesHoy, -48);
    b = sumarMeses(mesHoy, 12);
  } else if (base.modo === "editar") {
    a = sumarMeses(base.contrato.desde, -24);
    b = sumarMeses(base.contrato.desde, 24);
  } else {
    // después de que empezó el que se renueva
    const fin = sumarMeses(finDelContrato(base.contrato), 13);
    const pronto = sumarMeses(mesHoy, 12);
    a = sumarMeses(base.contrato.desde, 1);
    b = fin;
    if (pronto > b) b = pronto;
  }
  if (elegido < a) a = elegido;
  if (elegido > b) b = elegido;
  return Array.from({ length: mesesEntre(a, b) + 1 }, (_, i) => sumarMeses(a, i));
}

function lineaDeAjustes(c: Contrato, mesHoy: Mes): LineaFijo {
  if (!c.ajuste_cada) return { label: "Ajustes", value: "No ajusta" };
  const todos = ajustesDe(c);
  const quedan = todos.filter((m) => m > mesHoy);
  const [primero] = quedan;
  if (!todos.length) return { label: "Ajustes", value: "Vence antes del primero" };
  if (!primero) return { label: "Ajustes", value: "No le quedan" };
  const despues =
    quedan.length === 1
      ? "el único que queda"
      : `después ${cadaTantos(c.ajuste_cada).toLowerCase()}`;
  return {
    label: quedan.length === todos.length ? "Primer ajuste" : "Próximo ajuste",
    value: `${cap(mesConAnio(primero))}, ${todos.length === 1 ? "el único" : despues}`,
  };
}

export function calcularContrato(
  f: FormContrato,
  base: BaseContrato,
  ctx: ContextoContrato,
): CalculoContrato {
  const { mesHoy, montos } = ctx;
  const fijo = ctx.fijos.find((x) => x.id === f.fijo) ?? null;
  const meses = leerDuracion(f.dura);
  const renovar = base.modo === "renovar";
  const errores: CalculoContrato["errores"] = {};

  // dos contratos del mismo fijo no se pisan. Renovar antes de tiempo corta el que está en curso; en lo demás, avisa
  const otros = ctx.contratos.filter(
    (c) => c.fijo_id === f.fijo && !(base.modo === "editar" && c.id === base.contrato.id),
  );
  const antes = otros.find((c) => c.desde <= f.desde && finDelContrato(c) >= f.desde);
  const corta = renovar && antes && antes.desde < f.desde ? antes : null;
  if (antes && !corta) errores.desde = `El otro termina en ${mesConAnio(finDelContrato(antes))}`;
  if (!meses) errores.dura = `Entre 1 y ${MAX} meses`;
  else {
    const fin = sumarMeses(f.desde, meses - 1);
    const despues = otros.find((c) => c.desde > f.desde && c.desde <= fin);
    if (despues) errores.dura = `El otro empieza en ${mesConAnio(despues.desde)}`;
  }

  const conMonto = renovar && f.desde >= mesHoy && !!fijo;
  const hoy = fijo ? montoDelFijo(fijo, montos, mesHoy) : null;
  const regia = fijo ? montoDelFijo(fijo, montos, f.desde) : null;
  const escrito = conMonto && fijo ? aMoney(f.monto, fijo.moneda as Money["currency"]) : null;
  const nuevo = escrito && escrito.amount !== regia?.amount ? escrito : null;
  const compartido = !!fijo && !!hoy && miParteDe(fijo, hoy).amount !== hoy.amount;

  const resumen: LineaFijo[] = [];
  if (meses) {
    const c = { desde: f.desde, meses, ajuste_cada: f.cada } as Contrato;
    const numero = mesesEntre(f.desde, mesHoy) + 1;
    if (numero >= 1 && numero <= meses)
      resumen.push({ label: `En ${nombreMes(mesHoy)}`, value: `Mes ${numero} de ${meses}` });
    resumen.push({ label: "Vence", value: cap(mesConAnio(finDelContrato(c))) });
    resumen.push(lineaDeAjustes(c, mesHoy));
  } else resumen.push({ label: "Vence", value: "Falta cuánto dura" });
  const paga = escrito ?? regia;
  if (conMonto && fijo && paga) {
    resumen.push({
      label: `${compartido ? "Tu parte" : "Alquiler"} desde ${nombreMes(f.desde)}`,
      value: neg(miParteDe(fijo, paga)),
      extra: paga.amount === hoy?.amount ? ", como hasta ahora" : " por mes",
    });
    // el monto nuevo rige de ahí en adelante: un aumento ya cargado para más adelante deja de correr
    if (nuevo)
      for (const m of aumentosDespues(fijo, montos, f.desde)) {
        const era = montoDelFijo(fijo, [m], m.mes);
        if (era)
          resumen.push({
            label: `Lo de ${nombreMes(m.mes)}`,
            value: neg(miParteDe(fijo, era)),
            extra: ", ya no corre",
          });
      }
  }
  if (corta) {
    const n = mesesEntre(f.desde, finDelContrato(corta)) + 1;
    resumen.push({
      label: "El actual",
      value: `Termina en ${mesConAnio(sumarMeses(f.desde, -1))}, ${n === 1 ? "un mes" : `${n} meses`} antes`,
    });
  }
  return { fijo, meses, corta, conMonto, compartido, hoy, nuevo, resumen, errores };
}

/** Lo que se guarda: el contrato, y al renovar también el corte del que estaba en curso y el alquiler nuevo. */
export function cambiosDeContrato(
  f: FormContrato,
  x: CalculoContrato,
  base: BaseContrato,
  montos: readonly FijoMonto[],
  ahora = new Date(),
): Cambio[] {
  if (!x.meses || !x.fijo) return [];
  const datos = { desde: f.desde, meses: x.meses, ajuste_cada: f.cada, indice: f.indice };
  if (base.modo === "editar") return [editar("contratos", base.contrato, datos)];
  const creado = ahora.toISOString();
  const out: Cambio[] = [];
  if (x.corta)
    out.push(editar("contratos", x.corta, { meses: mesesEntre(x.corta.desde, f.desde) }));
  out.push(crear("contratos", { id: nuevaId(), fijo_id: x.fijo.id, ...datos, created_at: creado }));
  if (x.nuevo) out.push(...montoDesde(x.fijo, montos, f.desde, aTexto(x.nuevo), creado));
  return out;
}

export const borrarContrato = (c: Contrato): Cambio[] => [borrar("contratos", c)];

/** El aviso de guardar. */
export function avisoDeContrato(f: FormContrato, x: CalculoContrato, base: BaseContrato): string {
  if (base.modo === "editar") return "Guardaste el contrato";
  if (base.modo === "nuevo") return "Cargaste el contrato";
  return `Renovaste el contrato hasta ${mesConAnio(sumarMeses(f.desde, (x.meses ?? 1) - 1))}`;
}
