/**
 * Qué dice un aviso del grupo (docs/plan-avisos.md). Puro: recibe lo que da `tomar_avisos` y arma uno por persona, o ninguno. Lo que
 * hizo alguien en ese rato se junta por gasto, comparando lo primero de antes con lo último de ahora: corregir o deshacer enseguida no
 * se cuenta aparte.
 *
 * Nunca van la nota ni el medio de pago, que no están en la actividad, ni el saldo. Con los montos ocultos el número no se manda.
 */
import { direccionDe } from "../../src/app/direccion";
import { NB, splitDecimal } from "../../src/app/ds/format";
import { dinero } from "../../src/data/motor";
import { add, equals, isZero, type Money, toDecimalString, zero } from "../../src/domain";
import type { Aviso } from "./mandar";

/** Lo compartido de un gasto o de un pago, como lo guarda la actividad. */
interface Foto {
  descripcion?: string;
  total?: string;
  moneda: string;
  pagado_por?: string;
  cantidad?: number;
  partes?: { miembro: string; monto: string }[];
  de?: string;
  a?: string;
  monto?: string;
}

export interface Acto {
  que: "creo" | "cargo" | "cambio" | "borro" | "restauro" | "saco";
  gasto: string | null;
  pago: string | null;
  antes: Foto | null;
  despues: Foto | null;
}

export interface Destinatario {
  miembro: string;
  gastos: boolean;
  cambios: boolean;
  pagos: boolean;
  montos: boolean;
  /** Cómo se llama cada uno entre sus personas. */
  miembros: { id: string; nombre: string; persona: string | null }[];
  personas: { id: string; nombre: string }[];
  dispositivos: string[];
}

/** Lo que devuelve `tomar_avisos`. Sin nada que mandar viene solo `para`, vacío. */
export interface Tomado {
  grupo?: string;
  quien?: string;
  actividad?: Acto[];
  para: Destinatario[];
}

/** «$ 20.000», «US$ 40,50»: los centavos, solo si hay. */
export function enTexto(m: Money): string {
  const { int, dec } = splitDecimal(toDecimalString(m), 2);
  return `${m.currency === "ARS" ? "$" : "US$"}${NB}${int}${dec === "00" ? "" : `,${dec}`}`;
}

/** «$ 86.400 y US$ 40»: pesos y dólares no se suman. */
function sumados(ms: readonly Money[]): string {
  const por = new Map<string, Money>();
  for (const m of ms) por.set(m.currency, add(por.get(m.currency) ?? zero(m.currency), m));
  return [...por.values()]
    .filter((m) => !isZero(m))
    .sort((a, b) => (a.currency < b.currency ? -1 : 1))
    .map(enTexto)
    .join(" y ");
}

type Que = "cargo" | "cambio" | "borro" | "saco" | "restauro";
/** Lo que terminó pasando con un gasto o un pago. */
interface Hecho {
  que: Que;
  de: "gasto" | "pago";
  id: string;
  antes: Foto | null;
  despues: Foto | null;
}

/** Junta por gasto. Cargado y borrado, o borrado y recuperado, queda en nada. */
function juntar(actos: readonly Acto[]): Hecho[] {
  const por = new Map<string, Acto[]>();
  for (const a of actos) {
    const id = a.gasto ?? a.pago;
    if (id) por.set(id, [...(por.get(id) ?? []), a]);
  }
  return [...por].flatMap(([id, suyos]) => {
    const primero = suyos[0] as Acto;
    const ultimo = suyos.at(-1) as Acto;
    const { antes } = primero;
    const { despues } = ultimo;
    if (!antes && !despues) return [];
    const que: Que =
      antes && despues
        ? "cambio"
        : despues
          ? primero.que === "restauro"
            ? "restauro"
            : "cargo"
          : ultimo.que === "saco"
            ? "saco"
            : "borro";
    return [{ que, de: primero.gasto ? "gasto" : "pago", id, antes, despues }];
  });
}

const parteDe = (f: Foto, quien: string) =>
  dinero(f.partes?.find((p) => p.miembro === quien)?.monto ?? "0", f.moneda);
const totalDe = (f: Foto) => dinero(f.total ?? "0", f.moneda);
const montoDe = (f: Foto) => dinero(f.monto ?? "0", f.moneda);
const iguales = (a: Money, b: Money) => a.currency === b.currency && equals(a, b);

/** Lo que le mueve a `yo` el cambio de un gasto. El nombre, la fecha o a dónde va no le mueven nada. */
function queLeCambia(antes: Foto, despues: Foto, yo: string) {
  const pago = antes.pagado_por !== despues.pagado_por;
  return {
    parte: !iguales(parteDe(antes, yo), parteDe(despues, yo)),
    pago,
    // si lo pagaste vos, lo que te deben sale del total
    total: !pago && despues.pagado_por === yo && !iguales(totalDe(antes), totalDe(despues)),
    // entra de a una por mes: lo que se deben hoy es otra cosa
    cuotas: (antes.cantidad ?? 1) !== (despues.cantidad ?? 1),
  };
}

