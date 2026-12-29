import { type Borrado, dinero, type Fila } from "../data";
import { diasEntre, type Fecha, type Money } from "../domain";
import type { IconName } from "./ds";
import { cuandoLlego, hoy, nombreDelDia, nombreMes } from "./formato";
import { TIPOS_OP } from "./inversiones";

/** Cuántos días queda lo borrado (los mismos que en la base). */
export const DIAS_DE_PAPELERA = 7;

export interface FilaPapelera {
  id: string;
  nombre: string;
  tipo: string;
  icon: IconName;
  fecha: string;
  borrado: string;
  seVa: string;
  monto: Money | null;
  borrada: Borrado;
  [k: string]: unknown;
}

/** Los nombres que en la fila borrada son un id. Los que faltan (todavía no llegaron) no traban la lista. */
export interface Nombres {
  personas?: readonly Fila<"personas">[];
  clientes?: readonly Fila<"clientes">[];
  activos?: readonly Fila<"activos">[];
}

/** Un contrato que se fue con su fijo (la base junta lo borrado con hasta un minuto de diferencia) y no solo. */
const conSuFijo = (b: Borrado, todos: readonly Borrado[]) =>
  todos.some(
    (f) =>
      f.tabla === "fijos" &&
      f.fila_id === b.fijo_id &&
      Math.abs(Date.parse(f.borrada_at) - Date.parse(b.borrada_at)) <= 60_000,
  );

/** Lo que se borró junto con otra cosa no va en su propia fila: vuelve con ella. */
const esParte = (b: Borrado, todos: readonly Borrado[]) =>
  b.tabla === "fijo_montos" ||
  (b.tabla === "contratos" && conSuFijo(b, todos)) ||
  b.tabla === "mp_reglas" ||
  (b.tabla === "operaciones" && !!b.parte_de) ||
  (b.tabla === "movimientos" && !!b.operacion_id);

const conSigno = (m: Money, sale: boolean): Money => (sale ? { ...m, amount: -m.amount } : m);

/** «Martes 1/12». */
const dia = (f: Fecha | null) => (f ? `${nombreDelDia(f, "")}/${Number(f.slice(5, 7))}` : "");

/** «En 7 días», «Mañana», «Hoy»: cuánto le queda antes de borrarse del todo. */
export function cuandoSeVa(borrada: string, ahora = new Date()): string {
  const vence = new Date(borrada);
  vence.setDate(vence.getDate() + DIAS_DE_PAPELERA);
  const dias = diasEntre(hoy(ahora), hoy(vence));
  return dias <= 0 ? "Hoy" : dias === 1 ? "Mañana" : `En ${dias} días`;
}

/** El último monto que regía de un fijo borrado: sus montos están en la papelera con él. */
function montoDelFijo(todos: readonly Borrado[], fijo: string): string | null {
  const propios = todos
    .filter((x) => x.tabla === "fijo_montos" && x.fijo_id === fijo)
    .sort((a, b) => ((a.mes ?? "") < (b.mes ?? "") ? 1 : -1));
  return (propios.find((x) => x.solo_ese_mes !== "true") ?? propios[0])?.monto ?? null;
}

type Que = Pick<FilaPapelera, "nombre" | "tipo" | "icon" | "fecha"> & {
  monto: string | null;
  sale: boolean;
};

function que(b: Borrado, todos: readonly Borrado[], n: Nombres): Que {
  const nombre = b.descripcion?.trim() || "Sin nombre";
  const ingreso = b.tipo === "ingreso";
  switch (b.tabla) {
    case "movimientos":
      return {
        nombre,
        tipo: b.estado === "a_confirmar" ? "Por confirmar" : ingreso ? "Ingreso" : "Gasto",
        icon: b.estado === "a_confirmar" ? "check-circle" : ingreso ? "wallet-2" : "bill-list",
        fecha: dia(b.fecha),
        monto: b.monto,
        sale: !ingreso,
      };
    case "planes_de_cuotas":
      return {
        nombre,
        tipo: `En ${b.cantidad} cuotas`,
        icon: "calendar",
        fecha: dia(b.fecha_compra),
        monto: b.total,
        sale: true,
      };
    case "fijos":
      return {
        nombre,
        tipo: ingreso ? "Ingreso fijo" : "Fijo",
        icon: ingreso ? "wallet-2" : "refresh",
        fecha: b.dia_pago ? `Día ${b.dia_pago}` : "Sin día",
        monto: montoDelFijo(todos, b.fila_id),
        sale: !ingreso,
      };
    case "pagos_de_grupo":
    case "pagos_entre_personas": {
      const quien = n.personas?.find((p) => p.id === b.persona_id)?.nombre ?? "otra persona";
      const entra = b.sentido === "me_paso";
      return {
        nombre: entra ? `Te pagó ${quien}` : `Le pagaste a ${quien}`,
        tipo: "Pago",
        icon: "users-group-rounded",
        fecha: dia(b.fecha),
        monto: b.monto,
        sale: !entra,
      };
    }
    case "facturas":
      return {
        nombre:
          n.clientes?.find((c) => c.id === b.cliente_id)?.nombre ??
          (b.descripcion?.trim() || "Factura"),
        tipo: "Factura",
        icon: "bill-list",
        fecha: dia(b.fecha),
        monto: b.monto,
        sale: false,
      };
    case "contratos":
      return {
        nombre: "Contrato del alquiler",
        tipo: "Contrato",
        icon: "document-text",
        fecha: b.desde ? `Desde ${nombreMes(b.desde)} ${b.desde.slice(0, 4)}` : "",
        monto: null,
        sale: false,
      };
    case "plazos_fijos": {
      const a = n.activos?.find((x) => x.id === b.activo_id);
      return {
        nombre: a ? `Plazo fijo de ${a.ticker}` : "Plazo fijo",
        tipo: "Plazo fijo",
        icon: "calendar",
        fecha: dia(b.desde),
        monto: null,
        sale: false,
      };
    }
    default: {
      const a = n.activos?.find((x) => x.id === b.activo_id);
      const op = TIPOS_OP[b.tipo ?? ""] ?? "Operación";
      return {
        nombre: a ? `${op} de ${a.ticker}` : op,
        tipo: "Inversión",
        icon: "hand-money",
        fecha: dia(b.fecha),
        monto: b.monto,
        sale: b.tipo === "compra" || b.tipo === "retiro" || b.tipo === "comision",
      };
    }
  }
}

/** Las filas de la papelera, en el orden en que vienen (lo último borrado primero). */
export function filasDePapelera(
  borrados: readonly Borrado[],
  nombres: Nombres = {},
  ahora = new Date(),
): FilaPapelera[] {
  return borrados
    .filter((b) => !esParte(b, borrados))
    .map((b) => {
      const { monto, sale, ...x } = que(b, borrados, nombres);
      // los fijos y las cuotas guardan su moneda; el monto de un fijo sale de sus montos
      const m = monto && b.moneda ? dinero(monto, b.moneda) : null;
      return {
        id: b.fila_id,
        ...x,
        borrado: cuandoLlego(b.borrada_at, ahora),
        seVa: cuandoSeVa(b.borrada_at, ahora),
        // una operación sin plata (mover, cambio de ratio) no muestra un cero
        monto: m && m.amount !== 0n ? conSigno(m, sale) : null,
        borrada: b,
      };
    });
}
