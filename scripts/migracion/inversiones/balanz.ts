/**
 * Importador de Balanz. La fuente es `movimientos.xlsx` (Reportes → Movimientos): la cuenta
 * corriente en pesos, dólares MEP y cable, más lo que solo mueve títulos (suscripciones, rescates,
 * dividendos en acciones). `boletos.xlsx` es opcional y aporta el bruto de cada boleto, para
 * separar la comisión del neto que figura en la cuenta corriente.
 *
 * Cómo se lee cada renglón:
 *   - Recibo de Cobro → depósito. Comprobante de Pago → retiro.
 *   - Boleto COMPRA/VENTA → compra/venta al bruto, con la comisión en la moneda del boleto. Balanz
 *     cobra parte de los gastos de un boleto en dólares en pesos: eso va como comisión aparte.
 *   - Boletos APCOLCON/APCOLFUT (caución colocadora) → compra y venta de `CAUCION`: lo que vuelve
 *     de más es el interés.
 *   - Liquidación de Suscripción/Rescate → compra/venta de cuotapartes del FCI.
 *   - Dividendo en efectivo → dividendo (en dólares cable) y el gasto en pesos como comisión.
 *   - Dividendo en acciones → cambio de ratio del CEDEAR (Facu, 19/12/2026: SPY ×3).
 *
 * Se deduplica por el número de cada comprobante (boleto, recibo, liquidación).
 */
import { tickerDelCatalogo } from "./catalogo";
import { abs, aCantidad, aDecimal, esNegativo, multiplicar, restar } from "./decimal";
import { type Moneda, type OperacionNueva, op } from "./tipos";

export type FilaBalanz = Readonly<Record<string, string>>;

const MONEDAS: Record<string, Moneda> = {
  Pesos: "ARS",
  Dólares: "USD",
  "Dólares C.V. 7000": "USD",
};

function moneda(f: FilaBalanz): Moneda {
  const m = MONEDAS[f.Moneda ?? ""];
  if (!m) throw new RangeError(`Balanz: moneda desconocida "${f.Moneda}" en "${f.Descripcion}"`);
  return m;
}

const esCable = (f: FilaBalanz) => f.Moneda === "Dólares C.V. 7000";

const base = { plataforma: "Balanz", origen: "balanz" } as const;

interface Boleto {
  readonly numero: string;
  readonly tipo: string;
  readonly ticker: string;
  readonly moneda: Moneda;
  readonly filas: FilaBalanz[];
}

/** "Boleto / 4261070 / COMPRA / 1 / SPY / usd", "Boleto / 7492348 / APCOLCON / 0 / $". */
function leerBoleto(descripcion: string): Omit<Boleto, "filas"> | null {
  const partes = descripcion.split("/").map((p) => p.trim());
  if (partes[0] !== "Boleto") return null;
  const [, numero = "", tipo = "", , ...resto] = partes;
  const mon = resto.at(-1);
  const ticker = resto.length > 1 ? (resto[0] ?? "") : "";
  if (mon !== "usd" && mon !== "$") throw new RangeError(`Balanz: boleto raro "${descripcion}"`);
  return { numero, tipo, ticker, moneda: mon === "usd" ? "USD" : "ARS" };
}

