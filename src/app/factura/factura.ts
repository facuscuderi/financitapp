/**
 * Freelance sin la UI: lo facturado en pesos o dólares, el monotributo (categoría y tope), Ingresos Brutos,
 * el cliente de una factura leída, el número que sigue y lo que se guarda (la factura y, si hace falta,
 * su cliente nuevo) en una sola tanda que se deshace entera.
 */
import { aTexto, type Cambio, crear, dinero, editar, type Fila, nuevaId } from "../../data";
import {
  type Currency,
  compare,
  convert,
  type Fecha,
  type Mes,
  type Money,
  mesDe,
  money,
  mulRatio,
  parseRatio,
  partesDeFecha,
  type Ratio,
  sub,
  sumarMeses,
  zero,
} from "../../domain";
import { nombreMes } from "../formato";
import type { FacturaLeida, Lectura } from "./arca";

type Factura = Fila<"facturas">;
type Cliente = Fila<"clientes">;

// ---------- monotributo ----------

export const CATEGORIAS = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K"] as const;
export type Categoria = (typeof CATEGORIAS)[number];

/**
 * Tope anual de ingresos brutos de cada categoría, en pesos. Escala de ARCA vigente desde el 1 de agosto de
 * 2026 (se actualiza en febrero y en agosto: cambiar estos valores cuando salga la nueva).
 */
export const TOPES: Readonly<Record<Categoria, string>> = {
  A: "12009410.45",
  B: "17595182.74",
  C: "24670494.31",
  D: "30628651.43",
  E: "36028231.33",
  F: "45151659.41",
  G: "53995798.87",
  H: "81924660.37",
  I: "91699761.90",
  J: "105012519.20",
  K: "126610838.75",
};

export const tope = (c: Categoria): Money => money(TOPES[c], "ARS");

/** La categoría más chica cuyo tope alcanza para lo facturado; `null` si se pasa de la K. */
export function categoriaPara(facturado: Money): Categoria | null {
  return CATEGORIAS.find((c) => compare(facturado, tope(c)) <= 0) ?? null;
}

/** Cuándo te recategorizás: en febrero (por lo facturado de enero a diciembre) o en agosto (de julio a junio). */
export const mesDeRecategorizar = (mes: number) => (mes >= 2 && mes <= 7 ? "agosto" : "febrero");

/**
 * Qué pasa en la próxima recategorización con lo facturado: bajás a una categoría más chica, subís (o te pasás
 * de la última, `a` null) o seguís en la tuya.
 */
export function cambioDeCategoria(
  facturado: Money,
  actual: Categoria,
): { cambio: "baja" | "sube" | "queda"; a: Categoria | null } {
  const a = categoriaPara(facturado);
  const i = CATEGORIAS.indexOf(actual);
  if (a === null) return { cambio: "sube", a: null };
  const j = CATEGORIAS.indexOf(a);
  return { cambio: j < i ? "baja" : j > i ? "sube" : "queda", a };
}

export const esCategoria = (s: string | null | undefined): s is Categoria =>
  !!s && (CATEGORIAS as readonly string[]).includes(s);

/** Qué parte del tope usás, en %, redondeado. */
export function usoDelTope(facturado: Money, c: Categoria): number {
  const t = tope(c);
  return Number((facturado.amount * 200n + t.amount) / (t.amount * 2n));
}

// ---------- montos ----------

/** El monto de una factura en su moneda (C en pesos, E en dólares). */
export const montoDe = (f: Pick<Factura, "monto" | "moneda">): Money => dinero(f.monto, f.moneda);

/** Una factura en pesos: la C tal cual, la E al dólar del cobro. `null` si es una E sin dólar. */
export function enPesos(f: Pick<Factura, "monto" | "moneda" | "tipo_cambio">): Money | null {
  const m = montoDe(f);
  if (m.currency === "ARS") return m;
  return f.tipo_cambio ? convert(m, "ARS", parseRatio(f.tipo_cambio)) : null;
}

/** El monto de una factura en la moneda de la vista: en pesos, todas; en dólares, solo las E. */
export function enMoneda(f: Factura, moneda: Currency): Money | null {
  if (moneda === "ARS") return enPesos(f);
  return f.moneda === moneda ? montoDe(f) : null;
}

