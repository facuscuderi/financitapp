/**
 * Las filas de Movimientos: todo lo que pasó entre dos fechas, por fecha (no por mes de impacto). Los
 * movimientos confirmados, cada fijo el día que se paga (hasta hoy), las compras en cuotas el día de la compra
 * con su total, y los pagos entre personas. El importe es tu parte, con signo.
 */
import { dinero, type Fila, miParteDe, montoDelFijo } from "../data";
import { type Fecha, type Mes, type Money, neg } from "../domain";
import type { IconName } from "./ds";
import { nombreMes } from "./formato";
import {
  type Base,
  type Catalogo,
  diaDePago,
  type Fijo,
  type FijoMonto,
  type Mov,
  nombreDe,
  type Plan,
} from "./panel/formulario";

export type Grupo = "Daily" | "Fijo" | "Cuotas" | "Único" | "Ingreso" | "Compartido";

export interface FilaMov {
  id: string;
  fecha: Fecha;
  hora: string;
  descripcion: string;
  /** La etiqueta de la columna Tipo («Daily», «6 cuotas»). */
  tipo: string;
  grupo: Grupo;
  medio: string;
  reparto: string;
  importe: Money;
  moneda: string;
  /** Lo que abre el panel de movimientos al tocarla (null en un pago entre personas). */
  abre: Base | null;
  /** Un pago entre personas: abre el panel para saldar. */
  pago?: Fila<"pagos_entre_personas">;
  icon: IconName;
  /** La bajada del panel: de dónde vino. */
  origen: string;
}

const FUENTE: Record<string, string> = {
  mail_mp: "Mercado Pago",
  mail_modo: "MODO",
  mail_santander: "Santander",
};

/** «Mitad con Agos», «Todo de Yami», «Con Agustina y Yami» (vacío si es todo tuyo). */
export function textoReparto(
  f: { reparto: string; reparto_con: string[]; pagado_por: string | null },
  cat: Catalogo,
): string {
  const con = f.reparto_con;
  if (f.reparto === "mio") return "";
  if (f.reparto === "otro") return `Todo de ${nombreDe(cat, con[0] ?? "")}`;
  if (f.reparto === "mitad") return `Mitad con ${nombreDe(cat, con[0] ?? f.pagado_por ?? "")}`;
  return `Con ${con.map((id) => nombreDe(cat, id)).join(" y ")}`;
}

/** Lo que se suma al nombre del medio si pagaste desde MODO. */
export const CON_MODO = " con MODO";

/** «Mercado Pago» o «Paga Agustina». */
export function textoMedio(
  f: { medio_id: string | null; pagado_por: string | null },
  cat: Catalogo,
) {
  if (f.pagado_por) return `Paga ${nombreDe(cat, f.pagado_por)}`;
  return cat.medios.find((m) => m.id === f.medio_id)?.nombre ?? "Sin medio";
}

/** Lo mismo con el canal: «Visa Santander con MODO». Para mostrar; para agrupar por medio, `textoMedio`. */
export function textoPago(
  f: { medio_id: string | null; pagado_por: string | null; canal: string | null },
  cat: Catalogo,
) {
  const medio = textoMedio(f, cat);
  return f.canal === "modo" && !f.pagado_por ? `${medio}${CON_MODO}` : medio;
}

function origenDe(o: string): string {
  if (o === "manual") return "Cargado a mano";
  if (o === "sheet") return "Vino de la planilla";
  if (o === "apple_pay") return "Llegó de Apple Pay y lo confirmaste";
  if (o === "mercado_pago") return "Llegó de Mercado Pago y lo confirmaste";
  if (FUENTE[o]) return `Llegó del mail de ${FUENTE[o]} y lo confirmaste`;
  return "Vino de inversiones";
}

export interface Fuentes {
  movimientos: readonly Mov[];
  fijos: readonly Fijo[];
  montos: readonly FijoMonto[];
  planes: readonly Plan[];
  pagos: readonly Fila<"pagos_entre_personas">[];
  cat: Catalogo;
  desde: Fecha;
  hasta: Fecha;
  /** Hoy: un fijo que todavía no llegó a su día no aparece. */
  hoy: Fecha;
}

/** Los meses que toca un rango de fechas. */
function mesesEntre(desde: Fecha, hasta: Fecha): Mes[] {
  const out: Mes[] = [];
  let [a, m] = desde.slice(0, 7).split("-").map(Number) as [number, number];
  const fin = hasta.slice(0, 7);
  for (;;) {
    const mes = `${a}-${String(m).padStart(2, "0")}`;
    out.push(mes);
    if (mes >= fin) break;
    m += 1;
    if (m > 12) {
      m = 1;
      a += 1;
    }
  }
  return out;
}

