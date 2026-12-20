/**
 * Importador del CSV de transacciones de Nexo (Transaction, Type, Input/Output Currency y Amount,
 * USD Equivalent, Fee, Fee Currency, Details, Date / Time (UTC)). Se deduplica por `Transaction`.
 *
 * Todo lo de Nexo es cripto en especie: USDT, NEXO y BTC son activos (USDT es `stable`), así que
 * un depósito o un retiro lleva activo y cantidad, y su valor en dólares de ese momento.
 *   - Top up Crypto → depósito. Withdrawal → retiro (salió de inversiones), salvo que `paseA` diga
 *     que fue a otra plataforma tuya: ahí es un pase, con lo que llegó en `cantidadDestino`.
 *   - Interest, Fixed Term Interest y Exchange Cashback → interés en especie (abre un lote).
 *   - Exchange → venta de lo que entregaste y compra de lo que recibiste, al mismo valor en dólares;
 *     la comisión (en lo que entregaste) va en la venta.
 *   - Locking / Unlocking Term Deposit → no se cargan: pasan del flexible al plazo fijo dentro de
 *     Nexo, no cambian la tenencia.
 *
 * Nexo redondea cada interés a 8 decimales y a veces entrega un poco más de lo que suman: si algo
 * sale por encima del saldo en menos de `REDONDEO`, se agrega un interés de 0 dólares por la
 * diferencia ("Ajuste de redondeo del CSV"). Más que eso no se toca: lo marca la conciliación.
 */
import { cantidad, formatCantidad } from "../../../src/domain/inversiones";
import { tickerDelCatalogo } from "./catalogo";
import {
  abs,
  aCantidad,
  aDecimal,
  dividir,
  dolaresNexo,
  multiplicar,
  restar,
  sumar,
} from "./decimal";
import { type OperacionNueva, op, type Plataforma } from "./tipos";

export type FilaNexo = Readonly<Record<string, string>>;

export interface OpcionesNexo {
  /** Si un retiro fue a otra plataforma tuya, cuál (si no, sale de inversiones). */
  readonly paseA?: (fila: FilaNexo, fecha: string) => Plataforma | null;
}

export interface ImportacionNexo {
  readonly ops: OperacionNueva[];
  /** Tipos que no se cargan, con cuántos hubo. */
  readonly omitidas: Record<string, number>;
}

const SIN_EFECTO = new Set(["Locking Term Deposit", "Unlocking Term Deposit"]);
const INTERESES = new Set(["Interest", "Fixed Term Interest", "Exchange Cashback"]);
const REDONDEO = cantidad("0.0001");

/** "2026-11-03 21:24:12" en UTC → fecha en Argentina (UTC−3). */
export function fechaArgentina(utc: string): string {
  const d = new Date(`${utc.trim().replace(" ", "T")}Z`);
  if (Number.isNaN(d.getTime())) throw new RangeError(`Nexo: fecha rara "${utc}"`);
  return new Date(d.getTime() - 3 * 3600_000).toISOString().slice(0, 10);
}

const nota = (f: FilaNexo) => (f.Details ?? "").replace(/^approved\s*\/\s*/, "").trim() || null;