/** Lo facturado entre dos meses (por la fecha de la factura), en pesos. */
export function facturadoEntre(facturas: readonly Factura[], desde: Mes, hasta: Mes): Money {
  let total = zero("ARS");
  for (const f of facturas) {
    const m = mesDe(f.fecha);
    if (m < desde || m > hasta) continue;
    const p = enPesos(f);
    if (p) total = { ...total, amount: total.amount + p.amount };
  }
  return total;
}

/** Los últimos 12 meses hasta `mes` incluido: lo que mira ARCA para la categoría. */
export const ultimos12 = (facturas: readonly Factura[], mes: Mes) =>
  facturadoEntre(facturas, sumarMeses(mes, -11), mes);

// ---------- Ingresos Brutos ----------

/** La alícuota de Ingresos Brutos: la de la última C que pagó (impuestos / monto). */
export function tasaIibb(facturas: readonly Factura[]): Ratio | null {
  const ultima = [...facturas]
    .filter((f) => f.tipo === "C" && Number(f.impuestos) > 0)
    .sort((a, b) => (a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : b.numero - a.numero))[0];
  if (!ultima) return null;
  return {
    n: montoDe({ monto: ultima.impuestos, moneda: "ARS" }).amount,
    d: montoDe(ultima).amount,
  };
}

