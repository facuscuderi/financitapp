/**
 * Lo que sale de cada importador: una operación lista para la tabla `operaciones`, con la
 * plataforma y el activo por nombre (la carga los cambia por sus ids). Montos y cantidades como
 * decimales de máquina en string ("1234.56"), igual que el motor: nunca pasan por float.
 */

export type Plataforma = "Balanz" | "Nexo" | "Binance";

export type Origen = "balanz" | "nexo" | "binance" | "sheet";

export type TipoOperacion =
  | "compra"
  | "venta"
  | "dividendo"
  | "interes"
  | "cupon"
  | "comision"
  | "deposito"
  | "retiro"
  | "transferencia"
  | "cambio_ratio";

/** Moneda de la tabla `monedas`. */
export type Moneda = "ARS" | "USD" | "USDT" | "BTC" | "NEXO";

export interface OperacionNueva {
  readonly plataforma: Plataforma;
  readonly tipo: TipoOperacion;
  /** AAAA-MM-DD, en hora argentina. */
  readonly fecha: string;
  /** Ticker del catálogo (`catalogo.ts`); null en depósitos y retiros de efectivo. */
  readonly activo: string | null;
  readonly cantidad: string | null;
  readonly monto: string;
  readonly moneda: Moneda;
  readonly comision: string | null;
  readonly plataformaDestino: Plataforma | null;
  /** Pase entre plataformas: lo que llegó, si la red cobró en especie. */
  readonly cantidadDestino: string | null;
  readonly origen: Origen;
  /** Único por origen: la carga no duplica si se corre dos veces. */
  readonly origenRef: string;
  readonly nota: string | null;
}

/** Arma una operación con los campos opcionales en null. */
export function op(
  campos: Pick<
    OperacionNueva,
    "plataforma" | "tipo" | "fecha" | "monto" | "moneda" | "origen" | "origenRef"
  > &
    Partial<OperacionNueva>,
): OperacionNueva {
  return {
    activo: null,
    cantidad: null,
    comision: null,
    plataformaDestino: null,
    cantidadDestino: null,
    nota: null,
    ...campos,
  };
}