export function importarNexo(
  filas: readonly FilaNexo[],
  opciones: OpcionesNexo = {},
): ImportacionNexo {
  const ops: OperacionNueva[] = [];
  const omitidas: Record<string, number> = {};
  // El CSV viene del más nuevo al más viejo: se carga en orden, así un exchange va después del
  // depósito del mismo día que lo pagó.
  const enOrden = filas
    .map((f, i) => ({ f, i, t: f["Date / Time (UTC)"] ?? "" }))
    .sort((a, b) => (a.t === b.t ? b.i - a.i : a.t < b.t ? -1 : 1))
    .map((x) => x.f);
  const saldo = new Map<string, bigint>();
  const mover = (activo: string, q: string, signo: 1n | -1n) =>
    saldo.set(activo, (saldo.get(activo) ?? 0n) + signo * cantidad(q));
  /** Antes de que salga `q` de `activo`: si falta un resto de redondeo, lo agrega. */
  const cubrir = (activo: string, q: string, fecha: string, id: string) => {
    const falta = cantidad(q) - (saldo.get(activo) ?? 0n);
    if (falta <= 0n || falta > REDONDEO) return;
    ops.push(
      op({
        plataforma: "Nexo",
        origen: "nexo",
        fecha,
        moneda: "USD",
        tipo: "interes",
        activo,
        cantidad: formatCantidad(falta),
        monto: "0.00",
        origenRef: `${id}:redondeo`,
        nota: "Ajuste de redondeo del CSV",
      }),
    );
    mover(activo, formatCantidad(falta), 1n);
  };
  for (const f of enOrden) {
    const tipo = (f.Type ?? "").trim();
    const id = (f.Transaction ?? "").trim();
    if (!id) throw new RangeError("Nexo: transacción sin id");
    const fecha = fechaArgentina(f["Date / Time (UTC)"] ?? "");
    const usd = aDecimal(dolaresNexo(f["USD Equivalent"] ?? ""), 2);
    const entra = aCantidad(abs(f["Input Amount"] ?? ""));
    const sale = aCantidad(abs(f["Output Amount"] ?? ""));
    const base = { plataforma: "Nexo", origen: "nexo", fecha, moneda: "USD" } as const;
    const fee = (f.Fee ?? "-").trim();
    const hayFee = fee !== "-" && fee !== "" && Number(fee) !== 0;

    if (SIN_EFECTO.has(tipo)) {
      omitidas[tipo] = (omitidas[tipo] ?? 0) + 1;
    } else if (INTERESES.has(tipo)) {
      mover(tickerDelCatalogo(f["Output Currency"] ?? ""), sale, 1n);
      ops.push(
        op({
          ...base,
          tipo: "interes",
          activo: tickerDelCatalogo(f["Output Currency"] ?? ""),
          cantidad: sale,
          monto: usd,
          origenRef: id,
          nota: tipo === "Exchange Cashback" ? `Cashback: ${nota(f)}` : nota(f),
        }),
      );
    } else if (tipo === "Top up Crypto") {
      mover(tickerDelCatalogo(f["Output Currency"] ?? ""), sale, 1n);
      ops.push(
        op({
          ...base,
          tipo: "deposito",
          activo: tickerDelCatalogo(f["Output Currency"] ?? ""),
          cantidad: sale,
          monto: usd,
          origenRef: id,
        }),
      );
    } else if (tipo === "Withdrawal") {
      const activo = tickerDelCatalogo(f["Input Currency"] ?? "");
      const destino = opciones.paseA?.(f, fecha) ?? null;
      cubrir(activo, entra, fecha, id);
      mover(activo, entra, -1n);
      ops.push(
        op({
          ...base,
          tipo: destino ? "transferencia" : "retiro",
          activo,
          cantidad: entra,
          monto: usd,
          plataformaDestino: destino,
          cantidadDestino: destino && sale !== entra ? sale : null,
          origenRef: id,
          nota: destino ? null : "Salió de inversiones",
        }),
      );
    } else if (tipo === "Exchange") {
      const de = tickerDelCatalogo(f["Input Currency"] ?? "");
      const a = tickerDelCatalogo(f["Output Currency"] ?? "");
      cubrir(de, entra, fecha, id);
      mover(de, entra, -1n);
      mover(a, sale, 1n);
      let comision: string | null = null;
      if (hayFee) {
        if (tickerDelCatalogo(f["Fee Currency"] ?? "") !== de) {
          throw new RangeError(`Nexo: exchange ${id} con comisión en otra moneda`);
        }
        // la comisión en dólares, al precio implícito de lo que entregaste
        const precio = dividir(usd, restar(entra, fee, 12), 12);
        comision = multiplicar(aCantidad(fee), precio, 2);
      }
      ops.push(
        op({
          ...base,
          tipo: "venta",
          activo: de,
          cantidad: entra,
          monto: comision ? sumar(usd, comision, 2) : usd,
          comision,
          origenRef: `${id}:venta`,
          nota: `Exchange a ${a}`,
        }),
        op({
          ...base,
          tipo: "compra",
          activo: a,
          cantidad: sale,
          monto: usd,
          origenRef: `${id}:compra`,
          nota: `Exchange desde ${de}`,
        }),
      );
    } else {
      throw new RangeError(`Nexo: no sé leer "${tipo}" (${id})`);
    }
  }
  ops.sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0));
  return { ops, omitidas };
}