/** «3,26»: la alícuota en %, con dos decimales. */
export function textoTasa(t: Ratio): string {
  const centesimos = Number((t.n * 20000n + t.d) / (t.d * 2n));
  return (centesimos / 100).toLocaleString("es-AR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/** Ingresos Brutos de una factura: la C paga la alícuota; la E no (es exportación). */
export function iibbDe(monto: Money, tipo: "C" | "E", tasa: Ratio | null): Money {
  return tipo === "E" || !tasa ? zero(monto.currency) : mulRatio(monto, tasa);
}

// ---------- números y clientes ----------

/** La más tarde de dos fechas (las ISO se ordenan como texto). */
export const laMasTarde = (a: Fecha, b: Fecha): Fecha => [a, b].sort()[1] ?? a;

/** El número que sigue de un tipo: C y E llevan cada una su numeración. */
export function siguienteNumero(facturas: readonly Factura[], tipo: "C" | "E"): number {
  return facturas.filter((f) => f.tipo === tipo).reduce((n, f) => Math.max(n, f.numero), 0) + 1;
}

/** La factura que ya tiene ese número (sin contar la que estás editando). */
export function yaCargada(
  facturas: readonly Factura[],
  tipo: string,
  numero: number,
  excepto?: string,
): Factura | null {
  return facturas.find((f) => f.tipo === tipo && f.numero === numero && f.id !== excepto) ?? null;
}

const igual = (a: string | null | undefined, b: string | null | undefined) =>
  !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * El cliente de una factura leída: el de otra factura al mismo CUIT (en una C) o a la misma razón social (en
 * una E, donde el CUIT es el del país). Si no, uno que se llame como la razón social. `null`: es nuevo.
 */
export function clienteDe(
  f: Pick<FacturaLeida, "tipo" | "cuit" | "razonSocial">,
  facturas: readonly Factura[],
  clientes: readonly Cliente[],
): Cliente | null {
  const porId = (id: string | undefined) =>
    id ? (clientes.find((c) => c.id === id) ?? null) : null;
  const otra = [...facturas]
    .sort((a, b) => (a.fecha < b.fecha ? 1 : -1))
    .find((x) =>
      f.tipo === "C" && f.cuit ? x.cuit === f.cuit : igual(x.razon_social, f.razonSocial),
    );
  return porId(otra?.cliente_id) ?? clientes.find((c) => igual(c.nombre, f.razonSocial)) ?? null;
}

const MINUSCULAS = new Set(["de", "del", "la", "las", "los", "y", "e"]);
const SOCIEDAD =
  /\s+(S\.?\s?A\.?\s?S\.?|S\.?\s?R\.?\s?L\.?|S\.?\s?A\.?|S\.?\s?C\.?|INC\.?|LLC\.?|LTD\.?|CORP\.?|CO\.?)$/i;

function titulo(s: string): string {
  return s
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((w, i) => (i > 0 && MINUSCULAS.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(" ");
}

/**
 * Cómo le decís a un cliente nuevo, a partir de la razón social. Una persona (CUIT 20, 23, 24 o 27) viene como
 * «MÁRQUEZ SOFÍA BELÉN» y queda «Sofía Márquez»; una empresa, sin «S.R.L.» ni «INC»: «Pampa Labs».
 */
export function aliasDe(razonSocial: string, cuit: string | null): string {
  const limpia = razonSocial.trim().replace(/\s+/g, " ");
  const persona = !!cuit && /^(20|23|24|27)/.test(cuit);
  if (!persona) return titulo(limpia.replace(SOCIEDAD, "").replace(/[.,]+$/, "")) || limpia;
  const w = limpia.split(" ");
  if (w.length < 2) return titulo(limpia);
  const nombre = w.length === 2 ? w[1] : w[w.length - 2];
  return titulo(`${nombre} ${w[0]}`);
}

// ---------- guardar ----------

/** El monto que se escribe en la base. */
const aBase = (m: Money) => aTexto(m);

export interface NuevaFactura {
  tipo: "C" | "E";
  numero: number;
  fecha: Fecha;
  cobro: Fecha;
  monto: Money;
  descripcion: string;
  /** El cliente que ya existe, o el nombre del nuevo. */
  cliente: { id: string } | { nuevo: string; pais: string | null };
  cuit: string | null;
  razonSocial: string | null;
  /** Solo E: el dólar del cobro. */
  dolar: string | null;
  medio: string | null;
  nota: string | null;
  tasa: Ratio | null;
}

/** La tanda que carga una factura (con su cliente antes, si es nuevo). */
export function cambiosDeNueva(
  x: NuevaFactura,
  ahora = new Date(),
): { cambios: Cambio[]; factura: Factura } {
  const creado = ahora.toISOString();
  const cambios: Cambio[] = [];
  let clienteId: string;
  if ("id" in x.cliente) clienteId = x.cliente.id;
  else {
    clienteId = nuevaId();
    cambios.push(
      crear("clientes", {
        id: clienteId,
        nombre: x.cliente.nuevo.trim(),
        pais: x.cliente.pais,
        borrado_at: null,
        origen: "manual",
        origen_ref: null,
        created_at: creado,
      }),
    );
  }
  const factura: Factura = {
    id: nuevaId(),
    cliente_id: clienteId,
    tipo: x.tipo,
    numero: x.numero,
    descripcion: x.descripcion.trim() || null,
    fecha: x.fecha,
    // el cobro no puede ser antes de la factura
    fecha_cobro: laMasTarde(x.cobro, x.fecha),
    monto: aBase(x.monto),
    moneda: x.monto.currency,
    tipo_cambio: x.tipo === "E" ? x.dolar : null,
    medio_id: x.medio,
    impuestos: aBase(iibbDe(x.monto, x.tipo, x.tasa)),
    razon_social: x.razonSocial?.trim() || null,
    cuit: x.cuit,
    nota: x.nota?.trim() || null,
    origen: "manual",
    origen_ref: null,
    created_at: creado,
  };
  // la factura va después del cliente: la base pide que el cliente exista
  cambios.push(crear("facturas", factura));
  return { cambios, factura };
}

/** Editar una factura: los campos del panel. Si cambia el monto, los impuestos siguen su misma alícuota. */
export function cambiosDeEdicion(
  antes: Factura,
  x: Omit<NuevaFactura, "cliente" | "cuit" | "razonSocial"> & { clienteId: string },
): Cambio[] {
  const propia =
    Number(antes.impuestos) > 0
      ? {
          n: montoDe({ monto: antes.impuestos, moneda: antes.moneda }).amount,
          d: montoDe(antes).amount,
        }
      : x.tasa;
  return [
    editar("facturas", antes, {
      cliente_id: x.clienteId,
      tipo: x.tipo,
      numero: x.numero,
      descripcion: x.descripcion.trim() || null,
      fecha: x.fecha,
      fecha_cobro: laMasTarde(x.cobro, x.fecha),
      monto: aBase(x.monto),
      moneda: x.monto.currency,
      tipo_cambio: x.tipo === "E" ? x.dolar : null,
      medio_id: x.medio,
      impuestos: aBase(iibbDe(x.monto, x.tipo, propia)),
      nota: x.nota?.trim() || null,
    }),
  ];
}

/** Lo que entra como ingreso de una factura: el monto menos Ingresos Brutos, en pesos. */
export function netoEnPesos(
  monto: Money,
  tipo: "C" | "E",
  dolar: string | null,
  tasa: Ratio | null,
): Money {
  const neto = sub(monto, iibbDe(monto, tipo, tasa));
  return tipo === "E" && dolar ? convert(neto, "ARS", parseRatio(dolar)) : neto;
}

// ---------- así queda ----------

export interface LineaAsi {
  label: string;
  value: Money | string;
  /** Con signo (+ o −) y color. */
  signo?: boolean;
}

/**
 * «Así queda»: lo que cobrás, en pesos si es E, Ingresos Brutos, a qué mes de ingresos va, lo facturado en el
 * año y el tope de la categoría, todo contando esta factura. `otras` son las demás (sin la que editás).
 */
export function asiQueda(x: {
  tipo: "C" | "E";
  monto: Money | null;
  dolar: string | null;
  fecha: Fecha;
  cobro: Fecha;
  hoy: Fecha;
  medio: string | null;
  otras: readonly Factura[];
  tasa: Ratio | null;
  categoria: Categoria | null;
}): LineaAsi[] {
  const moneda = x.tipo === "E" ? "USD" : "ARS";
  const monto = x.monto ?? zero(moneda);
  const pesos =
    x.tipo === "E" ? (x.dolar ? convert(monto, "ARS", parseRatio(x.dolar)) : null) : monto;
  const lineas: LineaAsi[] = [{ label: "Cobrás", value: monto, signo: monto.amount > 0n }];
  if (x.tipo === "E" && pesos) lineas.push({ label: "En pesos", value: pesos });
  if (x.tipo === "E") lineas.push({ label: "Ingresos Brutos", value: "No paga, es exportación" });
  else if (x.tasa)
    lineas.push({
      label: `Ingresos Brutos, ${textoTasa(x.tasa)} %`,
      value: { ...iibbDe(monto, "C", x.tasa), amount: -iibbDe(monto, "C", x.tasa).amount },
      signo: monto.amount > 0n,
    });
  const cobro = partesDeFecha(x.cobro);
  const anioHoy = partesDeFecha(x.hoy).anio;
  lineas.push({
    label: "Va a",
    value: `Ingresos de ${nombreMes(mesDe(x.cobro))}${cobro.anio !== anioHoy ? ` ${cobro.anio}` : ""}${
      x.cobro === x.hoy ? ", cobrada hoy" : ""
    }${x.medio ? `, en ${x.medio}` : ""}`,
  });
  const anio = partesDeFecha(x.fecha).anio;
  const suma = (m: Money) => (pesos ? { ...m, amount: m.amount + pesos.amount } : m);
  lineas.push({
    label: `Facturado en ${anio}`,
    value: suma(facturadoEntre(x.otras, `${anio}-01`, `${anio}-12`)),
  });
  // el tope mira los últimos 12 meses hasta hoy; la factura cuenta si cae adentro
  const mesHoy = mesDe(x.hoy);
  const adentro = mesDe(x.fecha) <= mesHoy && mesDe(x.fecha) > sumarMeses(mesHoy, -12);
  const ult = adentro ? suma(ultimos12(x.otras, mesHoy)) : ultimos12(x.otras, mesHoy);
  const cat = x.categoria ?? categoriaPara(ult);
  if (cat) {
    const uso = usoDelTope(ult, cat);
    lineas.push({
      label: `Tope de la categoría ${cat}`,
      value: uso > 100 ? `Te pasás: usás el ${uso} %` : `Usás el ${uso} %`,
    });
  }
  return lineas;
}

// ---------- qué hacer con lo leído ----------

/**
 * Qué pasa después de leer: «directo» se guarda solo (C de un cliente que ya está, con el QR de ARCA que
 * coincide y un número nuevo). «confirmar», «e» y «nueva» frenan en «Así queda»; el resto son errores.
 */
export type Caso =
  "directo" | "confirmar" | "e" | "nueva" | "repetida" | "falta" | "distinta" | "no-arca" | "ajena";

export function casoDe(l: Lectura, cliente: Cliente | null, repetida: Factura | null): Caso {
  if (l.estado === "no-arca" || l.estado === "ajena") return l.estado;
  if (repetida) return "repetida";
  if (l.estado === "falta" || l.estado === "distinta") return l.estado;
  if (!cliente) return "nueva";
  if (l.f.tipo === "E") return "e";
  return l.qr === "coincide" ? "directo" : "confirmar";
}