/** Si a `yo` le toca: es parte de eso y le mueve algo. */
function leToca(h: Hecho, yo: string): boolean {
  const fotos = [h.antes, h.despues].filter((f): f is Foto => !!f);
  if (h.de === "pago") {
    if (!fotos.some((f) => f.de === yo || f.a === yo)) return false;
    const { antes, despues } = h;
    return (
      !antes ||
      !despues ||
      antes.de !== despues.de ||
      antes.a !== despues.a ||
      !iguales(montoDe(antes), montoDe(despues))
    );
  }
  if (!fotos.some((f) => f.pagado_por === yo || !isZero(parteDe(f, yo)))) return false;
  return (
    !h.antes ||
    !h.despues ||
    Object.values(queLeCambia(h.antes, h.despues, yo)).some((cambio) => cambio)
  );
}

const VER_PARTE = "Abrí Financitapp para ver tu parte";
const VER_CUANTO = "Abrí Financitapp para ver cuánto";
const RECUPERABLE = "Lo podés recuperar por 7 días";
const VERBO: Record<Que, string> = {
  cargo: "cargó",
  cambio: "cambió",
  borro: "borró",
  saco: "sacó",
  restauro: "recuperó",
};

interface Contexto {
  yo: string;
  /** Quién lo hizo, como lo llama quien recibe. */
  otro: string;
  nombre: (miembro: string | undefined) => string;
  montos: boolean;
}

const cortado = (s: string) => (s.length > 80 ? `${s.slice(0, 79).trimEnd()}…` : s);

function deUnGasto(h: Hecho, c: Contexto): Pick<Aviso, "titulo" | "texto"> {
  const f = (h.despues ?? h.antes) as Foto;
  const titulo = `${c.otro} ${VERBO[h.que]} ${cortado(f.descripcion ?? "un gasto")}${h.que === "saco" ? " del grupo" : ""}`;
  const mia = parteDe(f, c.yo);
  const parte = enTexto(mia);

  if (h.que === "borro")
    return {
      titulo,
      texto: c.montos && !isZero(mia) ? `Tu parte era ${parte}. ${RECUPERABLE}` : RECUPERABLE,
    };
  // lo que se sacó no se recupera: quedó como todo de quien lo pagó
  if (h.que === "saco")
    return { titulo, texto: c.montos && !isZero(mia) ? `Tu parte era ${parte}` : VER_PARTE };
  if (h.que === "restauro")
    return {
      titulo,
      texto: !c.montos
        ? VER_PARTE
        : isZero(mia)
          ? "Vuelve a contar en lo que comparten"
          : `Tu parte vuelve a ser ${parte}`,
    };
  if (h.que === "cargo") {
    if (!c.montos) return { titulo, texto: VER_PARTE };
    const cuotas = (f.cantidad ?? 1) > 1 ? ` en ${f.cantidad} cuotas` : "";
    const total = `${enTexto(totalDe(f))}${cuotas}`;
    if (f.pagado_por !== c.yo) return { titulo, texto: `${total}, tu parte es ${parte}` };
    const pagaste = `${total}, los pagaste vos`;
    return { titulo, texto: isZero(mia) ? pagaste : `${pagaste}. Tu parte es ${parte}` };
  }

  const antes = h.antes as Foto;
  const cambia = queLeCambia(antes, f, c.yo);
  const era = parteDe(antes, c.yo);
  const quien = f.pagado_por === c.yo ? "pagaste vos" : `pagó ${c.nombre(f.pagado_por)}`;
  const frases = [
    c.montos &&
      cambia.parte &&
      (isZero(era)
        ? `Ahora tu parte es ${parte}`
        : isZero(mia)
          ? `Tu parte era ${enTexto(era)} y ahora no te toca nada`
          : `Tu parte pasó de ${enTexto(era)} a ${parte}`),
    c.montos &&
      cambia.total &&
      !cambia.parte &&
      `El total pasó de ${enTexto(totalDe(antes))} a ${enTexto(totalDe(f))}`,
    cambia.pago && `Ahora figura que ${quien}`,
    cambia.cuotas &&
      ((f.cantidad ?? 1) > 1 ? `Ahora va en ${f.cantidad} cuotas` : "Ahora va en un solo pago"),
  ].filter((x): x is string => !!x);
  return { titulo, texto: frases.join(". ") || VER_PARTE };
}

