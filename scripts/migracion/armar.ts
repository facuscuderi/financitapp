/**
 * De la hoja leída a lo que se carga en Supabase, respetando el modelo:
 * - Gasto global (y Osceara y Brandformance antes): los recurrentes son fijos con su historial de
 *   montos, las cuotas "N/M" son planes (las cuotas las calcula el motor) y el resto, únicos del mes.
 * - Vivir solo: sus recurrentes son fijos de la casa; "Fijos Daily" no se migra (lo arma el Daily).
 * - Daily track (y lo suelto de Vivir solo antes de 2025): movimientos de Daily. Los que terminan en
 *   " A" son a medias con Agos: en la hoja está tu parte, así que el total es el doble.
 * - Sueldo: un fijo de ingreso por empresa. Freelance: facturas C con sus impuestos; lo que la hoja
 *   cuenta como freelance y no tiene factura entra como un ingreso suelto del mes.
 * - Gastos familia: un pago "saldo al migrar" por persona, que deja cada cuenta como en la hoja.
 * Todo lleva un `ref` determinístico (sale del mes y del nombre, no de la fila) para re-correr sin
 * duplicar. La hoja no tiene fechas: cada cosa va al primer día de su mes.
 */

import { cuotaDelMes, esCantidadValida, planDeCuotas } from "../../src/domain/cuotas";
import { type Mes, mesDe, mesesEntre, sumarMeses } from "../../src/domain/fechas";
import { fromMinor, money, toDecimalString } from "../../src/domain/money";
import {
  alias,
  FIJOS_VIEJOS,
  type GrupoDeFijo,
  grupoDeFijo,
  nombreParaMostrar,
  PERSONAS,
} from "./catalogo";
import type { Bloque, Linea } from "./formatos/bloques";
import type { CuentaDeHoja } from "./formatos/familia";
import type { Facturacion, FacturaDeHoja } from "./formatos/freelance";
import type { ResumenDelMes } from "./formatos/viejos";
import { cuotaEnTexto, normalizar, slug } from "./texto";

export interface Hoja {
  readonly osceara: readonly Bloque[];
  readonly brandformance: readonly Bloque[];
  readonly gastoGlobal: readonly Bloque[];
  readonly vivirSolo: readonly Bloque[];
  readonly daily: readonly Bloque[];
  readonly facturasM: Facturacion;
  readonly freelance: Facturacion;
  readonly familia: readonly CuentaDeHoja[];
  readonly grafico: readonly ResumenDelMes[];
  /** Avisos de la lectura de cada solapa. */
  readonly avisos: readonly string[];
}

export interface OpcionesDeArmado {
  /** Último mes "real" (el actual): los fijos de meses posteriores son proyecciones y no se migran. */
  readonly hasta: Mes;
  /** Fecha del saldo inicial de las cuentas compartidas. */
  readonly fechaMigracion: string;
}

export type TipoDeReparto = "mio" | "mitad" | "otro" | "varios";

export interface PersonaACargar {
  readonly ref: string;
  readonly nombre: string;
  readonly cuenta: "familia" | "propia";
  readonly dailySumaACuenta: boolean;
  readonly botonRapido: boolean;
  readonly orden: number;
}

export interface MontoDeFijo {
  readonly mes: Mes;
  readonly monto: string;
}

export interface FijoACargar {
  readonly ref: string;
  readonly tipo: "gasto" | "ingreso";
  readonly descripcion: string;
  readonly grupo: GrupoDeFijo | null;
  readonly desde: Mes;
  readonly hasta: Mes | null;
  readonly orden: number;
  /** Un monto cada vez que cambia: rige desde su mes hasta el próximo. */
  readonly montos: readonly MontoDeFijo[];
}

export interface PlanACargar {
  readonly ref: string;
  readonly descripcion: string;
  readonly fechaCompra: string;
  readonly total: string;
  readonly cantidad: number;
  readonly primerMes: Mes;
  readonly nota: string | null;
}

export interface MovimientoACargar {
  readonly ref: string;
  readonly tipo: "gasto" | "ingreso";
  readonly descripcion: string;
  readonly fecha: string;
  readonly monto: string;
  readonly reparto: TipoDeReparto;
  /** Refs de personas. */
  readonly repartoCon: readonly string[];
  readonly esDaily: boolean;
  readonly mesImpacto: Mes;
  readonly nota: string | null;
}

