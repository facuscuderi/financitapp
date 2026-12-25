import type { IconName } from "../ds";

// El mes de ejemplo de la landing: datos inventados, sin nombres ni montos reales. Lo que se ve en la app del hero y
// en los seis meses sale de acá, así las dos partes dicen lo mismo.

export const ENTRA = 2_450_000;
export const CUANTOS_MESES = 6;
/** En qué mes, contando desde este (0), ajusta el alquiler. */
export const MES_DEL_AJUSTE = 3;
export const ALQUILER = { hoy: 620_000, despues: 688_200 };

export type Grupo = "Fijos" | "Cuotas" | "Únicos del mes";

export interface GastoDeEjemplo {
  nombre: string;
  medio: string;
  grupo: Grupo;
  icon?: IconName;
  /** Lo que suma en el mes `m` (0 = este). 0 si ese mes ya no está. */
  monto: (m: number) => number;
  /** «3/6», solo en las cuotas. */
  cuota?: (m: number) => string;
}

/** Una compra en `de` cuotas que este mes va por la `va`. */
function enCuotas(nombre: string, monto: number, va: number, de: number): GastoDeEjemplo {
  return {
    nombre,
    medio: "Crédito",
    grupo: "Cuotas",
    monto: (m) => (va + m <= de ? monto : 0),
    cuota: (m) => `${va + m}/${de}`,
  };
}

const fijo = (
  nombre: string,
  medio: string,
  icon: IconName,
  monto: GastoDeEjemplo["monto"],
): GastoDeEjemplo => ({ nombre, medio, icon, grupo: "Fijos", monto });

// De lo que sigue siempre a lo que termina antes: así, en las columnas, lo que queda sube como una escalera.
export const GASTOS: GastoDeEjemplo[] = [
  fijo("Alquiler", "Transferencia", "home-smile", (m) =>
    m < MES_DEL_AJUSTE ? ALQUILER.hoy : ALQUILER.despues,
  ),
  fijo("Daily", "Saldo", "cart-large-minimalistic", () => 412_000),
  fijo("Servicios", "Débito automático", "home-smile", () => 148_600),
  enCuotas("Colchón", 121_750, 2, 6),
  enCuotas("Notebook", 186_900, 3, 6),
  enCuotas("Heladera", 231_400, 10, 12),
  enCuotas("Vuelo", 142_350, 2, 3),
  {
    nombre: "Regalos",
    medio: "A medias con Juli",
    grupo: "Únicos del mes",
    icon: "bill-list",
    monto: (m) => (m === 0 ? 163_800 : 0),
  },
];

export const gastado = (m: number) => GASTOS.reduce((t, g) => t + g.monto(m), 0);
export const queda = (m: number) => ENTRA - gastado(m);

/** Las inversiones de ejemplo, en cada moneda, y el gasto a medias con que arranca el campo. */
export const INVERTIDO = { ars: 6_148_200, usd: 4120.5 };
export const TOTAL_A_MEDIAS = 38_600;