function deUnPago(h: Hecho, c: Contexto): Pick<Aviso, "titulo" | "texto"> {
  const f = (h.despues ?? h.antes) as Foto;
  const monto = enTexto(montoDe(f));
  const con = (s: string, sin = s) => (c.montos ? `${s} ${monto}` : sin);
  const mePaso = f.a === c.yo;
  const suya = c.nombre(mePaso ? f.de : f.a);
  switch (h.que) {
    case "cargo": {
      // casi siempre lo carga quien pasó la plata
      const titulo = mePaso
        ? suya === c.otro
          ? con(`${c.otro} te pagó`, `${c.otro} te pagó plata`)
          : con(`${c.otro} anotó que ${suya} te pagó`, `${c.otro} anotó que ${suya} te pagó plata`)
        : suya === c.otro
          ? con(`${c.otro} anotó que le pagaste`, `${c.otro} anotó que le pagaste plata`)
          : con(
              `${c.otro} anotó que le pagaste a ${suya}`,
              `${c.otro} anotó que le pagaste plata a ${suya}`,
            );
      return { titulo, texto: c.montos ? "Ya está anotado en lo que comparten" : VER_CUANTO };
    }
    case "cambio":
      return {
        titulo: `${c.otro} cambió un pago`,
        texto: con(
          `Ahora figura que ${mePaso ? `${suya} te pagó` : `le pagaste a ${suya}`}`,
          VER_CUANTO,
        ),
      };
    case "borro":
    case "saco":
      return {
        titulo: con(`${c.otro} borró un pago de`, `${c.otro} borró un pago`),
        texto: RECUPERABLE,
      };
    case "restauro":
      return {
        titulo: con(`${c.otro} recuperó un pago de`, `${c.otro} recuperó un pago`),
        texto: "Vuelve a contar en lo que comparten",
      };
  }
}

/** Más de una cosa en el mismo rato. */
function deVarios(hs: readonly Hecho[], c: Contexto): Pick<Aviso, "titulo" | "texto"> {
  const son = (de: Hecho["de"], que: Que) => hs.filter((h) => h.de === de && h.que === que).length;
  const partes = (["gasto", "pago"] as const).flatMap((de) =>
    (["cargo", "cambio", "borro", "saco", "restauro"] as const).flatMap((que) => {
      const n = son(de, que);
      const verbo = de === "pago" && que === "cargo" ? "anotó" : VERBO[que];
      const de_que = que === "saco" ? " del grupo" : "";
      return n ? [`${verbo} ${n === 1 ? "un" : n} ${de}${n === 1 ? "" : "s"}${de_que}`] : [];
    }),
  );
  if (partes.length > 1) {
    const lista = `${partes.slice(0, -1).join(", ")} y ${partes.at(-1)}`;
    return {
      titulo: `${c.otro} hizo ${hs.length} cambios en lo que comparten`,
      texto: `${lista.charAt(0).toUpperCase()}${lista.slice(1)}`,
    };
  }
  const titulo = `${c.otro} ${partes[0]}`;
  const { de, que } = hs[0] as Hecho;
  if (que === "borro") return { titulo, texto: "Los podés recuperar por 7 días" };
  if (de === "pago") return { titulo, texto: VER_CUANTO };
  if (que !== "cargo" || !c.montos) return { titulo, texto: VER_PARTE };
  const fotos = hs.map((h) => h.despues as Foto);
  const mias = sumados(fotos.map((f) => parteDe(f, c.yo)));
  return {
    titulo,
    texto: `Suman ${sumados(fotos.map(totalDe))}${mias ? `, tu parte es ${mias}` : ""}`,
  };
}

/** El aviso para una persona, o null si no le toca nada o no lo quiere. `origen`: `https://financitapp.com`. */
export function avisoPara(t: Tomado, d: Destinatario, origen: string): Aviso | null {
  const { grupo = "", quien = "", actividad = [] } = t;
  // lo que hiciste vos no te llega nunca
  if (d.miembro === quien) return null;
  const nombre = (id: string | undefined) =>
    d.miembros.find((m) => m.id === id)?.nombre ?? "otra persona";
  const persona = d.miembros.find((m) => m.id === quien)?.persona;
  const pantalla = `${origen}${(persona && direccionDe(d.personas, persona)) || "/"}`;
  const c: Contexto = { yo: d.miembro, otro: nombre(quien), nombre, montos: d.montos };

  const quiere = (h: Hecho) =>
    h.de === "pago" ? d.pagos : h.que === "cargo" ? d.gastos : d.cambios;
  const hechos = juntar(actividad).filter((h) => leToca(h, d.miembro) && quiere(h));
  const [uno] = hechos;
  if (!uno) {
    if (!d.gastos || !actividad.some((a) => a.que === "creo")) return null;
    return {
      titulo: `${c.otro} armó un grupo con vos`,
      texto: "Lo que cargue cualquiera de los dos lo ven los dos",
      abre: pantalla,
      tag: grupo,
    };
  }
  if (hechos.length > 1) return { ...deVarios(hechos, c), abre: pantalla, tag: grupo };
  if (uno.de === "gasto")
    return { ...deUnGasto(uno, c), abre: `${pantalla}#gasto=${uno.id}`, tag: uno.id };
  return {
    ...deUnPago(uno, c),
    // un pago borrado se recupera desde Actividad
    abre: uno.que === "borro" ? `${pantalla}#actividad` : pantalla,
    tag: uno.id,
  };
}