export interface ClienteACargar {
  readonly ref: string;
  readonly nombre: string;
}

export interface FacturaACargar {
  readonly ref: string;
  readonly clienteRef: string;
  readonly numero: number;
  readonly fecha: string;
  readonly fechaCobro: string;
  readonly monto: string;
  readonly impuestos: string;
}

export interface PagoACargar {
  readonly ref: string;
  readonly personaRef: string;
  readonly sentido: "me_paso" | "le_pase";
  readonly monto: string;
  readonly fecha: string;
  readonly nota: string;
}

/** Lo que la hoja dice de cada mes, para conciliar. */
export interface TotalDeHoja {
  readonly mes: Mes;
  readonly gasto: string | null;
  readonly gastoOrigen: string | null;
  readonly ingreso: string | null;
  /** El gasto según "📊 Gráfico global", para cruzar. */
  readonly graficoGasto: string | null;
}

/** Una diferencia entre la hoja y la app que ya se sabe de dónde sale. */
export interface DiferenciaConocida {
  readonly mes: Mes;
  readonly tipo: "gasto" | "ingreso";
  /** App − hoja, en decimal. */
  readonly monto: string;
  readonly motivo: string;
}

export interface Carga {
  readonly personas: readonly PersonaACargar[];
  readonly fijos: readonly FijoACargar[];
  readonly planes: readonly PlanACargar[];
  readonly movimientos: readonly MovimientoACargar[];
  readonly clientes: readonly ClienteACargar[];
  readonly facturas: readonly FacturaACargar[];
  readonly pagos: readonly PagoACargar[];
  readonly totales: readonly TotalDeHoja[];
  readonly diferencias: readonly DiferenciaConocida[];
  readonly avisos: readonly string[];
}

const dec = (c: bigint): string => toDecimalString(fromMinor(c, "ARS"));
const primerDia = (m: Mes): string => `${m}-01`;
const pesos = (c: bigint): string => {
  const [ent = "0", d = "00"] = dec(c < 0n ? -c : c).split(".");
  return `${c < 0n ? "−" : ""}$ ${ent.replace(/\B(?=(\d{3})+(?!\d))/g, ".")},${d}`;
};

/** Refs únicos: el mismo nombre dos veces en un mes lleva :1, :2… */
class Refs {
  private readonly vistos = new Map<string, number>();
  siguiente(base: string): string {
    const n = this.vistos.get(base) ?? 0;
    this.vistos.set(base, n + 1);
    return `${base}:${n}`;
  }
}

interface EntradaFijo {
  readonly mes: Mes;
  readonly centavos: bigint;
  readonly etiqueta: string;
  readonly origen: string;
}

interface EntradaCuota {
  readonly enTotal: boolean;
  readonly nombre: string;
  readonly numero: number;
  readonly de: number;
  readonly mes: Mes;
  readonly centavos: bigint;
  readonly etiqueta: string;
  readonly origen: string;
}

