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
import {
  convert,
  divRound,
  fromMinor,
  invertRatio,
  money,
  parseRatio,
  toDecimalString,
} from "../../src/domain/money";
import { type Reparto, repartir, YO } from "../../src/domain/reparto";
import {
  alias,
  COMPARTIDO,
  CORRECCIONES_SUELDO_MODO,
  type CompartidoDeLaHoja,
  type CorreccionDeSueldo,
  EXTRAS_DE_FIJO,
  type ExtraDeFijo,
  FIJOS_VIEJOS,
  type GrupoDeFijo,
  grupoDeFijo,
  nombreParaMostrar,
  PAGOS_EN_PARTES,
  PERSONAS,
  type RepartoDeLaHoja,
} from "./catalogo";
import type { FacturaDeArca } from "./formatos/arca";
import type { Bloque, Linea } from "./formatos/bloques";
import type { CuentaDeHoja } from "./formatos/familia";
import type { Facturacion } from "./formatos/freelance";
import type { ResumenDelMes } from "./formatos/viejos";
import { cuotaEnTexto, normalizar, numeroDeMes, slug } from "./texto";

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
  /**
   * Las facturas emitidas, de ARCA. Si están, son las que se cargan (con su número, tipo y moneda reales) y la
   * hoja aporta el cliente como lo conocés, el mes de cobro, el IIBB y el dólar al que contaste las E.
   */
  readonly arca: readonly FacturaDeArca[];
  /** Avisos de la lectura de cada solapa. */
  readonly avisos: readonly string[];
}

export interface OpcionesDeArmado {
  /** Último mes "real" (el actual): los fijos de meses posteriores son proyecciones y no se migran. */
  readonly hasta: Mes;
  /** Fecha del saldo inicial de las cuentas compartidas. */
  readonly fechaMigracion: string;
  /** Los meses en que un fijo trae un gasto extra adentro; por defecto, los del catálogo. */
  readonly extrasDeFijo?: readonly ExtraDeFijo[];
  /** Datos del sueldo de MODO que no están en la hoja; por defecto, los del catálogo. */
  readonly correccionesDeSueldo?: Readonly<Record<string, CorreccionDeSueldo>>;
  /** Lo compartido que arma lo que queda por saldar en Gastos familia; por defecto, el del catálogo. */
  readonly compartido?: CompartidoDeLaHoja;
}

