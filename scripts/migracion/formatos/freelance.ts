/**
 * Freelance: "📃 M" (ago 2023 a jun 2025, una fila por factura con fecha, agrupadas por cobro) y
 * "🧾 Freelance" (desde jun 2025, bloques por mes de cobro con cliente | facturado | impuesto).
 */
import { type Mes, mesDe } from "../../../src/domain/fechas";
import { celda, type Grilla, referencia } from "../grilla";
import { centavos, fechaDeTexto, normalizar } from "../texto";
import { encabezados, type Resultado } from "./bloques";

export interface FacturaDeHoja {
  /** Mes en que la hoja la cuenta como ingreso. */
  readonly mesCobro: Mes;
  /** Fecha de la factura, si la hoja la tiene ("AAAA-MM-DD"). */
  readonly fecha: string | null;
  readonly cliente: string;
  readonly monto: bigint;
  /** Ingresos brutos (u otro impuesto) que la hoja le descuenta. */
  readonly impuesto: bigint;
  readonly origen: string;
}

export interface CobroDelMes {
  readonly mes: Mes;
  /** El "Cobro NETO" de la hoja. */
  readonly neto: bigint | null;
  readonly origen: string | null;
}

export interface Facturacion {
  readonly facturas: readonly FacturaDeHoja[];
  readonly cobros: readonly CobroDelMes[];
}

/** "🧾 Freelance": bloques en B, F, J y N. */
export function freelance(g: Grilla, solapa = "🧾 Freelance"): Resultado<Facturacion> {
  const enc = encabezados(g, [1, 5, 9, 13], solapa);
  const avisos = [...enc.avisos];
  const filas = [...new Set(enc.datos.map((e) => e.fila))].sort((a, b) => a - b);
  const facturas: FacturaDeHoja[] = [];
  const cobros: CobroDelMes[] = [];

  for (const e of enc.datos) {
    const fin = filas.find((f) => f > e.fila) ?? g.length;
    let neto: bigint | null = null;
    let netoOrigen: string | null = null;
    let enItems = false;
    for (let fila = e.fila + 1; fila < fin; fila++) {
      const etiqueta = celda(g, fila, e.col).texto;
      const norm = normalizar(etiqueta);
      if (!enItems) {
        if (norm === "cobro neto") {
          neto = centavos(celda(g, fila, e.col + 1));
          netoOrigen = `${solapa}!${referencia(fila, e.col + 1)}`;
        }
        if (norm === "cliente") enItems = true;
        continue;
      }
      if (etiqueta === "") continue;
      const monto = centavos(celda(g, fila, e.col + 1));
      if (monto === null || monto === 0n) continue;
      facturas.push({
        mesCobro: e.mes,
        fecha: null,
        cliente: etiqueta,
        monto,
        impuesto: centavos(celda(g, fila, e.col + 2)) ?? 0n,
        origen: `${solapa}!${referencia(fila, e.col + 1)}`,
      });
    }
    cobros.push({ mes: e.mes, neto, origen: netoOrigen });
  }
  return { datos: { facturas, cobros }, avisos };
}

/**
 * "📃 M": fecha | cliente | importe | IIBB | pago total | cobro neto. Cada grupo separado por una
 * fila vacía es un cobro; su mes es el de la factura más nueva del grupo.
 */
export function facturasM(g: Grilla, solapa = "📃 M"): Resultado<Facturacion> {
  const avisos: string[] = [];
  const facturas: FacturaDeHoja[] = [];
  const cobros: CobroDelMes[] = [];
  let grupo: {
    fila: number;
    fecha: string | null;
    cliente: string;
    monto: bigint;
    iibb: bigint;
  }[] = [];
  let netoGrupo: { valor: bigint | null; origen: string } | null = null;
  let ultimoAnio: number | undefined;

  const cerrar = () => {
    if (grupo.length === 0) return;
    const fechas = grupo.map((f) => f.fecha).filter((f): f is string => f !== null);
    const ultima = fechas.sort().at(-1);
    if (!ultima) {
      avisos.push(`${solapa}!A${(grupo[0]?.fila ?? 0) + 1}: grupo sin fechas; no lo migro.`);
      grupo = [];
      return;
    }
    const m = mesDe(ultima);
    for (const f of grupo) {
      facturas.push({
        mesCobro: m,
        fecha: f.fecha,
        cliente: f.cliente,
        monto: f.monto,
        impuesto: f.iibb,
        origen: `${solapa}!${referencia(f.fila, 2)}`,
      });
    }
    cobros.push({ mes: m, neto: netoGrupo?.valor ?? null, origen: netoGrupo?.origen ?? null });
    grupo = [];
    netoGrupo = null;
  };

  for (let fila = 1; fila < g.length; fila++) {
    const fechaTxt = celda(g, fila, 0).texto;
    const cliente = celda(g, fila, 1).texto;
    const monto = centavos(celda(g, fila, 2));
    if (fechaTxt === "" && cliente === "" && monto === null) {
      cerrar();
      continue;
    }
    if (monto === null || cliente === "") {
      avisos.push(`${solapa}!${referencia(fila, 0)}: fila sin cliente o sin importe; no la migro.`);
      continue;
    }
    const f = fechaDeTexto(fechaTxt, ultimoAnio);
    if (f) ultimoAnio = Number(f.fecha.slice(0, 4));
    if (f?.corregida) {
      avisos.push(
        `${solapa}!${referencia(fila, 0)}: fecha «${fechaTxt}», la tomo como ${f.fecha}.`,
      );
    }
    if (!f) {
      avisos.push(
        `${solapa}!${referencia(fila, 0)}: ${cliente} sin fecha; va con el mes de su grupo.`,
      );
    }
    if (grupo.length === 0) {
      netoGrupo = {
        valor: centavos(celda(g, fila, 5)),
        origen: `${solapa}!${referencia(fila, 5)}`,
      };
    }
    grupo.push({
      fila,
      fecha: f?.fecha ?? null,
      cliente,
      monto,
      iibb: centavos(celda(g, fila, 3)) ?? 0n,
    });
  }
  cerrar();
  return { datos: { facturas, cobros }, avisos };
}
