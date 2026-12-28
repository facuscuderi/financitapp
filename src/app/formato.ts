import { diasDelMes, diasEntre, type Fecha, type Mes, partesDeFecha, partesDeMes } from "../domain";

export const MESES = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
];

/** «diciembre». */
export function nombreMes(m: Mes): string {
  return MESES[partesDeMes(m).mes - 1] ?? m;
}

/** «14 dic», para las etiquetas de fecha de las filas. */
export function fechaCorta(f: Fecha): string {
  const { mes, dia } = partesDeFecha(f);
  return `${dia} ${(MESES[mes - 1] ?? "").slice(0, 3)}`;
}

/** «Diciembre 2026». */
export function mesConAnio(m: Mes): string {
  const nombre = nombreMes(m);
  return `${nombre.charAt(0).toUpperCase()}${nombre.slice(1)} ${partesDeMes(m).anio}`;
}

/** Hoy en el reloj de este navegador, como `Fecha` del motor. */
export function hoy(d = new Date()): Fecha {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

/** Título de un grupo de filas por día: «Hoy», «Domingo 13»; con `conMes`, «Domingo 13 de diciembre». */
export function nombreDelDia(f: Fecha, hoyF: Fecha, conMes = false): string {
  if (f === hoyF) return "Hoy";
  const { anio, mes, dia } = partesDeFecha(f);
  const semana = DIAS[new Date(anio, mes - 1, dia).getDay()] ?? "";
  const s = `${semana.charAt(0).toUpperCase()}${semana.slice(1)} ${dia}`;
  return conMes ? `${s} de ${MESES[mes - 1]}` : s;
}

/** El día en una columna de tabla, dentro de un mes: «Hoy», «Dom 13». */
export function diaCorto(f: Fecha, hoyF: Fecha): string {
  if (f === hoyF) return "Hoy";
  const [semana = "", dia] = nombreDelDia(f, "").split(" ");
  return `${semana.slice(0, 3)} ${dia}`;
}

/** Cuándo fue algo sin hora: «Hoy», «Lunes 7» en la última semana, «30 nov» más atrás y «30 nov 2025» si es de otro año. */
export function diaReciente(f: Fecha, hoyF: Fecha): string {
  const dias = diasEntre(f, hoyF);
  if (dias >= 0 && dias < 7) return nombreDelDia(f, hoyF);
  const { anio } = partesDeFecha(f);
  return anio === partesDeFecha(hoyF).anio ? fechaCorta(f) : `${fechaCorta(f)} ${anio}`;
}

/** «9:05» de la hora de la base («09:05:00»). */
export const horaCorta = (h: string | null) => (h ? h.slice(0, 5).replace(/^0/, "") : "");

/** «Hoy 18:25», «Ayer 9:10», «Sábado 12», «12 dic» para algo más viejo que una semana. */
export function cuandoLlego(iso: string, ahora = new Date()): string {
  const d = new Date(iso);
  const hora = `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;
  const dias = Math.round(
    (new Date(ahora.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 864e5,
  );
  if (dias === 0) return `Hoy ${hora}`;
  if (dias === 1) return `Ayer ${hora}`;
  if (dias < 7) {
    const dia = DIAS[d.getDay()] ?? "";
    return `${dia.charAt(0).toUpperCase()}${dia.slice(1)} ${d.getDate()}`;
  }
  return fechaCorta(hoy(d));
}

/** «14 de noviembre de 2026». */
export function fechaConAnio(f: Fecha): string {
  const { anio, mes, dia } = partesDeFecha(f);
  return `${dia} de ${MESES[mes - 1]} de ${anio}`;
}

/** «Al 30 de noviembre»: cómo se lee el saldo con que cerró un mes. */
export function finDeMes(m: Mes): string {
  const { anio, mes } = partesDeMes(m);
  return `Al ${diasDelMes(anio, mes)} de ${nombreMes(m)}`;
}