export function armar(hoja: Hoja, opciones: OpcionesDeArmado): Carga {
  const { hasta } = opciones;
  const avisos: string[] = [...hoja.avisos];
  const diferencias: DiferenciaConocida[] = [];
  const diferencia = (mes: Mes, tipo: "gasto" | "ingreso", c: bigint, motivo: string) => {
    if (c !== 0n && mes <= hasta) diferencias.push({ mes, tipo, monto: dec(c), motivo });
  };
  const refs = new Refs();
  const movimientos: MovimientoACargar[] = [];
  const fijosGasto = new Map<string, { entradas: EntradaFijo[]; deVivirSolo: boolean }>();
  const sueldos = new Map<string, EntradaFijo[]>();
  const cuotas: EntradaCuota[] = [];
  const agos = PERSONAS.find((p) => p.clave === "agos");
  const refAgos = `persona:${agos?.clave ?? "agos"}`;

  const agregarFijo = (clave: string, entrada: EntradaFijo, deVivirSolo: boolean) => {
    const f = fijosGasto.get(clave) ?? { entradas: [], deVivirSolo };
    f.entradas.push(entrada);
    fijosGasto.set(clave, f);
  };

  const agregarUnico = (l: Linea, nota: string | null = null) => {
    if (l.centavos === 0n) return;
    const esReintegro = l.centavos < 0n;
    const tipo = esReintegro ? "ingreso" : "gasto";
    movimientos.push({
      ref: refs.siguiente(`${tipo}:${l.mes}:${slug(l.descripcion)}`),
      tipo,
      descripcion: l.descripcion,
      fecha: primerDia(l.mes),
      monto: dec(esReintegro ? -l.centavos : l.centavos),
      reparto: "mio",
      repartoCon: [],
      esDaily: false,
      mesImpacto: l.mes,
      nota: esReintegro ? `En la hoja restaba ${pesos(-l.centavos)} del gasto del mes.` : nota,
    });
    if (esReintegro) {
      diferencia(l.mes, "gasto", -l.centavos, `«${l.descripcion}» en negativo va como ingreso`);
      diferencia(l.mes, "ingreso", -l.centavos, `«${l.descripcion}» en negativo va como ingreso`);
      avisos.push(
        `${l.origen}: «${l.descripcion}» está en negativo (${pesos(l.centavos)}); lo cargo como ` +
          "ingreso, así que el gasto de ese mes queda más alto que en la hoja.",
      );
    }
  };

  const agregarDaily = (l: Linea) => {
    if (l.centavos <= 0n) {
      agregarUnico(l);
      return;
    }
    const conAgos = /\sA$/.test(l.descripcion.trim());
    const descripcion = conAgos ? l.descripcion.trim().replace(/\s+A$/, "") : l.descripcion;
    movimientos.push({
      ref: refs.siguiente(`daily:${l.mes}:${slug(l.descripcion)}`),
      tipo: "gasto",
      descripcion,
      fecha: primerDia(l.mes),
      monto: dec(conAgos ? l.centavos * 2n : l.centavos),
      reparto: conAgos ? "mitad" : "mio",
      repartoCon: conAgos ? [refAgos] : [],
      esDaily: true,
      mesImpacto: l.mes,
      nota: conAgos ? `Con Agos: en la hoja estaba tu parte (${pesos(l.centavos)}).` : null,
    });
  };

  // 1. Gasto global y sus antecesores. Brandformance repite agosto 2023: gana Gasto global.
  const primerGG = hoja.gastoGlobal[0]?.mes;
  const viejos = hoja.brandformance.filter((b) => {
    if (primerGG && b.mes >= primerGG) {
      avisos.push(
        `Brandformance ${b.mes} también está en Gasto global; tomo Gasto global ` +
          `(Brandformance dice ${b.total === null ? "sin total" : pesos(b.total)}).`,
      );
      return false;
    }
    return true;
  });
  const fuentes: { bloques: readonly Bloque[]; viejo: boolean; empresa: (b: Bloque) => string }[] =
    [
      { bloques: hoja.osceara, viejo: true, empresa: () => "Osceara" },
      { bloques: viejos, viejo: true, empresa: () => "Brandformance" },
      {
        bloques: hoja.gastoGlobal,
        viejo: false,
        empresa: (b) => {
          const s = normalizar(b.ingresos[0]?.descripcion ?? "");
          return s.includes("modo") && !s.includes("artear") ? "MODO" : "Artear";
        },
      },
    ];
  const bloquesDeGasto: Bloque[] = [];
  const vivirSoloPorMes = new Map(hoja.vivirSolo.map((b) => [b.mes, b]));
  const dailyPorMes = new Map(hoja.daily.map((b) => [b.mes, b]));
  const freelanceDeHoja = new Map<Mes, { centavos: bigint; etiquetas: string[] }>();

  for (const fuente of fuentes) {
    for (const b of fuente.bloques) {
      bloquesDeGasto.push(b);
      const [sueldo, ...otros] = b.ingresos;
      if (sueldo && b.mes <= hasta) {
        const empresa = fuente.empresa(b);
        const lista = sueldos.get(empresa) ?? [];
        lista.push({
          mes: b.mes,
          centavos: sueldo.centavos,
          etiqueta: sueldo.descripcion,
          origen: sueldo.origen,
        });
        sueldos.set(empresa, lista);
      }
      if (otros.length > 0 && b.mes <= hasta) {
        freelanceDeHoja.set(b.mes, {
          centavos: otros.reduce((s, l) => s + l.centavos, 0n),
          etiquetas: otros.map((l) => `${l.descripcion} ${pesos(l.centavos)}`),
        });
      }

      for (const l of b.lineas) {
        const norm = normalizar(l.descripcion);
        const cuota = cuotaEnTexto(l.descripcion);
        if (!l.enTotal) {
          avisos.push(
            `${l.origen}: «${l.descripcion}» (${pesos(l.centavos)}) queda fuera del total del ` +
              `mes en la hoja${cuota ? "; igual cuenta para armar su plan de cuotas" : "; no lo migro"}.`,
          );
          if (!cuota) continue;
        }
        if (norm.startsWith("vivir solo")) {
          const vs = vivirSoloPorMes.get(b.mes);
          if (!vs) {
            avisos.push(`${l.origen}: «Vivir solo» sin su detalle en la solapa Vivir solo.`);
          } else if (vs.total !== null && vs.total !== l.centavos) {
            diferencia(b.mes, "gasto", vs.total - l.centavos, "Vivir solo distinto de su solapa");
            avisos.push(
              `${l.origen}: Vivir solo dice ${pesos(l.centavos)} y su solapa suma ${pesos(vs.total)}.`,
            );
          }
          continue;
        }
        if (cuota) {
          cuotas.push({
            enTotal: l.enTotal,
            nombre: cuota.nombre,
            numero: cuota.numero,
            de: cuota.de,
            mes: b.mes,
            centavos: l.centavos,
            etiqueta: l.descripcion,
            origen: l.origen,
          });
          continue;
        }
        const clave = alias(norm);
        const esFijo = fuente.viejo ? FIJOS_VIEJOS.has(clave) : l.recurrente;
        if (esFijo) {
          agregarFijo(
            clave,
            { mes: b.mes, centavos: l.centavos, etiqueta: l.descripcion, origen: l.origen },
            false,
          );
          continue;
        }
        agregarUnico(l);
      }
    }
  }

  // 2. Vivir solo: fijos de la casa; lo suelto (verdulería, carnicería, antes de 2025) es Daily.
  for (const b of hoja.vivirSolo) {
    for (const l of b.lineas) {
      const norm = normalizar(l.descripcion);
      if (norm === "fijos daily") {
        if (l.centavos !== 0n && !dailyPorMes.has(b.mes)) {
          avisos.push(
            `${l.origen}: «Fijos Daily» ${pesos(l.centavos)} sin detalle en Daily track.`,
          );
        }
        const d = dailyPorMes.get(b.mes);
        if (d && d.total !== null && d.total !== l.centavos) {
          avisos.push(
            `${l.origen}: «Fijos Daily» dice ${pesos(l.centavos)} y Daily track suma ${pesos(d.total)}.`,
          );
        }
        continue;
      }
      if (l.recurrente) {
        agregarFijo(
          alias(norm),
          { mes: b.mes, centavos: l.centavos, etiqueta: l.descripcion, origen: l.origen },
          true,
        );
      } else {
        agregarDaily(l);
      }
    }
  }

  // 3. Daily track.
  for (const b of hoja.daily) for (const l of b.lineas) agregarDaily(l);

  // 4. Fijos de gasto y sueldos.
  const fijos: FijoACargar[] = [];
  let futuros = 0;
  const armarFijo = (
    clave: string,
    entradas: readonly EntradaFijo[],
    tipo: "gasto" | "ingreso",
    grupo: GrupoDeFijo | null,
    nombre: (etiqueta: string) => string,
    refBase: string,
  ) => {
    const porMes = new Map<Mes, EntradaFijo>();
    for (const e of entradas) {
      if (e.mes > hasta) {
        futuros++;
        continue;
      }
      const ya = porMes.get(e.mes);
      if (ya) {
        avisos.push(
          `${e.origen}: «${e.etiqueta}» aparece dos veces en ${e.mes}; sumo los dos montos.`,
        );
        porMes.set(e.mes, { ...ya, centavos: ya.centavos + e.centavos });
      } else {
        porMes.set(e.mes, e);
      }
    }
    const meses = [...porMes.keys()].sort();
    // Un hueco de más de 3 meses corta el fijo en dos períodos.
    const periodos: Mes[][] = [];
    for (const m of meses) {
      const actual = periodos.at(-1);
      const ultimo = actual?.at(-1);
      if (actual && ultimo && mesesEntre(ultimo, m) <= 3) actual.push(m);
      else periodos.push([m]);
    }
    for (const periodo of periodos) {
      const desde = periodo[0];
      const ultimo = periodo.at(-1);
      if (!desde || !ultimo) continue;
      const montos: MontoDeFijo[] = [];
      let anterior: bigint | null = null;
      for (let m = desde; m <= ultimo; m = sumarMeses(m, 1)) {
        const c = porMes.get(m)?.centavos ?? 0n;
        if (c < 0n) {
          avisos.push(`${porMes.get(m)?.origen}: fijo en negativo; lo tomo como 0.`);
        }
        const monto = c < 0n ? 0n : c;
        if (monto !== anterior) montos.push({ mes: m, monto: dec(monto) });
        anterior = monto;
      }
      if (montos.every((x) => x.monto === "0.00")) continue;
      const etiqueta = porMes.get(ultimo)?.etiqueta ?? clave;
      fijos.push({
        ref: `${refBase}:${desde}`,
        tipo,
        descripcion: nombre(etiqueta),
        grupo,
        desde,
        hasta: ultimo === hasta ? null : ultimo,
        orden: fijos.length,
        montos,
      });
    }
  };

  for (const [clave, f] of fijosGasto) {
    armarFijo(
      clave,
      f.entradas,
      "gasto",
      grupoDeFijo(clave, f.deVivirSolo),
      (etiqueta) => nombreParaMostrar(clave, etiqueta),
      `fijo:${slug(clave)}`,
    );
  }
  for (const [empresa, entradas] of sueldos) {
    armarFijo(
      empresa,
      entradas,
      "ingreso",
      null,
      () => `Sueldo ${empresa}`,
      `sueldo:${slug(empresa)}`,
    );
  }
  if (futuros > 0) {
    avisos.push(
      `${futuros} montos de fijos de meses posteriores a ${hasta} no se migran: son proyecciones ` +
        "de la hoja (los fijos siguen con su último monto).",
    );
  }

  // 5. Planes de cuotas.
  const planes = armarPlanes(cuotas, { avisos, movimientos, refs, bloquesDeGasto, diferencia });

  // 6. Freelance.
  const { clientes, facturas } = armarFacturas(hoja, avisos, freelanceDeHoja);
  const netoPorMes = new Map<Mes, bigint>();
  for (const f of facturas) {
    const m = mesDe(f.fechaCobro);
    const neto = money(f.monto, "ARS").amount - money(f.impuestos, "ARS").amount;
    netoPorMes.set(m, (netoPorMes.get(m) ?? 0n) + neto);
  }
  for (const [m, hojaFreelance] of [...freelanceDeHoja].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const neto = netoPorMes.get(m) ?? 0n;
    const resto = hojaFreelance.centavos - neto;
    if (resto > 0n) {
      movimientos.push({
        ref: refs.siguiente(`ingreso:${m}:freelance-sin-factura`),
        tipo: "ingreso",
        descripcion: "Freelance sin factura",
        fecha: primerDia(m),
        monto: dec(resto),
        reparto: "mio",
        repartoCon: [],
        esDaily: false,
        mesImpacto: m,
        nota:
          `En la hoja: ${hojaFreelance.etiquetas.join(" + ")}. ` +
          `Las facturas del mes dan ${pesos(neto)} neto.`,
      });
    } else if (resto < 0n) {
      diferencia(m, "ingreso", -resto, "las facturas dan más que el freelance de la hoja");
      avisos.push(
        `Freelance ${m}: la hoja cuenta ${pesos(hojaFreelance.centavos)} y las facturas dan ` +
          `${pesos(neto)} neto (${pesos(resto)}).`,
      );
    }
  }

  // 7. Personas y saldos de las cuentas compartidas.
  const personas: PersonaACargar[] = PERSONAS.map((p, i) => ({
    ref: `persona:${p.clave}`,
    nombre: p.nombre,
    cuenta: p.cuenta,
    dailySumaACuenta: p.dailySumaACuenta,
    botonRapido: p.botonRapido,
    orden: i,
  }));
  const pagos: PagoACargar[] = [];
  for (const c of hoja.familia) {
    const p = PERSONAS.find((x) => x.enLaHoja.includes(normalizar(c.persona)));
    if (!p) {
      avisos.push(`${c.origen}: no sé quién es «${c.persona}»; no migro su saldo.`);
      continue;
    }
    if (c.saldo === 0n) continue;
    const items = [...c.deudas, ...c.aFavor].map((i) => `${i.concepto} ${pesos(i.monto)}`);
    pagos.push({
      ref: `saldo-inicial:${p.clave}`,
      personaRef: `persona:${p.clave}`,
      sentido: c.saldo < 0n ? "me_paso" : "le_pase",
      monto: dec(c.saldo < 0n ? -c.saldo : c.saldo),
      fecha: opciones.fechaMigracion,
      nota:
        `Saldo al migrar de la hoja (Gastos familia, mes ${c.mes}): ` +
        `${c.saldo < 0n ? "le debías" : "te debía"} ${pesos(c.saldo < 0n ? -c.saldo : c.saldo)}. ` +
        `${items.join(", ")}.`,
    });
  }

  // 8. Totales de la hoja por mes.
  const grafico = new Map(hoja.grafico.map((r) => [r.mes, r]));
  const totales: TotalDeHoja[] = bloquesDeGasto.map((b) => {
    const g = grafico.get(b.mes);
    const gasto = b.total ?? g?.gasto ?? null;
    return {
      mes: b.mes,
      gasto: gasto === null ? null : dec(gasto),
      gastoOrigen: b.total !== null ? b.totalOrigen : (g?.origen ?? null),
      ingreso:
        b.ingresos.length === 0 ? null : dec(b.ingresos.reduce((s, l) => s + l.centavos, 0n)),
      graficoGasto: g?.gasto == null ? null : dec(g.gasto),
    };
  });

  return {
    personas,
    fijos,
    planes,
    movimientos,
    clientes,
    facturas,
    pagos,
    totales,
    diferencias,
    avisos,
  };
}

