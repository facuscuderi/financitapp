/**
 * Plazos fijos de Nexo, armados con el CSV de transacciones: cada "Locking Term Deposit" abre uno
 * y el "Unlocking Term Deposit" de la misma cantidad lo cierra (la renovación automática los trae
 * en el mismo segundo: primero se cierra el viejo). En qué pagó sale de los "Fixed Term Interest"
 * del día del cierre: en especie, en NEXO o en los dos.
 *
 * Lo que el CSV no dice (la tasa, y el vencimiento y en qué paga el que sigue abierto) viene de
 * `nexo-plazos.csv` en `datos/` (Desde, Hasta, Tasa, Paga en; formato argentino, tasa en %). Sin
 * eso, el abierto vence a los `MESES_DEL_PLAZO` (90 días, con la regla del motor) y queda sin tasa.
 */
import { vencimientoDe } from "../../../src/domain/plazosFijos";
import { tickerDelCatalogo } from "./catalogo";
import { abs, aCantidad, dividir } from "./decimal";
import { type FilaNexo, fechaArgentina } from "./nexo";
import { fechaDelSheet, numeroDelSheet } from "./sheet";

/** Los fixed de Nexo son a 3 meses: 90 días desde que empiezan. */
export const MESES_DEL_PLAZO = 3;

export interface PlazoNuevo {
  readonly plataforma: "Nexo";
  readonly activo: string;
  readonly cantidad: string;
  readonly desde: string;
  readonly hasta: string;
  /** Fracción: "0.115". */
  readonly tasa: string | null;
  readonly pagaEn: string | null;
  readonly origen: "nexo";
  readonly origenRef: string;
  readonly nota: string | null;
}

export interface DatosDePlazo {
  readonly desde: string;
  readonly hasta: string | null;
  readonly tasa: string | null;
  readonly pagaEn: string | null;
}

/** Filas de `nexo-plazos.csv` (ya leídas como registros). */
export function datosDePlazos(filas: readonly Readonly<Record<string, string>>[]): DatosDePlazo[] {
  return filas
    .filter((f) => (f.Desde ?? "").trim())
    .map((f) => {
      const tasa = (f.Tasa ?? "").replace("%", "").trim();
      const hasta = (f.Hasta ?? "").trim();
      const pagaEn = (f["Paga en"] ?? "").trim();
      return {
        desde: fechaDelSheet(f.Desde ?? ""),
        hasta: hasta ? fechaDelSheet(hasta) : null,
        tasa: tasa ? dividir(numeroDelSheet(tasa), "100", 6) : null,
        pagaEn: pagaEn ? tickerDelCatalogo(pagaEn) : null,
      };
    });
}

export function plazosDeNexo(
  filas: readonly FilaNexo[],
  datos: readonly DatosDePlazo[] = [],
): PlazoNuevo[] {
  const tipo = (f: FilaNexo) => f.Type ?? "";
  const hora = (f: FilaNexo) => f["Date / Time (UTC)"] ?? "";
  const movimientos = filas
    .filter((f) => /^(Locking|Unlocking) Term Deposit$/.test(tipo(f)))
    .sort((a, b) =>
      hora(a) !== hora(b)
        ? hora(a) < hora(b)
          ? -1
          : 1
        : tipo(a).startsWith("Unlocking")
          ? -1
          : tipo(b).startsWith("Unlocking")
            ? 1
            : 0,
    );

  // En qué pagó cada día: monedas de los "Fixed Term Interest".
  const pagos = new Map<string, Set<string>>();
  for (const f of filas) {
    if (tipo(f) !== "Fixed Term Interest") continue;
    const dia = fechaArgentina(hora(f));
    const set = pagos.get(dia) ?? new Set<string>();
    set.add(tickerDelCatalogo(f["Input Currency"] ?? ""));
    pagos.set(dia, set);
  }

  type Abierto = { id: string; activo: string; cantidad: string; desde: string };
  const abiertos: Abierto[] = [];
  const plazos: PlazoNuevo[] = [];
  const dato = (desde: string) => datos.find((d) => d.desde === desde);
  const armar = (a: Abierto, hasta: string, pagaEn: string | null, nota: string | null) => {
    const d = dato(a.desde);
    plazos.push({
      plataforma: "Nexo",
      activo: a.activo,
      cantidad: a.cantidad,
      desde: a.desde,
      hasta: d?.hasta ?? hasta,
      tasa: d?.tasa ?? null,
      pagaEn: d?.pagaEn ?? pagaEn,
      origen: "nexo",
      origenRef: a.id,
      nota,
    });
  };

  for (const f of movimientos) {
    const activo = tickerDelCatalogo(f["Input Currency"] ?? "");
    const q = aCantidad(abs(f["Input Amount"] ?? ""));
    const fecha = fechaArgentina(hora(f));
    if (tipo(f).startsWith("Locking")) {
      abiertos.push({ id: f.Transaction ?? "", activo, cantidad: q, desde: fecha });
      continue;
    }
    const i = abiertos.findIndex((a) => a.activo === activo && a.cantidad === q);
    const a = abiertos[i];
    if (!a) throw new RangeError(`Nexo: desbloqueo de ${q} ${activo} el ${fecha} sin bloqueo`);
    abiertos.splice(i, 1);
    const monedas = [...(pagos.get(fecha) ?? [])];
    armar(
      a,
      fecha,
      monedas.length === 1 ? (monedas[0] ?? null) : null,
      monedas.length > 1 ? `Pagó en ${monedas.join(" y ")}` : null,
    );
  }
  for (const a of abiertos) armar(a, vencimientoDe(a.desde, MESES_DEL_PLAZO), null, null);
  return plazos.sort((x, y) => (x.desde < y.desde ? -1 : x.desde > y.desde ? 1 : 0));
}
