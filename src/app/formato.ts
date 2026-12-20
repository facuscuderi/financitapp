import { type Fecha, type Mes, partesDeFecha, partesDeMes } from "../domain";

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

/** Hoy en el reloj de este navegador, como `Fecha` del motor. */
export function hoy(d = new Date()): Fecha {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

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
