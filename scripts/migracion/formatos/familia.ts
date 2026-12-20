/**
 * "👨‍👩‍👧‍👧 Gastos familia": la foto de hoy de cada cuenta compartida, sin historia.
 * persona | concepto de deuda | importe | concepto a favor | importe | total | mes.
 * Lo que dice "deuda" no es parejo (con Agus es lo que le debés vos; con Agos, lo que te debe
 * ella), pero la fórmula del total lo compensa: el total es siempre lo que esa persona te debe
 * (positivo) o lo que le debés (negativo).
 */
import { celda, type Grilla, referencia } from "../grilla";
import { centavos } from "../texto";
import type { Resultado } from "./bloques";

export interface ItemDeCuenta {
  readonly concepto: string;
  readonly monto: bigint;
}

export interface CuentaDeHoja {
  readonly persona: string;
  /** Positivo: te debe. Negativo: le debés. */
  readonly saldo: bigint;
  readonly mes: string;
  readonly deudas: readonly ItemDeCuenta[];
  readonly aFavor: readonly ItemDeCuenta[];
  readonly origen: string;
}

export function familia(g: Grilla, solapa = "Gastos familia"): Resultado<CuentaDeHoja[]> {
  const avisos: string[] = [];
  const datos: CuentaDeHoja[] = [];
  let actual: {
    persona: string;
    total: bigint | null;
    mes: string;
    deudas: ItemDeCuenta[];
    aFavor: ItemDeCuenta[];
    origen: string;
  } | null = null;

  const cerrar = () => {
    if (!actual) return;
    const { persona, total, deudas, aFavor } = actual;
    if (total === null) {
      avisos.push(`${actual.origen}: ${persona} sin total; no migro su saldo.`);
    } else {
      datos.push({ persona, saldo: total, mes: actual.mes, deudas, aFavor, origen: actual.origen });
    }
    actual = null;
  };

  for (let fila = 1; fila < g.length; fila++) {
    const persona = celda(g, fila, 0).texto;
    if (persona !== "") {
      cerrar();
      const t = celda(g, fila, 5);
      actual = {
        persona,
        total: centavos(t),
        mes: celda(g, fila, 6).texto,
        deudas: [],
        aFavor: [],
        origen: `${solapa}!${referencia(fila, 5)}`,
      };
    }
    if (!actual) continue;
    const deuda = celda(g, fila, 1).texto;
    const montoDeuda = centavos(celda(g, fila, 2));
    if (deuda !== "" && montoDeuda !== null) {
      actual.deudas.push({ concepto: deuda, monto: montoDeuda });
    }
    const favor = celda(g, fila, 3).texto;
    const montoFavor = centavos(celda(g, fila, 4));
    if (favor !== "" && montoFavor !== null) {
      actual.aFavor.push({ concepto: favor, monto: montoFavor });
    }
  }
  cerrar();
  return { datos, avisos };
}
