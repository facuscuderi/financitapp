/**
 * Formatos viejos: "Osceara" (nov 2019 a sep 2021, una fila por gasto con año | mes | sueldo |
 * gasto | concepto, tres meses por franja) y "📊 Gráfico global" (un resumen por mes que se usa
 * solo para conciliar).
 */
import { type Mes, mes, sumarMeses } from "../../../src/domain/fechas";
import { celda, type Grilla, referencia } from "../grilla";
import { centavos, numeroDeMes } from "../texto";
import type { Bloque, Linea, Resultado } from "./bloques";

/** Las franjas de Osceara: cada mes ocupa 6 columnas (año, mes, sueldo, gasto, concepto, vacía). */
const BASES_OSCEARA = [0, 6, 12, 18, 24] as const;

export function osceara(g: Grilla, solapa = "Osceara"): Resultado<Bloque[]> {
  const avisos: string[] = [];
  const porMes = new Map<
    Mes,
    { base: number; ultima: number; sueldo: bigint | null; sueldoOrigen: string; lineas: Linea[] }
  >();

  g.forEach((_, fila) => {
    for (const base of BASES_OSCEARA) {
      const anio = celda(g, fila, base).texto;
      const nombreMes = celda(g, fila, base + 1).texto;
      const n = numeroDeMes(nombreMes);
      if (!/^(19|20)\d\d$/.test(anio) || n === null) continue;
      const m = mes(Number(anio), n);
      const grupo = porMes.get(m) ?? {
        base,
        ultima: fila,
        sueldo: centavos(celda(g, fila, base + 2)),
        sueldoOrigen: `${solapa}!${referencia(fila, base + 2)}`,
        lineas: [],
      };
      grupo.ultima = fila;
      porMes.set(m, grupo);
      const concepto = celda(g, fila, base + 4);
      const monto = celda(g, fila, base + 3);
      if (concepto.texto === "") continue;
      const c = centavos(monto);
      grupo.lineas.push({
        mes: m,
        descripcion: concepto.texto,
        centavos: c ?? 0n,
        recurrente: false,
        sinMonto: c === null,
        enTotal: true,
        origen: `${solapa}!${referencia(fila, base + 3)}`,
      });
    }
  });

  const bloques: Bloque[] = [];
  const meses = [...porMes.keys()].sort();
  meses.forEach((m, i) => {
    const anterior = meses[i - 1];
    if (anterior && sumarMeses(anterior, 1) !== m) {
      avisos.push(`${solapa}: después de ${anterior} viene ${m}; falta algún mes.`);
    }
    const grupo = porMes.get(m);
    if (!grupo) return;
    // El total va en la fila de abajo del último gasto, sin año ni mes: resto | gasto.
    const filaTotal = grupo.ultima + 1;
    const vacia =
      celda(g, filaTotal, grupo.base).texto === "" &&
      celda(g, filaTotal, grupo.base + 1).texto === "";
    const total = vacia ? centavos(celda(g, filaTotal, grupo.base + 3)) : null;
    bloques.push({
      mes: m,
      encabezado: m,
      ingresos:
        grupo.sueldo === null
          ? []
          : [
              {
                mes: m,
                descripcion: "Sueldo",
                centavos: grupo.sueldo,
                recurrente: false,
                sinMonto: false,
                enTotal: true,
                origen: grupo.sueldoOrigen,
              },
            ],
      total,
      totalOrigen: total === null ? null : `${solapa}!${referencia(filaTotal, grupo.base + 3)}`,
      lineas: grupo.lineas,
    });
  });
  return { datos: bloques, avisos };
}

const ABREVIATURAS: Readonly<Record<string, number>> = {
  ENE: 1,
  FEB: 2,
  MAR: 3,
  ABR: 4,
  MAY: 5,
  JUN: 6,
  JUL: 7,
  AGO: 8,
  SEP: 9,
  OCT: 10,
  NOV: 11,
  DIC: 12,
};

export interface ResumenDelMes {
  readonly mes: Mes;
  readonly ingreso: bigint | null;
  readonly gasto: bigint | null;
  readonly fuente: string;
  readonly origen: string;
}

/** "📊 Gráfico global": año | mes | cierre USD | ingreso USD | ingreso ARS | gasto | fuente. */
export function graficoGlobal(g: Grilla, solapa = "📊 Gráfico global"): Resultado<ResumenDelMes[]> {
  const avisos: string[] = [];
  const datos: ResumenDelMes[] = [];
  g.forEach((_, fila) => {
    const anio = celda(g, fila, 0).texto;
    const n = ABREVIATURAS[celda(g, fila, 1).texto.toUpperCase()];
    if (!/^(19|20)\d\d$/.test(anio) || n === undefined) return;
    let m = mes(Number(anio), n);
    const anterior = datos.at(-1);
    if (anterior && sumarMeses(anterior.mes, 1) !== m) {
      const esperado = sumarMeses(anterior.mes, 1);
      avisos.push(
        `${solapa}!${referencia(fila, 0)}: dice ${m} pero va después de ${anterior.mes}; ` +
          `lo tomo como ${esperado}.`,
      );
      m = esperado;
    }
    datos.push({
      mes: m,
      ingreso: centavos(celda(g, fila, 4)),
      gasto: centavos(celda(g, fila, 5)),
      fuente: celda(g, fila, 6).texto,
      origen: `${solapa}!${referencia(fila, 5)}`,
    });
  });
  return { datos, avisos };
}