export function importarBalanz(
  movimientos: readonly FilaBalanz[],
  boletos: readonly FilaBalanz[] = [],
): OperacionNueva[] {
  const bruto = new Map(boletos.map((b) => [b["Num Boleto"] ?? "", b.Bruto ?? ""]));
  const ops: OperacionNueva[] = [];
  const grupos = new Map<string, Boleto>();
  const dividendos = new Map<string, FilaBalanz[]>();

  for (const f of movimientos) {
    const d = (f.Descripcion ?? "").trim();
    const fecha = f.Concertacion ?? "";
    const numero = d.split("/")[1]?.trim() ?? "";
    const b = leerBoleto(d);
    if (b) {
      const g = grupos.get(b.numero) ?? { ...b, filas: [] };
      g.filas.push(f);
      grupos.set(b.numero, g);
    } else if (d.startsWith("Dividendo en efectivo /")) {
      const clave = `${d}|${fecha}`;
      dividendos.set(clave, [...(dividendos.get(clave) ?? []), f]);
    } else if (d.startsWith("Recibo de Cobro /")) {
      ops.push(
        op({
          ...base,
          tipo: "deposito",
          fecha,
          monto: aDecimal(abs(f.Importe ?? ""), 2),
          moneda: moneda(f),
          origenRef: `recibo:${numero}`,
          nota: esCable(f) ? "Dólar cable" : null,
        }),
      );
    } else if (d.startsWith("Comprobante de Pago /")) {
      ops.push(
        op({
          ...base,
          tipo: "retiro",
          fecha,
          monto: aDecimal(abs(f.Importe ?? ""), 2),
          moneda: moneda(f),
          origenRef: `pago:${numero}`,
          nota: esCable(f) ? "Dólar cable" : null,
        }),
      );
    } else if (
      d.startsWith("Liquidación de Suscripción /") ||
      d.startsWith("Liquidación de Rescate /")
    ) {
      const rescate = d.startsWith("Liquidación de Rescate");
      ops.push(
        op({
          ...base,
          tipo: rescate ? "venta" : "compra",
          fecha,
          activo: tickerDelCatalogo(f.Ticker ?? ""),
          cantidad: aCantidad(abs(f.Cantidad ?? "")),
          monto: aDecimal(abs(f.Importe ?? ""), 2),
          moneda: moneda(f),
          origenRef: `${rescate ? "rescate" : "suscripcion"}:${numero}`,
        }),
      );
    } else if (d === "Suscripción desde Balanz" || d === "Rescate a Balanz") {
      // Espejo de la liquidación del lado del fondo: ya está en la de arriba.
    } else if (d.startsWith("Dividendo en acciones /")) {
      const activo = tickerDelCatalogo(f.Ticker ?? "");
      ops.push(
        op({
          ...base,
          tipo: "cambio_ratio",
          fecha,
          activo,
          cantidad: aCantidad(abs(f.Cantidad ?? "")),
          monto: "0.00",
          moneda: "ARS",
          origenRef: `ratio:${activo}:${fecha}`,
          nota: "Cambio de ratio (Balanz lo informa como dividendo en acciones)",
        }),
      );
    } else {
      throw new RangeError(`Balanz: no sé leer "${d}" del ${fecha}`);
    }
  }

  for (const [clave, filas] of dividendos) {
    const [d = "", fecha = ""] = clave.split("|");
    const activo = tickerDelCatalogo(d.split("/")[1] ?? "");
    for (const f of filas) {
      const m = moneda(f);
      const importe = f.Importe ?? "0";
      if (Number(importe) === 0) continue;
      const cobro = !esNegativo(importe);
      ops.push(
        op({
          ...base,
          tipo: cobro ? "dividendo" : "comision",
          fecha,
          activo,
          monto: aDecimal(abs(importe), 2),
          moneda: m,
          origenRef: `div:${activo}:${fecha}:${m}${cobro ? "" : ":gasto"}`,
          nota: cobro ? (esCable(f) ? "Dólar cable" : null) : "Gastos del dividendo",
        }),
      );
    }
  }

  // Las cauciones se cierran en orden: la colocación más vieja abierta es la que vuelve.
  const cauciones: string[] = [];
  const ordenados = [...grupos.values()].sort((a, b) => {
    const fa = a.filas[0]?.Concertacion ?? "";
    const fb = b.filas[0]?.Concertacion ?? "";
    return fa === fb ? Number(a.numero) - Number(b.numero) : fa < fb ? -1 : 1;
  });
  for (const g of ordenados) {
    const principal = g.filas.find((f) => moneda(f) === g.moneda);
    if (!principal) throw new RangeError(`Balanz: boleto ${g.numero} sin renglón en su moneda`);
    const fecha = principal.Concertacion ?? "";
    const neto = aDecimal(abs(principal.Importe ?? ""), 2);
    const cobra = g.tipo === "VENTA" || g.tipo === "APCOLFUT";

    let activo: string;
    let cantidad: string;
    let brutoBoleto = bruto.get(g.numero);
    if (g.tipo === "APCOLCON") {
      activo = "CAUCION";
      cantidad = aCantidad(neto);
      cauciones.push(cantidad);
      brutoBoleto = neto;
    } else if (g.tipo === "APCOLFUT") {
      activo = "CAUCION";
      const abierta = cauciones.shift();
      if (abierta === undefined) throw new RangeError(`Balanz: caución ${g.numero} sin colocación`);
      cantidad = abierta;
      brutoBoleto ??= neto;
    } else if (g.tipo === "COMPRA" || g.tipo === "VENTA") {
      activo = tickerDelCatalogo(g.ticker);
      cantidad = aCantidad(abs(principal.Cantidad ?? ""));
      brutoBoleto ??= multiplicar(cantidad, principal.Precio ?? "", 2);
    } else {
      throw new RangeError(`Balanz: boleto ${g.numero} de tipo ${g.tipo}`);
    }

    const montoBruto = aDecimal(brutoBoleto, 2);
    const comision = cobra ? restar(montoBruto, neto, 2) : restar(neto, montoBruto, 2);
    if (esNegativo(comision)) {
      throw new RangeError(`Balanz: boleto ${g.numero} con comisión negativa (${comision})`);
    }
    ops.push(
      op({
        ...base,
        tipo: cobra ? "venta" : "compra",
        fecha,
        activo,
        cantidad,
        monto: montoBruto,
        moneda: g.moneda,
        comision: Number(comision) === 0 ? null : comision,
        origenRef: `boleto:${g.numero}`,
      }),
    );
    for (const f of g.filas) {
      if (f === principal) continue;
      const m = moneda(f);
      if (!esNegativo(f.Importe ?? "0")) {
        throw new RangeError(`Balanz: boleto ${g.numero} con un cobro en ${m} que no sé leer`);
      }
      ops.push(
        op({
          ...base,
          tipo: "comision",
          fecha,
          activo,
          monto: aDecimal(abs(f.Importe ?? ""), 2),
          moneda: m,
          origenRef: `boleto:${g.numero}:gasto:${m}`,
          nota: `Gastos en ${m === "ARS" ? "pesos" : "dólares"} del boleto ${g.numero}`,
        }),
      );
    }
  }

  return ops.sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0));
}
