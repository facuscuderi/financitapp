import { type Cambio, editar, type Fila } from "../data";
import {
  cierreDelMes,
  diaDelMes,
  type Fecha,
  type Mes,
  mesDe,
  partesDeFecha,
  sumarDias,
  sumarMeses,
  type Tarjeta,
} from "../domain";
import { nombreDelDia } from "./formato";

/**
 * Lógica de Configuración: cómo se agrupan los tipos de medio en el panel y los próximos resúmenes de cada tarjeta.
 * Los resúmenes usan la misma regla que el motor (`cierreDelMes`): el cierre del banco pisa al día por defecto,
 * así lo que dice esta pantalla coincide con el mes en que caen las compras.
 */

/** Las tres opciones del panel: lo que va al daily, crédito y lo que va a los únicos. */
export type Clase = "daily" | "credito" | "otro";

export const CLASES: Record<Clase, string> = {
  daily: "Débito o saldo",
  credito: "Crédito",
  otro: "Transferencia",
};

export function claseDe(tipo: string): Clase {
  if (tipo === "credito") return "credito";
  if (tipo === "transferencia" || tipo === "debito_automatico") return "otro";
  return "daily";
}

/**
 * El tipo que se guarda. Si no cambiaste de opción, queda el que tenía (efectivo, débito automático); uno nuevo de
 * débito o saldo es débito si tiene banco y saldo si no (Mercado Pago).
 */
export function tipoDe(clase: Clase, banco: string, anterior?: string): string {
  if (anterior && claseDe(anterior) === clase) return anterior;
  if (clase === "credito") return "credito";
  if (clase === "otro") return "transferencia";
  return banco.trim() ? "debito" : "saldo";
}

export interface Resumen {
  medioId: string;
  /** El mes del cierre: la clave de `cierres_de_tarjeta`. */
  mes: Mes;
  /** Primer día de compras que toma. */
  desde: Fecha;
  cierre: Fecha;
  vence: Fecha | null;
  /** Mes de gasto al que van sus compras: el siguiente al cierre, como en el motor. */
  gasto: Mes;
  /** Fechas cargadas del resumen del banco; si no, estimadas con los días de la tarjeta. */
  delBanco: boolean;
}

type Medio = Pick<Fila<"medios_de_pago">, "id" | "dia_cierre" | "dia_vencimiento"> & {
  cierre_ultimo?: number | null;
};
type Cierre = Fila<"cierres_de_tarjeta">;

/** Vencimiento estimado: el día de vencimiento en el mes del cierre si cae después; si no, en el siguiente. */
function venceEstimado(medio: Medio, mes: Mes, cierre: Fecha): Fecha | null {
  const d = medio.dia_vencimiento;
  if (!d) return null;
  const mismo = diaDelMes(mes, d);
  return mismo > cierre ? mismo : diaDelMes(sumarMeses(mes, 1), d);
}

const SEMANA = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

/** «Día 24» o «Último jueves»: cómo cierra una tarjeta. */
export function textoDeCierre(m: Pick<Medio, "dia_cierre" | "cierre_ultimo">): string {
  if (m.cierre_ultimo != null) return `Último ${SEMANA[m.cierre_ultimo]}`;
  return m.dia_cierre ? `Día ${m.dia_cierre}` : "";
}

/** Las opciones del día de cierre: un día del mes o el último lunes a viernes (`u4` = el último jueves). */
export const OPCIONES_DE_CIERRE = [
  ...Array.from({ length: 31 }, (_, i) => ({ value: String(i + 1), label: `Día ${i + 1}` })),
  ...[1, 2, 3, 4, 5].map((d) => ({ value: `u${d}`, label: `Último ${SEMANA[d]}` })),
];

/** De la opción elegida a las columnas: con «último», el día queda como aproximado (el que tenía, o 28). */
export function cierreDeOpcion(
  v: string,
  antes: number | null,
): { dia_cierre: number; cierre_ultimo: number | null } {
  if (v.startsWith("u")) return { dia_cierre: antes ?? 28, cierre_ultimo: Number(v.slice(1)) };
  return { dia_cierre: Number(v), cierre_ultimo: null };
}

/** El resumen abierto el día `hoy` (el primero que todavía no cerró) y los `cuantos - 1` que siguen. */
export function resumenesDe(
  medio: Medio,
  cierres: readonly Cierre[],
  hoy: Fecha,
  cuantos = 5,
): Resumen[] {
  if (!medio.dia_cierre) return [];
  const propios = new Map(cierres.filter((c) => c.medio_id === medio.id).map((c) => [c.mes, c]));
  const tarjeta: Tarjeta = {
    tipo: "credito",
    cierre: medio.dia_cierre,
    ...(medio.cierre_ultimo != null ? { cierreUltimo: medio.cierre_ultimo } : {}),
    cierres: Object.fromEntries([...propios].map(([m, c]) => [m, c.cierre])),
  };
  let mes = mesDe(hoy);
  if (cierreDelMes(tarjeta, mes) < hoy) mes = sumarMeses(mes, 1);
  const out: Resumen[] = [];
  for (let k = 0; k < cuantos; k++) {
    const m = sumarMeses(mes, k);
    const cierre = cierreDelMes(tarjeta, m);
    const banco = propios.get(m);
    out.push({
      medioId: medio.id,
      mes: m,
      desde: sumarDias(cierreDelMes(tarjeta, sumarMeses(m, -1)), 1),
      cierre,
      vence: banco?.vencimiento ?? venceEstimado(medio, m, cierre),
      gasto: sumarMeses(m, 1),
      delBanco: !!banco,
    });
  }
  return out;
}

/** «Jueves 24/12», como en las tablas de Configuración. */
export function diaCorto(f: Fecha): string {
  const { mes } = partesDeFecha(f);
  return `${nombreDelDia(f, "")}/${mes}`;
}

/**
 * Los cambios para dejar el botón rápido en `id` (o sacarlo). Primero se apaga el de la otra persona: la base no
 * deja dos a la vez, y los cambios se mandan en orden.
 */
export function cambiosDeRapida(
  personas: readonly Fila<"personas">[],
  id: string | null,
): Cambio[] {
  return personas
    .filter((x) => x.boton_rapido && x.id !== id)
    .map((x) => editar("personas", x, { boton_rapido: false }));
}