/** Quién pagó (ref de persona; null o ausente, vos) y de quién es cada parte. Ausente: todo tuyo. */
export interface ConRepartoACargar {
  readonly pagadoPor?: string | null;
  readonly reparto?: TipoDeReparto;
  /** Refs de personas. */
  readonly repartoCon?: readonly string[];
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

export interface FijoACargar extends ConRepartoACargar {
  readonly ref: string;
  readonly tipo: "gasto" | "ingreso";
  readonly descripcion: string;
  readonly grupo: GrupoDeFijo | null;
  readonly desde: Mes;
  readonly hasta: Mes | null;
  readonly orden: number;
  /** Los meses del año en que cae (el SAC de julio: [7]); null, todos. */
  readonly meses: readonly number[] | null;
  /** El día del mes en que se cobra o se paga, si se sabe. */
  readonly diaPago: number | null;
  /** Un monto cada vez que cambia: rige desde su mes hasta el próximo. */
  readonly montos: readonly MontoDeFijo[];
}

export interface PlanACargar extends ConRepartoACargar {
  readonly ref: string;
  /** El medio, si la migración lo sabe; sin él, la carga no toca el que se eligió en la app. */
  readonly medioId?: string;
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
  /** Ref de la persona que lo pagó; null o ausente, vos. */
  readonly pagadoPor?: string | null;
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
  readonly tipo: "C" | "E";
  readonly numero: number;
  readonly fecha: string;
  readonly fechaCobro: string;
  /** En la moneda de la factura (pesos la C, dólares la E), igual que `impuestos`. */
  readonly monto: string;
  readonly moneda: "ARS" | "USD";
  readonly impuestos: string;
  /** Solo E: el dólar al que la cobraste (el que usaba la hoja para contarla en pesos). */
  readonly tipoCambio: string | null;
  readonly descripcion: string | null;
  /** A quién se le facturó, según ARCA. */
  readonly razonSocial: string | null;
  readonly cuit: string | null;
}

/** El cobro neto de una factura en pesos, como lo cuenta la app; null si es una E que quedó en dólares. */
export function netoEnPesos(f: {
  monto: string;
  impuestos: string;
  moneda: string;
  tipoCambio: string | null;
}): bigint | null {
  if (f.moneda === "ARS") return money(f.monto, "ARS").amount - money(f.impuestos, "ARS").amount;
  if (!f.tipoCambio) return null;
  const neto = money(f.monto, "USD").amount - money(f.impuestos, "USD").amount;
  return convert(fromMinor(neto, "USD"), "ARS", parseRatio(f.tipoCambio)).amount;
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
    if (l.centavos < 0n) {
      // Un monto en negativo eran ajustes de cuentas, no plata que entró: no es ingreso ni gasto. Un movimiento
      // no puede restar, así que el gasto de ese mes queda más alto que en la hoja.
      diferencia(l.mes, "gasto", -l.centavos, `«${l.descripcion}» en negativo no se migra`);
      avisos.push(
        `${l.origen}: «${l.descripcion}» está en negativo (${pesos(l.centavos)}); era un ajuste, no un ` +
          "ingreso: no lo migro y el gasto de ese mes queda más alto que en la hoja.",
      );
      return;
    }
    movimientos.push({
      ref: refs.siguiente(`gasto:${l.mes}:${slug(l.descripcion)}`),
      tipo: "gasto",
      descripcion: l.descripcion,
      fecha: primerDia(l.mes),
      monto: dec(l.centavos),
      reparto: "mio",
      repartoCon: [],
      esDaily: false,
      mesImpacto: l.mes,
      nota,
    });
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
        const correccion =
          empresa === "MODO"
            ? (opciones.correccionesDeSueldo ?? CORRECCIONES_SUELDO_MODO)[b.mes]
            : undefined;
        let partes = empresa === "MODO" ? partesDelSueldo(sueldo) : null;
        if (!partes && correccion?.sac !== undefined && correccion.sac < sueldo.centavos) {
          partes = {
            sueldo: sueldo.centavos - correccion.sac,
            saldoApp: 0n,
            sac: correccion.sac,
            bono: 0n,
          };
          avisos.push(
            `${sueldo.origen}: «${sueldo.descripcion}» ${pesos(sueldo.centavos)} no tiene fórmula; se separa ` +
              `con un dato que no está en la hoja: ${correccion.motivo}. Sueldo ${pesos(partes.sueldo)}.`,
          );
        } else if (
          empresa === "MODO" &&
          !partes &&
          /\b(sac|bono)\b/.test(normalizar(sueldo.descripcion))
        ) {
          avisos.push(
            `${sueldo.origen}: «${sueldo.descripcion}» ${pesos(sueldo.centavos)} no tiene fórmula; no se ` +
              "puede separar y queda todo en el sueldo.",
          );
        }
        const agregar = (clave: string, centavos: bigint) => {
          const lista = sueldos.get(clave) ?? [];
          lista.push({ mes: b.mes, centavos, etiqueta: sueldo.descripcion, origen: sueldo.origen });
          sueldos.set(clave, lista);
        };
        agregar(empresa, partes?.sueldo ?? sueldo.centavos);
        if (partes?.saldoApp) agregar(SALDO_APP_MODO, partes.saldoApp);
        const sacDelMes = SAC_MODO.find((s) => s.mes === Number(b.mes.slice(5, 7)));
        if (partes?.sac && sacDelMes) {
          agregar(sacDelMes.clave, partes.sac);
        } else if (partes?.sac) {
          // El fijo del SAC solo corre en julio y diciembre: fuera de esos meses va suelto, para no perderlo.
          movimientos.push({
            ref: refs.siguiente(`ingreso:${b.mes}:sac-modo`),
            tipo: "ingreso",
            descripcion: "SAC MODO",
            fecha: primerDia(b.mes),
            monto: dec(partes.sac),
            reparto: "mio",
            repartoCon: [],
            esDaily: false,
            mesImpacto: b.mes,
            nota: `En la hoja, dentro de «${sueldo.descripcion}» (${sueldo.origen}).`,
          });
          avisos.push(
            `${sueldo.origen}: SAC en ${b.mes}, fuera de julio y diciembre; va como ingreso suelto.`,
          );
        }
        if (partes?.bono) {
          movimientos.push({
            ref: refs.siguiente(`ingreso:${b.mes}:bono-modo`),
            tipo: "ingreso",
            descripcion: "Bono MODO",
            fecha: correccion?.fechaDelBono ?? primerDia(b.mes),
            monto: dec(partes.bono),
            reparto: "mio",
            repartoCon: [],
            esDaily: false,
            mesImpacto: b.mes,
            nota: `En la hoja, dentro de «${sueldo.descripcion}» (${sueldo.origen}).`,
          });
          if (correccion?.fechaDelBono) {
            avisos.push(
              `${sueldo.origen}: Bono MODO con fecha ${correccion.fechaDelBono}: ${correccion.motivo}.`,
            );
          }
        }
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
        const clave = alias(norm);
        const extra = (opciones.extrasDeFijo ?? EXTRAS_DE_FIJO).find(
          (e) => e.clave === clave && e.mes === b.mes && l.centavos > e.centavos,
        );
        agregarFijo(
          clave,
          {
            mes: b.mes,
            centavos: extra?.centavos ?? l.centavos,
            etiqueta: l.descripcion,
            origen: l.origen,
          },
          true,
        );
        if (extra) {
          const resto = l.centavos - extra.centavos;
          movimientos.push({
            ref: refs.siguiente(`gasto:${b.mes}:${slug(extra.descripcion)}`),
            tipo: "gasto",
            descripcion: extra.descripcion,
            fecha: primerDia(b.mes),
            monto: dec(resto),
            reparto: "mio",
            repartoCon: [],
            esDaily: false,
            mesImpacto: b.mes,
            nota: extra.nota,
          });
          avisos.push(
            `${l.origen}: «${l.descripcion}» ${pesos(l.centavos)} trae la renovación adentro: el fijo queda en ` +
              `${pesos(extra.centavos)} y ${pesos(resto)} van como «${extra.descripcion}».`,
          );
        }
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
    extra: { meses?: readonly number[]; diaPago?: number | null } = {},
  ) => {
    const mesesDelAño = extra.meses ?? null;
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
    const cae = (m: Mes) => mesesDelAño === null || mesesDelAño.includes(Number(m.slice(5, 7)));
    // Un hueco de más de 3 meses corta el fijo en dos períodos (no en uno que cae solo algunos meses).
    const periodos: Mes[][] = [];
    for (const m of meses) {
      const actual = periodos.at(-1);
      const ultimo = actual?.at(-1);
      if (actual && ultimo && (mesesDelAño !== null || mesesEntre(ultimo, m) <= 3)) actual.push(m);
      else periodos.push([m]);
    }
    for (const periodo of periodos) {
      const desde = periodo[0];
      const ultimo = periodo.at(-1);
      if (!desde || !ultimo) continue;
      const montos: MontoDeFijo[] = [];
      let anterior: bigint | null = null;
      for (let m = desde; m <= ultimo; m = sumarMeses(m, 1)) {
        if (!cae(m)) continue;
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
        hasta: ultimo === hasta || mesesDelAño !== null ? null : ultimo,
        orden: fijos.length,
        meses: mesesDelAño,
        diaPago: extra.diaPago ?? null,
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
    if (empresa === SALDO_APP_MODO) {
      armarFijo(
        empresa,
        entradas,
        "ingreso",
        null,
        () => "Saldo app MODO",
        "ingreso:saldo-app-modo",
      );
    } else if (SAC_MODO.some((s) => s.clave === empresa)) {
      const sac = SAC_MODO.find((s) => s.clave === empresa);
      armarFijo(empresa, entradas, "ingreso", null, () => "SAC MODO", `ingreso:${slug(empresa)}`, {
        meses: [sac?.mes ?? 12],
        diaPago: sac?.dia ?? null,
      });
    } else {
      armarFijo(
        empresa,
        entradas,
        "ingreso",
        null,
        () => `Sueldo ${empresa}`,
        `sueldo:${slug(empresa)}`,
      );
    }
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
  const { clientes, facturas } = armarFacturas(hoja, avisos, freelanceDeHoja, diferencia);
  const netoPorMes = new Map<Mes, bigint>();
  // Redondeo tolerado: un peso, más diez si el mes tiene una E con IIBB (medio centavo de dólar, en pesos).
  const tolerancia = new Map<Mes, bigint>();
  for (const f of facturas) {
    const m = mesDe(f.fechaCobro);
    netoPorMes.set(m, (netoPorMes.get(m) ?? 0n) + (netoEnPesos(f) ?? 0n));
    const conIibbEnUsd = f.moneda === "USD" && f.impuestos !== "0.00";
    tolerancia.set(m, (tolerancia.get(m) ?? 100n) + (conIibbEnUsd ? 1000n : 0n));
  }
  // También los meses con facturas y sin freelance en la hoja (una factura que la hoja no tenía).
  const mesesDeFreelance = [...new Set([...freelanceDeHoja.keys(), ...netoPorMes.keys()])].sort();
  for (const m of mesesDeFreelance) {
    const hojaFreelance = freelanceDeHoja.get(m) ?? { centavos: 0n, etiquetas: [] };
    const neto = netoPorMes.get(m) ?? 0n;
    const resto = hojaFreelance.centavos - neto;
    const tol = tolerancia.get(m) ?? 100n;
    if (resto !== 0n && resto > -tol && resto < tol) {
      // Centavos del IIBB (pasado a dólares en una E, o con la tasa del mes): no es plata sin factura.
      diferencia(m, "ingreso", -resto, "centavos de redondeo del IIBB");
    } else if (resto > 0n) {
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

  // 6b. Lo compartido que arma lo que queda por saldar en Gastos familia.
  const saldosCompartidos = armarCompartido(opciones.compartido ?? COMPARTIDO, {
    fijos,
    planes,
    movimientos,
    avisos,
    diferencia,
  });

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
    const teDebe = c.saldo > 0n;
    const monto = teDebe ? c.saldo : -c.saldo;
    const fecha = fechaDeSaldar(c.mes, opciones.fechaMigracion);
    if (!fecha) {
      avisos.push(
        `${c.origen}: «${c.mes}» no es un mes; no migro lo que queda por saldar con ${p.nombre}.`,
      );
      continue;
    }
    // La hoja anota lo que queda por saldar y en qué mes: el pago que lo salda, en ese mes y en su sentido.
    pagos.push({
      ref: `saldo-inicial:${p.clave}`,
      personaRef: `persona:${p.clave}`,
      sentido: teDebe ? "me_paso" : "le_pase",
      monto: dec(monto),
      fecha,
      nota:
        `Lo que quedaba por saldar en la hoja (Gastos familia, ${c.mes}): ` +
        `${teDebe ? `${p.nombre} te debe` : `le debés a ${p.nombre}`} ${pesos(monto)}. ${items.join(", ")}.`,
    });
    // Lo compartido cargado tiene que dar, en el mes a saldar, lo mismo que la hoja; lo de antes ya se saldó.
    const aSaldar = mesDe(fecha);
    const porMes = saldosCompartidos.get(p.clave) ?? new Map<Mes, bigint>();
    const enElMes = porMes.get(aSaldar) ?? 0n;
    if (enElMes !== c.saldo) {
      avisos.push(
        `${c.origen}: lo compartido con ${p.nombre} en ${aSaldar} da ${pesos(enElMes)} y la hoja dice ` +
          `${pesos(c.saldo)}; el pago que lo salda va por lo de la hoja y la cuenta no queda en cero.`,
      );
    }
    const antes = [...porMes].filter(([m]) => m < aSaldar).reduce((s, [, v]) => s + v, 0n);
    if (antes !== 0n) {
      pagos.push({
        ref: `saldado-antes:${p.clave}`,
        personaRef: `persona:${p.clave}`,
        sentido: antes > 0n ? "me_paso" : "le_pase",
        monto: dec(antes > 0n ? antes : -antes),
        fecha: opciones.fechaMigracion,
        nota:
          `Lo compartido con ${p.nombre} hasta ${sumarMeses(aSaldar, -1)} (las cuotas y fijos que ya ` +
          `corrían), que ya estaba saldado al migrar: la cuenta queda debiendo solo lo de ${c.mes}.`,
      });
    }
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

/**
 * Aplica lo compartido del catálogo: marca los planes de la hoja que eran compartidos, suma los que la hoja no
 * tenía, pasa los fijos que paga otra persona a uno nuevo desde su mes y agrega los gastos sueltos. Devuelve, por
 * persona y mes, lo que te debe (+) o le debés (−) por todo eso, con el motor de repartos.
 */
function armarCompartido(
  compartido: CompartidoDeLaHoja,
  ctx: {
    fijos: FijoACargar[];
    planes: PlanACargar[];
    movimientos: MovimientoACargar[];
    avisos: string[];
    diferencia: (mes: Mes, tipo: "gasto" | "ingreso", c: bigint, motivo: string) => void;
  },
): Map<string, Map<Mes, bigint>> {
  const saldos = new Map<string, Map<Mes, bigint>>();
  const sumar = (clave: string, mes: Mes, c: bigint) => {
    const m = saldos.get(clave) ?? new Map<Mes, bigint>();
    m.set(mes, (m.get(mes) ?? 0n) + c);
    saldos.set(clave, m);
  };
  const motor = (r: RepartoDeLaHoja): Reparto =>
    r.reparto === "mio"
      ? { tipo: "mio" }
      : r.reparto === "otro"
        ? { tipo: "otro", de: r.con[0] ?? "" }
        : r.reparto === "varios"
          ? { tipo: "varios", con: r.con }
          : r.con[0] === undefined
            ? { tipo: "mitad" }
            : { tipo: "mitad", con: r.con[0] };
  /** Cuenta un gasto de `total` en `mes` y devuelve tu parte. */
  const contar = (total: bigint, mes: Mes, r: RepartoDeLaHoja): bigint => {
    const pagador = r.pagadoPor ?? YO;
    const partes = repartir(fromMinor(total, "ARS"), pagador, motor(r));
    const tuya = partes.find((p) => p.persona === YO)?.monto.amount ?? 0n;
    if (pagador === YO) {
      for (const p of partes) if (p.persona !== YO) sumar(p.persona, mes, p.monto.amount);
    } else {
      sumar(pagador, mes, -tuya);
    }
    return tuya;
  };
  const conReparto = (r: RepartoDeLaHoja): Required<ConRepartoACargar> => ({
    pagadoPor: r.pagadoPor === null ? null : `persona:${r.pagadoPor}`,
    reparto: r.reparto,
    repartoCon: r.con.map((c) => `persona:${c}`),
  });
  const cuotas = (total: bigint, cantidad: number, primerMes: Mes) =>
    planDeCuotas({ total: fromMinor(total, "ARS"), cantidad, primera: primerMes }).cuotas;

  for (const c of compartido.planes) {
    const i = ctx.planes.findIndex(
      (p) => normalizar(p.descripcion) === c.descripcion && p.primerMes === c.primerMes,
    );
    const plan = ctx.planes[i];
    if (!plan) {
      ctx.avisos.push(`Lo compartido: no encontré el plan «${c.descripcion}» de ${c.primerMes}.`);
      continue;
    }
    const total =
      c.cuota === undefined ? money(plan.total, "ARS").amount : c.cuota * BigInt(plan.cantidad);
    ctx.planes[i] = { ...plan, ...conReparto(c), total: dec(total) };
    for (const q of cuotas(total, plan.cantidad, plan.primerMes)) contar(q.monto.amount, q.mes, c);
  }

  for (const c of compartido.planesNuevos) {
    const total = c.cuota * BigInt(c.cantidad);
    ctx.planes.push({
      ref: `compartido:${slug(c.descripcion)}:${c.primerMes}`,
      descripcion: c.descripcion,
      fechaCompra: primerDia(sumarMeses(c.primerMes, -1)),
      total: dec(total),
      cantidad: c.cantidad,
      primerMes: c.primerMes,
      nota: "De Gastos familia: la hoja tenía la cuota del mes a saldar.",
      ...conReparto(c),
      ...(c.medioId ? { medioId: c.medioId } : {}),
    });
    for (const q of cuotas(total, c.cantidad, c.primerMes)) {
      const tuya = contar(q.monto.amount, q.mes, c);
      ctx.diferencia(q.mes, "gasto", tuya, `tu parte de «${c.descripcion}» no estaba en la hoja`);
    }
  }

  for (const c of compartido.fijos) {
    const i = ctx.fijos.findIndex(
      (f) => f.tipo === "gasto" && normalizar(f.descripcion) === c.descripcion && f.hasta === null,
    );
    const fijo = ctx.fijos[i];
    if (!fijo) {
      ctx.avisos.push(`Lo compartido: no encontré el fijo «${c.descripcion}» vigente.`);
      continue;
    }
    const antes = fijo.montos.filter((m) => m.mes < c.desde).at(-1);
    ctx.fijos[i] = {
      ...fijo,
      hasta: sumarMeses(c.desde, -1),
      montos: fijo.montos.filter((m) => m.mes < c.desde),
    };
    ctx.fijos.push({
      ...fijo,
      ...conReparto(c),
      ref: `compartido:${slug(c.descripcion)}:${c.desde}`,
      desde: c.desde,
      hasta: null,
      montos: [{ mes: c.desde, monto: dec(c.monto) }],
    });
    // Un año de cuenta alcanza para el mes a saldar y los anteriores; lo que sigue lo proyecta la app.
    const enHoja = antes === undefined ? 0n : money(antes.monto, "ARS").amount;
    for (let m = c.desde; m < sumarMeses(c.desde, 12); m = sumarMeses(m, 1)) {
      const tuya = contar(c.monto, m, c);
      ctx.diferencia(
        m,
        "gasto",
        tuya - enHoja,
        `«${fijo.descripcion}» desde ${c.desde} es ${pesos(c.monto)}`,
      );
    }
  }

  for (const c of compartido.movimientos) {
    ctx.movimientos.push({
      ref: `compartido:${c.mes}:${slug(c.descripcion)}`,
      tipo: "gasto",
      descripcion: c.descripcion,
      fecha: primerDia(c.mes),
      monto: dec(c.monto),
      ...conReparto(c),
      reparto: c.reparto,
      repartoCon: c.con.map((x) => `persona:${x}`),
      esDaily: false,
      mesImpacto: c.mes,
      nota: "De Gastos familia: lo que quedaba por saldar.",
    });
    const tuya = contar(c.monto, c.mes, c);
    ctx.diferencia(c.mes, "gasto", tuya, `tu parte de «${c.descripcion}» no estaba en la hoja`);
  }
  return saldos;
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

    const enPartes = PAGOS_EN_PARTES.has(alias(normalizar(nombre)));
    if (enPartes || !esCantidadValida(de)) {
      avisos.push(
        enPartes
          ? `«${primera.etiqueta}» y siguientes no son cuotas sino pagos en efectivo en meses distintos; ` +
              "cada pago va como un gasto del mes con su monto."
          : `«${primera.etiqueta}» y siguientes: ${de} cuotas no es una cantidad válida (2, 3, 6, 9, ` +
              "12, 18 o 24); cada cuota va como un único del mes.",
      );
      for (const e of entradas) {
        if (e.centavos <= 0n) continue;
        movimientos.push({
          ref: refs.siguiente(`gasto:${e.mes}:${slug(e.etiqueta)}`),
          tipo: "gasto",
          descripcion: enPartes ? `${descripcion} (pago ${e.numero} de ${de})` : e.etiqueta,
          fecha: primerDia(e.mes),
          monto: dec(e.centavos),
          reparto: "mio",
          repartoCon: [],
          esDaily: false,
          mesImpacto: e.mes,
          nota: enPartes ? "En la hoja figuraba como cuotas; fue un pago en efectivo." : null,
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

const SALDO_APP_MODO = "saldo app MODO";
/** El SAC se cobra el 1 de julio y el 18 de diciembre: un fijo por cada uno, con su día. */
const SAC_MODO = [
  { clave: "sac modo julio", mes: 7, dia: 1 },
  { clave: "sac modo diciembre", mes: 12, dia: 18 },
] as const;

/**
 * El sueldo de MODO que en la hoja es una suma escrita a mano (`=3027058+270000+1630552`): el primer término es
 * el sueldo; si la etiqueta dice «SAC» o «Bono», el último es eso; lo del medio, el saldo de la app. Null si la
 * celda no es una suma de números.
 */
export function partesDelSueldo(l: {
  descripcion: string;
  formula?: string;
}): { sueldo: bigint; saldoApp: bigint; sac: bigint; bono: bigint } | null {
  const f = (l.formula ?? "").replace(/\s/g, "");
  if (!/^=\d+(\.\d+)?(\+\d+(\.\d+)?)+$/.test(f)) return null;
  const terminos = f
    .slice(1)
    .split("+")
    .map((t) => money(t, "ARS").amount);
  const [sueldo = 0n, ...resto] = terminos;
  const etiqueta = normalizar(l.descripcion);
  const sac = /\bsac\b/.test(etiqueta);
  const bono = !sac && /\bbono\b/.test(etiqueta);
  const ultimo = sac || bono ? (resto.pop() ?? 0n) : 0n;
  return {
    sueldo,
    saldoApp: resto.reduce((s, t) => s + t, 0n),
    sac: sac ? ultimo : 0n,
    bono: bono ? ultimo : 0n,
  };
}

/** El primer día del próximo mes con ese nombre, desde el de la migración ("Enero" en diciembre 2026 → 2027-01-01). */
export function fechaDeSaldar(nombreDelMes: string, fechaMigracion: string): string | null {
  const n = numeroDeMes(nombreDelMes);
  if (n === null) return null;
  const desde = mesDe(fechaMigracion);
  let m = `${desde.slice(0, 4)}-${String(n).padStart(2, "0")}` as Mes;
  if (m < desde) m = sumarMeses(m, 12);
  return primerDia(m);
}

/** Una factura como la cuenta la hoja (M o Freelance), con su cliente y su mes de cobro ya resueltos. */
interface FacturaDeLaHoja {
  readonly clave: string;
  readonly nombre: string;
  readonly fecha: string;
  readonly mesCobro: Mes;
  readonly monto: bigint;
  readonly impuesto: bigint;
  readonly origen: string;
}

const dias = (a: string, b: string): number => Math.abs(Date.parse(a) - Date.parse(b)) / 864e5;

/** Una cotización como texto para `numeric(20, 6)`: 973 → "973", 1032.5 → "1032.5". */
function cotizacion(pesos: bigint, dolares: bigint): string {
  const x = divRound(pesos * 1_000_000n, dolares);
  const ent = x / 1_000_000n;
  const dec6 = (x % 1_000_000n).toString().padStart(6, "0").replace(/0+$/, "");
  return dec6 ? `${ent}.${dec6}` : `${ent}`;
}

function armarFacturas(
  hoja: Hoja,
  avisos: string[],
  freelanceDeHoja: ReadonlyMap<Mes, { etiquetas: readonly string[] }>,
  diferencia: (mes: Mes, tipo: "gasto" | "ingreso", c: bigint, motivo: string) => void,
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

  // Cada factura de la hoja con su mes de cobro: el de la factura o el siguiente, el primero cuya fila de
  // freelance nombra al cliente; si ninguna la nombra, el del grupo en la hoja.
  const deLaHoja: FacturaDeLaHoja[] = [...deM, ...deFreelance]
    .map((f, i) => ({ f, i, fecha: f.fecha ?? primerDia(f.mesCobro) }))
    .sort((a, b) => (a.fecha === b.fecha ? a.i - b.i : a.fecha < b.fecha ? -1 : 1))
    .map(({ f, fecha }) => {
      const mf = mesDe(fecha);
      const nombrado = [mf, sumarMeses(mf, 1)].find((m) =>
        nombradoEn(f.cliente, freelanceDeHoja.get(m)?.etiquetas ?? []),
      );
      return {
        clave: alias(normalizar(f.cliente)),
        nombre: f.cliente,
        fecha,
        mesCobro: f.fecha === null ? f.mesCobro : (nombrado ?? f.mesCobro),
        monto: f.monto,
        impuesto: f.impuesto,
        origen: f.origen,
      };
    });

  const nombres = new Map<string, string[]>();
  const usarCliente = (clave: string, nombre: string): string => {
    const lista = nombres.get(clave) ?? [];
    lista.push(nombre);
    nombres.set(clave, lista);
    return `cliente:${slug(clave)}`;
  };

  let facturas: FacturaACargar[];
  if (hoja.arca.length === 0) {
    const refs = new Refs();
    facturas = deLaHoja.map((h, i) => ({
      ref: refs.siguiente(`factura:${h.mesCobro}:${slug(h.clave)}`),
      clienteRef: usarCliente(h.clave, h.nombre),
      tipo: "C",
      numero: i + 1,
      fecha: h.fecha,
      fechaCobro: h.mesCobro === mesDe(h.fecha) ? h.fecha : primerDia(h.mesCobro),
      monto: dec(h.monto),
      moneda: "ARS",
      impuestos: dec(h.impuesto),
      tipoCambio: null,
      descripcion: null,
      razonSocial: null,
      cuit: null,
    }));
  } else {
    facturas = conArca(hoja.arca, deLaHoja, { avisos, diferencia, usarCliente });
  }

  const clientes: ClienteACargar[] = [...nombres].map(([clave, lista]) => {
    const distintos = [...new Set(lista)];
    if (distintos.length > 1) {
      avisos.push(`Clientes «${distintos.join("», «")}»: los tomo como uno solo.`);
    }
    return {
      ref: `cliente:${slug(clave)}`,
      nombre: nombreParaMostrar(clave, distintos[0] ?? clave),
    };
  });
  return { clientes, facturas };
}

/**
 * Las facturas de ARCA, emparejadas con las de la hoja. Las C, por monto exacto y en orden de fecha (dos de
 * $ 900.000 de un mismo cliente no se cruzan); las E, con lo que queda de la hoja, por fecha. De la hoja salen
 * el cliente (el alias), el mes de cobro, el IIBB y, en las E, el dólar al que la contaste en pesos.
 */
function conArca(
  arca: readonly FacturaDeArca[],
  deLaHoja: readonly FacturaDeLaHoja[],
  ctx: {
    avisos: string[];
    diferencia: (mes: Mes, tipo: "gasto" | "ingreso", c: bigint, motivo: string) => void;
    usarCliente: (clave: string, nombre: string) => string;
  },
): FacturaACargar[] {
  const { avisos } = ctx;
  const ordenadas = [...arca].sort((a, b) =>
    a.fecha === b.fecha ? a.numero - b.numero : a.fecha < b.fecha ? -1 : 1,
  );
  const par = new Map<FacturaDeArca, FacturaDeLaHoja>();
  const usadas = new Set<FacturaDeLaHoja>();

  const montos = new Set(ordenadas.filter((a) => a.tipo === "C").map((a) => a.monto));
  for (const m of montos) {
    const as = ordenadas.filter((a) => a.tipo === "C" && a.monto === m);
    const hs = deLaHoja.filter((h) => h.monto === m);
    let j = 0;
    for (const a of as) {
      while (
        j < hs.length &&
        (hs[j]?.fecha ?? "") < a.fecha &&
        dias(hs[j]?.fecha ?? "", a.fecha) > 45
      ) {
        j++;
      }
      const h = hs[j];
      if (h && dias(h.fecha, a.fecha) <= 45) {
        par.set(a, h);
        usadas.add(h);
        j++;
      }
    }
  }
  for (const a of ordenadas.filter((x) => x.tipo === "E")) {
    let mejor: FacturaDeLaHoja | undefined;
    for (const h of deLaHoja) {
      if (usadas.has(h) || dias(h.fecha, a.fecha) > 10) continue;
      if (!mejor || dias(h.fecha, a.fecha) < dias(mejor.fecha, a.fecha)) mejor = h;
    }
    if (mejor) {
      par.set(a, mejor);
      usadas.add(mejor);
    }
  }

  // El alias de un CUIT sin par sale de otra factura del mismo CUIT que sí lo tiene.
  const aliasDeCuit = new Map<string, FacturaDeLaHoja>();
  for (const [a, h] of par) if (a.cuitReceptor) aliasDeCuit.set(a.cuitReceptor, h);
  // Igual con la razón social, que algún PDF no trae legible.
  const razonDeCuit = new Map<string, string>();
  for (const a of ordenadas)
    if (a.cuitReceptor && a.receptor) razonDeCuit.set(a.cuitReceptor, a.receptor);

  // La tasa de IIBB que usaba la hoja cada mes de cobro, para las facturas que no estaban.
  const tasas = new Map<Mes, { imp: bigint; monto: bigint }>();
  for (const [a, h] of par) {
    if (a.tipo !== "C") continue;
    const t = tasas.get(h.mesCobro) ?? { imp: 0n, monto: 0n };
    tasas.set(h.mesCobro, { imp: t.imp + h.impuesto, monto: t.monto + h.monto });
  }
  const tasaDe = (m: Mes) =>
    [...tasas].filter(([x]) => x <= m).sort(([x], [y]) => (x < y ? 1 : -1))[0]?.[1];

  for (const h of deLaHoja) {
    if (!usadas.has(h)) {
      avisos.push(
        `${h.origen}: ${h.nombre} ${pesos(h.monto)} (${h.fecha}) no está entre las facturas de ARCA; ` +
          "cuenta como freelance sin factura.",
      );
    }
  }

  return ordenadas.map((a) => {
    const h = par.get(a);
    const mf = mesDe(a.fecha);
    const conocido = h ?? (a.cuitReceptor ? aliasDeCuit.get(a.cuitReceptor) : undefined);
    const clave = conocido?.clave ?? alias(normalizar(a.receptor ?? "Consumidor final"));
    const clienteRef = ctx.usarCliente(clave, conocido?.nombre ?? a.receptor ?? "Consumidor final");
    const base = {
      ref: `factura:${a.tipo}:${a.puntoDeVenta}-${a.numero}`,
      clienteRef,
      tipo: a.tipo,
      numero: a.numero,
      fecha: a.fecha,
      monto: dec(a.monto),
      moneda: a.moneda,
      descripcion: a.descripcion || null,
      razonSocial:
        a.receptor ?? (a.cuitReceptor ? (razonDeCuit.get(a.cuitReceptor) ?? null) : null),
      cuit: a.cuitReceptor,
    } as const;
    const nro = `${a.tipo} ${a.numero} (${a.origen})`;

    if (!h) {
      const fechaCobro = a.fechaDePago && a.fechaDePago >= a.fecha ? a.fechaDePago : a.fecha;
      let impuestos = 0n;
      const t = tasaDe(mesDe(fechaCobro));
      if (a.tipo === "C" && t && t.monto > 0n) impuestos = divRound(a.monto * t.imp, t.monto);
      avisos.push(
        `Factura ${nro}, ${a.receptor ?? "consumidor final"} ${pesos(a.monto)}: no estaba en la hoja como ` +
          `factura. Va como cobrada el ${fechaCobro}` +
          (impuestos > 0n
            ? `, con ${pesos(impuestos)} de IIBB (la tasa de la hoja ese mes).`
            : ".") +
          (a.tipo === "E" ? ` Dólar: ${a.tipoDeCambioArca ?? "sin dato"} (el de ARCA).` : ""),
      );
      return {
        ...base,
        fechaCobro,
        impuestos: a.tipo === "E" ? "0.00" : dec(impuestos),
        tipoCambio: a.tipo === "E" ? a.tipoDeCambioArca : null,
      };
    }

    // Cobro: el día de la factura (o el de pago de una E) si cae en el mes en que la hoja la cobró; si la hoja la
    // cobró después, el primer día de ese mes.
    let fechaCobro = [a.fechaDePago, a.fecha].find((f) => f && mesDe(f) === h.mesCobro) ?? null;
    if (!fechaCobro) {
      if (h.mesCobro > mf) {
        fechaCobro = primerDia(h.mesCobro);
      } else {
        fechaCobro = a.fecha;
        const neto = h.monto - h.impuesto;
        ctx.diferencia(
          mf,
          "ingreso",
          neto,
          `la factura ${a.tipo} ${a.numero} se cobra después de lo que dice la hoja`,
        );
        ctx.diferencia(
          h.mesCobro,
          "ingreso",
          -neto,
          `la factura ${a.tipo} ${a.numero} se cobra después de lo que dice la hoja`,
        );
        avisos.push(
          `Factura ${nro}: la hoja la cobra en ${h.mesCobro}, antes de emitirla; va cobrada el ${a.fecha}.`,
        );
      }
    }

    if (a.tipo === "C") {
      return { ...base, fechaCobro, impuestos: dec(h.impuesto), tipoCambio: null };
    }
    // E: el dólar es el que hace que en pesos dé lo que contaba la hoja; el IIBB de la hoja, pasado a dólares.
    const tipoCambio = cotizacion(h.monto, a.monto);
    const impuestoUsd = convert(
      fromMinor(h.impuesto, "ARS"),
      "USD",
      invertRatio(parseRatio(tipoCambio)),
    ).amount;
    const arcaTc = a.tipoDeCambioArca ? parseRatio(a.tipoDeCambioArca) : null;
    const hojaTc = parseRatio(tipoCambio);
    if (arcaTc && arcaTc.n * hojaTc.d !== hojaTc.n * arcaTc.d) {
      avisos.push(
        `Factura ${nro}: la hoja la contó a $ ${tipoCambio} por dólar y ARCA informa $ ` +
          `${Number(a.tipoDeCambioArca)}; queda el de la hoja (lo que contaste en pesos).`,
      );
    }
    return { ...base, fechaCobro, impuestos: dec(impuestoUsd), tipoCambio };
  });
}
