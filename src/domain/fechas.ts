/**
 * Fechas de calendario sin hora ni zona horaria, como strings ISO: `Fecha` = "2026-12-16",
 * `Mes` = "2026-12". Se comparan como strings (el orden ISO es el cronológico) y no pasan por
 * `Date`, así un gasto del 31 a las 23 h no cambia de mes por el huso horario.
 */

/** Día de calendario "AAAA-MM-DD". */
export type Fecha = string;
/** Mes de calendario "AAAA-MM". */
export type Mes = string;

const FECHA_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MES_RE = /^(\d{4})-(\d{2})$/;

const pad = (n: number, w = 2) => String(n).padStart(w, "0");

export function esBisiesto(anio: number): boolean {
  return (anio % 4 === 0 && anio % 100 !== 0) || anio % 400 === 0;
}

export function diasDelMes(anio: number, mes: number): number {
  if (mes === 2) return esBisiesto(anio) ? 29 : 28;
  return [4, 6, 9, 11].includes(mes) ? 30 : 31;
}

/** Arma y valida una fecha; `mes` va de 1 a 12. */
export function fecha(anio: number, mes: number, dia: number): Fecha {
  if (!Number.isInteger(anio) || anio < 1 || anio > 9999) throw new RangeError("Año inválido");
  if (!Number.isInteger(mes) || mes < 1 || mes > 12) throw new RangeError("Mes inválido");
  if (!Number.isInteger(dia) || dia < 1 || dia > diasDelMes(anio, mes)) {
    throw new RangeError(`Día inválido: ${anio}-${pad(mes)}-${dia}`);
  }
  return `${pad(anio, 4)}-${pad(mes)}-${pad(dia)}`;
}

export function partesDeFecha(f: Fecha): { anio: number; mes: number; dia: number } {
  const m = FECHA_RE.exec(f);
  if (!m) throw new RangeError(`Fecha inválida: "${f}"`);
  const anio = Number(m[1]);
  const mes = Number(m[2]);
  const dia = Number(m[3]);
  fecha(anio, mes, dia);
  return { anio, mes, dia };
}

export function mes(anio: number, mesNum: number): Mes {
  if (!Number.isInteger(mesNum) || mesNum < 1 || mesNum > 12) throw new RangeError("Mes inválido");
  return `${pad(anio, 4)}-${pad(mesNum)}`;
}

export function partesDeMes(m: Mes): { anio: number; mes: number } {
  const r = MES_RE.exec(m);
  if (!r) throw new RangeError(`Mes inválido: "${m}"`);
  const anio = Number(r[1]);
  const mesNum = Number(r[2]);
  mes(anio, mesNum);
  return { anio, mes: mesNum };
}

/** El mes de una fecha. */
export function mesDe(f: Fecha): Mes {
  const { anio, mes: m } = partesDeFecha(f);
  return mes(anio, m);
}

/** Corre un mes `k` meses (k puede ser negativo). */
export function sumarMeses(m: Mes, k: number): Mes {
  const { anio, mes: n } = partesDeMes(m);
  const total = anio * 12 + (n - 1) + k;
  return mes(Math.floor(total / 12), (total % 12) + 1);
}

/** Cuántos meses van de `a` a `b` (positivo si `b` es posterior). */
export function mesesEntre(a: Mes, b: Mes): number {
  const pa = partesDeMes(a);
  const pb = partesDeMes(b);
  return pb.anio * 12 + pb.mes - (pa.anio * 12 + pa.mes);
}

/** El día `dia` de un mes; si el mes es más corto, el último (un cierre el 31 en febrero cae el 28). */
export function diaDelMes(m: Mes, dia: number): Fecha {
  const { anio, mes: n } = partesDeMes(m);
  return fecha(anio, n, Math.min(dia, diasDelMes(anio, n)));
}

/** Los `cantidad` meses que arrancan en `desde`, incluido. */
export function rangoDeMeses(desde: Mes, cantidad: number): Mes[] {
  return Array.from({ length: cantidad }, (_, k) => sumarMeses(desde, k));
}

const UN_DIA = 86_400_000;
const enDias = (f: Fecha) => {
  const { anio, mes, dia } = partesDeFecha(f);
  return Date.UTC(anio, mes - 1, dia) / UN_DIA;
};

/** Días de `a` a `b` (negativo si `b` es anterior). */
export function diasEntre(a: Fecha, b: Fecha): number {
  return enDias(b) - enDias(a);
}

/** `f` más `n` días (`n` puede ser negativo). */
export function sumarDias(f: Fecha, n: number): Fecha {
  if (!Number.isInteger(n)) throw new RangeError("Los días tienen que ser enteros");
  const d = new Date((enDias(f) + n) * UN_DIA);
  return fecha(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

/** Día de la semana de una fecha: 0 domingo, 1 lunes … 4 jueves … 6 sábado. */
export function diaDeLaSemana(f: Fecha): number {
  // el 1/1/1970 (día 0) fue jueves
  return (((enDias(f) + 4) % 7) + 7) % 7;
}

/** El último `dia` de la semana (0 domingo … 6 sábado) de un mes: el último jueves de diciembre de 2026 es el 31. */
export function ultimoDiaDeSemana(m: Mes, dia: number): Fecha {
  if (!Number.isInteger(dia) || dia < 0 || dia > 6)
    throw new RangeError(`Día de la semana inválido: ${dia}`);
  const { anio, mes: n } = partesDeMes(m);
  const ultimo = fecha(anio, n, diasDelMes(anio, n));
  return sumarDias(ultimo, -((diaDeLaSemana(ultimo) - dia + 7) % 7));
}