export function filasDeMovimientos(x: Fuentes): FilaMov[] {
  const { cat } = x;
  const out: FilaMov[] = [];

  for (const m of x.movimientos) {
    if (m.fecha < x.desde || m.fecha > x.hasta) continue;
    const total = dinero(m.monto, m.moneda);
    const ingreso = m.tipo === "ingreso";
    const deOtro = !ingreso && m.reparto === "otro" && !m.pagado_por;
    const grupo: Grupo = ingreso
      ? "Ingreso"
      : deOtro
        ? "Compartido"
        : m.es_daily
          ? "Daily"
          : "Único";
    out.push({
      id: m.id,
      fecha: m.fecha,
      hora: (m.hora ?? "12:00").slice(0, 5),
      descripcion: m.descripcion,
      tipo: grupo,
      grupo,
      medio: textoPago(m, cat),
      reparto: ingreso ? "" : textoReparto(m, cat),
      importe: ingreso ? total : neg(miParteDe(m, total)),
      moneda: m.moneda,
      abre: { kind: "mov", fila: m },
      icon: ingreso ? "wallet-2" : m.es_daily ? "cart-large-minimalistic" : "bill-list",
      origen: origenDe(m.origen),
    });
  }

  for (const mes of mesesEntre(x.desde, x.hasta)) {
    for (const f of x.fijos) {
      const monto = montoDelFijo(f, x.montos, mes);
      if (!monto) continue;
      const fecha = diaDePago(mes, f.dia_pago);
      if (fecha < x.desde || fecha > x.hasta || fecha > x.hoy) continue;
      const ingreso = f.tipo === "ingreso";
      out.push({
        id: `${f.id}-${mes}`,
        fecha,
        hora: "08:00",
        descripcion: f.descripcion,
        tipo: ingreso ? "Ingreso" : "Fijo",
        grupo: ingreso ? "Ingreso" : "Fijo",
        medio: textoMedio(f, cat),
        reparto: ingreso ? "" : textoReparto(f, cat),
        importe: ingreso ? monto : neg(miParteDe(f, monto)),
        moneda: f.moneda,
        abre: { kind: "fijo", fila: f, mes, montos: x.montos.filter((m) => m.fijo_id === f.id) },
        icon: ingreso ? "wallet-2" : "refresh",
        origen: "Se repite todos los meses",
      });
    }
  }

  for (const p of x.planes) {
    if (p.fecha_compra < x.desde || p.fecha_compra > x.hasta) continue;
    const total = dinero(p.total, p.moneda);
    out.push({
      id: p.id,
      fecha: p.fecha_compra,
      hora: "12:00",
      descripcion: p.descripcion,
      tipo: `${p.cantidad} cuotas`,
      grupo: "Cuotas",
      medio: textoPago(p, cat),
      reparto: textoReparto(p, cat),
      importe: neg(miParteDe(p, total)),
      moneda: p.moneda,
      abre: { kind: "plan", fila: p },
      icon: "calendar",
      origen: `${origenDe(p.origen).replace(" y lo confirmaste", "")}. Cuotas desde ${nombreMes(p.primer_mes)}`,
    });
  }

  for (const p of x.pagos) {
    if (p.fecha < x.desde || p.fecha > x.hasta) continue;
    const monto = dinero(p.monto, p.moneda);
    const quien = nombreDe(cat, p.persona_id);
    const entra = p.sentido === "me_paso";
    out.push({
      id: p.id,
      fecha: p.fecha,
      hora: "12:00",
      descripcion: entra ? `${quien} te pasó` : `Le pasaste a ${quien}`,
      tipo: "Compartido",
      grupo: "Compartido",
      medio: cat.medios.find((m) => m.id === p.medio_id)?.nombre ?? "",
      reparto: "",
      importe: entra ? monto : neg(monto),
      moneda: p.moneda,
      abre: null,
      pago: p,
      icon: "users-group-rounded",
      origen: "",
    });
  }

  return out.sort((a, b) =>
    a.fecha !== b.fecha
      ? a.fecha < b.fecha
        ? 1
        : -1
      : a.hora < b.hora
        ? 1
        : a.hora > b.hora
          ? -1
          : 0,
  );
}
