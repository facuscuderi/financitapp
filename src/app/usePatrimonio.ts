import type { Currency, Money } from "../domain";

/** Una parte del patrimonio: una plataforma de inversiones o los bancos y billeteras. */
export interface Parte {
  nombre: string;
  valor: Money;
  pct: number;
}

export interface DatosPatrimonio {
  cargando: boolean;
  /** Sin inversiones ni saldos: cuenta para el primer uso del Dashboard. */
  vacio: boolean;
  total: Money | null;
  /** Lo que cambió en el mes, contra el cierre del anterior. */
  delMes: Money | null;
  delMesPct: number | null;
  partes: Parte[];
}

/** El patrimonio en una moneda. Se conecta con Inversiones y Cuentas cuando están en main. */
export function usePatrimonio(_moneda: Currency): DatosPatrimonio {
  return { cargando: false, vacio: true, total: null, delMes: null, delMesPct: null, partes: [] };
}