function moda(valores: readonly bigint[]): bigint | null {
  const cuentas = new Map<bigint, number>();
  for (const v of valores) cuentas.set(v, (cuentas.get(v) ?? 0) + 1);
  let mejor: bigint | null = null;
  let veces = 0;
  for (const [v, n] of cuentas) {
    if (n >= veces) {
      mejor = v;
      veces = n;
    }
  }
  return mejor;
}

function armarPlanes(
  cuotas: readonly EntradaCuota[],
  ctx: {
    avisos: string[];
    movimientos: MovimientoACargar[];
    refs: Refs;
    bloquesDeGasto: readonly Bloque[];
    diferencia: (mes: Mes, tipo: "gasto" | "ingreso", c: bigint, motivo: string) => void;
  },
): PlanACargar[] {
  const { avisos, movimientos, refs } = ctx;
  const meses = ctx.bloquesDeGasto.map((b) => b.mes).sort();
  const primerDato = meses[0];
  const ultimoDato = meses.at(-1);
  const grupos = new Map<string, EntradaCuota[]>();
  for (const c of cuotas) {
    const primer = sumarMeses(c.mes, -(c.numero - 1));
    const base = `${slug(alias(normalizar(c.nombre)))}:${c.de}:${primer}`;
    let clave = base;
    for (let n = 2; grupos.get(clave)?.some((x) => x.numero === c.numero); n++) {
      clave = `${base}#${n}`;
    }
    const g = grupos.get(clave) ?? [];
    g.push(c);
    grupos.set(clave, g);
  }

  const planes: PlanACargar[] = [];
  for (const [clave, entradas] of grupos) {
    const primera = entradas[0];
    if (!primera) continue;
    const { de } = primera;
    const primerMes = sumarMeses(primera.mes, -(primera.numero - 1));
    const nombre = entradas.at(-1)?.nombre ?? primera.nombre;
    const descripcion = nombreParaMostrar(alias(normalizar(nombre)), nombre);

    if (!esCantidadValida(de)) {
      avisos.push(
        `«${primera.etiqueta}» y siguientes: ${de} cuotas no es una cantidad válida (2, 3, 6, 9, ` +
          "12, 18 o 24); cada cuota va como un único del mes.",
      );
      for (const e of entradas) {
        if (e.centavos <= 0n) continue;
        movimientos.push({
          ref: refs.siguiente(`gasto:${e.mes}:${slug(e.etiqueta)}`),
          tipo: "gasto",
          descripcion: e.etiqueta,
          fecha: primerDia(e.mes),
          monto: dec(e.centavos),
          reparto: "mio",
          repartoCon: [],
          esDaily: false,
          mesImpacto: e.mes,
          nota: null,
        });
      }
      continue;
    }

    const numeros = new Set(entradas.map((e) => e.numero));
    const completo = numeros.size === de;
    const montos = entradas.map((e) => e.centavos);
    const distintos = new Set(montos).size > 1;
    let total: bigint;
    let nota: string | null = null;
    if (completo) {
      total = montos.reduce((s, x) => s + x, 0n);
    } else {
      const m = moda(montos.filter((x) => x > 0n));
      total = (m ?? 0n) * BigInt(de);
    }
    if (total <= 0n) {
      avisos.push(`«${primera.etiqueta}»: plan de cuotas sin montos; no lo migro.`);
      continue;
    }
    // Cuotas que deberían estar en la hoja (dentro del rango que hay) y no están.
    const faltan: number[] = [];
    for (let k = 1; k <= de; k++) {
      const m = sumarMeses(primerMes, k - 1);
      const enRango = primerDato && ultimoDato && m >= primerDato && m <= ultimoDato;
      if (enRango && !numeros.has(k)) faltan.push(k);
    }
    const detalle = entradas
      .slice()
      .sort((a, b) => a.numero - b.numero)
      .map((e) => `${e.numero}/${de} ${pesos(e.centavos)}`)
      .join(", ");
    if (faltan.length > 0) {
      avisos.push(
        `Cuotas «${descripcion}» (${de}, la 1 en ${primerMes}): en la hoja faltan las cuotas ` +
          `${faltan.join(", ")}; el motor las cuenta igual. Hoja: ${detalle}.`,
      );
    }
    if (distintos) {
      nota = `En la hoja las cuotas no eran parejas: ${detalle}.`;
      avisos.push(
        `Cuotas «${descripcion}» (${de}, la 1 en ${primerMes}): montos distintos en la hoja ` +
          `(${detalle}); el plan va por ${pesos(total)} en cuotas iguales.`,
      );
    } else if (!completo) {
      nota = `Total estimado: ${de} cuotas de ${pesos(total / BigInt(de))}.`;
    }
    // Lo que el motor pone cada mes contra lo que tenía la hoja.
    const plan = planDeCuotas({ total: fromMinor(total, "ARS"), cantidad: de, primera: primerMes });
    const meses = new Set([...plan.cuotas.map((c) => c.mes), ...entradas.map((e) => e.mes)]);
    for (const m of meses) {
      if (!primerDato || !ultimoDato || m < primerDato || m > ultimoDato) continue;
      const motor = cuotaDelMes(plan, m)?.monto.amount ?? 0n;
      const enHoja = entradas
        .filter((e) => e.mes === m && e.enTotal)
        .reduce((s, e) => s + e.centavos, 0n);
      ctx.diferencia(m, "gasto", motor - enHoja, `cuotas de «${descripcion}» (${de})`);
    }
    planes.push({
      ref: `cuotas:${clave}`,
      descripcion,
      fechaCompra: primerDia(sumarMeses(primerMes, -1)),
      total: dec(total),
      cantidad: de,
      primerMes,
      nota,
    });
  }
  return planes;
}

/** Cómo nombra la hoja a cada cliente en la fila de freelance ("Freelance TM + Brnd + LJYC"). */
const CLIENTE_EN_ETIQUETA: Readonly<Record<string, readonly string[]>> = {
  tiendamia: ["tm"],
  brand: ["brand", "brnd"],
  panalera: ["pan"],
  kiran: ["kiran"],
};

function nombradoEn(cliente: string, etiquetas: readonly string[]): boolean {
  const clave = alias(normalizar(cliente));
  const tokens = CLIENTE_EN_ETIQUETA[clave] ?? [clave.split(" ")[0] ?? clave];
  const palabras = new Set(etiquetas.flatMap((e) => normalizar(e).split(" ")));
  return tokens.some((t) => palabras.has(t));
}

function armarFacturas(
  hoja: Hoja,
  avisos: string[],
  freelanceDeHoja: ReadonlyMap<Mes, { etiquetas: readonly string[] }>,
): { clientes: ClienteACargar[]; facturas: FacturaACargar[] } {
  const corte = hoja.freelance.facturas.map((f) => f.mesCobro).sort()[0];
  const deM = hoja.facturasM.facturas.filter((f) => {
    if (corte && f.mesCobro >= corte) {
      avisos.push(
        `${f.origen}: ${f.cliente} ${pesos(f.monto)} cobrada en ${f.mesCobro}, que ya está en ` +
          "la solapa Freelance; tomo la de Freelance.",
      );
      return false;
    }
    return true;
  });
  const deFreelance = hoja.freelance.facturas.filter((f) => {
    const repetida = deM.find(
      (m) =>
        alias(normalizar(m.cliente)) === alias(normalizar(f.cliente)) &&
        m.monto === f.monto &&
        mesesEntre(m.mesCobro, f.mesCobro) <= 1,
    );
    if (repetida) {
      avisos.push(
        `${f.origen}: ${f.cliente} ${pesos(f.monto)} (${f.mesCobro}) ya está en ${repetida.origen} ` +
          `(${repetida.mesCobro}); la cargo una sola vez, como la de M.`,
      );
    }
    return !repetida;
  });

  const todas = [...deM, ...deFreelance]
    .map((f, i) => ({ f, i, fecha: f.fecha ?? primerDia(f.mesCobro) }))
    .sort((a, b) => (a.fecha === b.fecha ? a.i - b.i : a.fecha < b.fecha ? -1 : 1));

  const clientes = new Map<string, { nombres: string[] }>();
  const nombreCliente = (f: FacturaDeHoja) => {
    const clave = alias(normalizar(f.cliente));
    const c = clientes.get(clave) ?? { nombres: [] };
    c.nombres.push(f.cliente);
    clientes.set(clave, c);
    return clave;
  };

  const refs = new Refs();
  const facturas: FacturaACargar[] = todas.map(({ f, fecha }, i) => {
    const clave = nombreCliente(f);
    // El mes de cobro: el de la factura o el siguiente, el primero cuya fila de freelance la
    // nombra; si ninguna la nombra, el del grupo en la hoja.
    const mf = mesDe(fecha);
    const nombrado = [mf, sumarMeses(mf, 1)].find((m) =>
      nombradoEn(f.cliente, freelanceDeHoja.get(m)?.etiquetas ?? []),
    );
    const mesCobro = f.fecha === null ? f.mesCobro : (nombrado ?? f.mesCobro);
    const fechaCobro = mesCobro === mf ? fecha : primerDia(mesCobro);
    return {
      ref: refs.siguiente(`factura:${f.mesCobro}:${slug(clave)}`),
      clienteRef: `cliente:${slug(clave)}`,
      numero: i + 1,
      fecha,
      fechaCobro,
      monto: dec(f.monto),
      impuestos: dec(f.impuesto),
    };
  });

  const listaClientes: ClienteACargar[] = [...clientes].map(([clave, c]) => {
    const distintos = [...new Set(c.nombres)];
    if (distintos.length > 1) {
      avisos.push(`Clientes «${distintos.join("», «")}»: los tomo como uno solo.`);
    }
    return {
      ref: `cliente:${slug(clave)}`,
      nombre: nombreParaMostrar(clave, distintos[0] ?? clave),
    };
  });
  return { clientes: listaClientes, facturas };
}
