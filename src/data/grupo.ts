/**
 * El grupo: gastos con alguien que tiene su propia cuenta (docs/plan-multiusuario.md, etapa 5, con el contrato de cada función).
 *
 * El gasto se guarda una vez, sin punto de vista, y cada miembro tiene su fila, con `gasto_id` y su parte en `mi_parte`: en
 * `movimientos` si es de una vez y en `planes_de_cuotas` si es en cuotas. Lo compartido se escribe solo con estas funciones, que en la base van todo junto o nada: la cache cambia en el
 * acto y, si la base rechaza, vuelve atrás y se tira una `FallaDeGrupo`. Para deshacer: lo nuevo se borra, lo borrado o sacado
 * se restaura y un cambio se vuelve a guardar como estaba, siempre con la versión que devolvió la función.
 */
import type { QueryClient } from "@tanstack/react-query";
import {
  type Fecha,
  type Mes,
  type Money,
  type ParteDeGrupo,
  sumarMeses,
  toDecimalString,
  zero,
} from "../domain";
import { aplicar, borrar, type Cambio, crear, editar, nuevaId } from "./cambios";
import type { Database } from "./database.types";
import { claveDeTabla } from "./lista";
import { CLAVE_PAPELERA } from "./papelera";
import { supabase } from "./supabase";
import type { Fila, Tabla } from "./tablas";

export * from "./grupoCuenta";

// Los errores ----------------------------------------------------------------------------------------------------------

const CODIGOS = [
  "no_encontrado",
  "borrado",
  "version",
  "importe",
  "mes",
  "antes_del_arranque",
  "cuotas",
  "partes",
  "sin_dividir",
  "sin_cuenta",
  "ya_hay_grupo",
  "ya_en_el_grupo",
  "vino_del_banco",
  "repetido",
  "vencido",
  "pago_ya_usado",
  "no_pagaste",
] as const;
export type CodigoDeGrupo = (typeof CODIGOS)[number] | "no_se_pudo";

/** Lo que contestó la base. `detalle`: la versión que hay («version») o el id del gasto o grupo que ya estaba. */
export class FallaDeGrupo extends Error {
  readonly codigo: CodigoDeGrupo;
  readonly detalle: string | null;
  constructor(codigo: CodigoDeGrupo, detalle: string | null = null) {
    super(codigo);
    this.codigo = codigo;
    this.detalle = detalle;
  }
}

type Funciones = Database["public"]["Functions"];
/** Los mismos argumentos, con la plata como texto: nunca pasa por un float. */
type Args<F extends keyof Funciones> = {
  [K in keyof Funciones[F]["Args"]]: Funciones[F]["Args"][K] | string | null;
};

async function llamar<F extends keyof Funciones>(
  f: F,
  args: Args<F>,
): Promise<Funciones[F]["Returns"]> {
  // biome-ignore lint/suspicious/noExplicitAny: los tipos generados piden `number` para la plata y no aceptan null
  const { data, error } = await (supabase as any).rpc(f, args);
  if (!error) return data;
  const codigo = CODIGOS.find((c) => c === error.message);
  throw codigo
    ? new FallaDeGrupo(codigo, error.details || null)
    : new FallaDeGrupo("no_se_pudo", error.message);
}

/** Lo que puede cambiar con cualquiera de estas funciones, en tu cuenta. */
const TOCA: Tabla[] = [
  "gastos_de_grupo",
  "partes",
  "pagos_de_grupo",
  "mis_pagos_de_grupo",
  "actividad_de_grupo",
  "movimientos",
  "planes_de_cuotas",
];

/** Cambia la cache, llama a la función y al final revalida todo lo del grupo, también si falló (otro lo pudo haber cambiado). */
async function cambiar<R>(
  qc: QueryClient,
  cambios: readonly Cambio[],
  pedir: () => Promise<R>,
): Promise<R> {
  try {
    return await aplicar(qc, cambios, pedir);
  } finally {
    const tocadas = new Set(cambios.map((c) => c.tabla));
    for (const t of TOCA)
      if (!tocadas.has(t)) void qc.invalidateQueries({ queryKey: claveDeTabla(t) });
    void qc.invalidateQueries({ queryKey: CLAVE_PAPELERA });
  }
}

// El grupo -------------------------------------------------------------------------------------------------------------

/** Arma el grupo con esa persona, que ya creó su cuenta con tu invitación. Devuelve su id. */
export async function crearGrupo(
  qc: QueryClient,
  nombre: string,
  persona: string,
  desde: Mes,
): Promise<string> {
  const id = await llamar("crear_grupo", { p_nombre: nombre, p_persona: persona, p_desde: desde });
  for (const t of ["grupos", "miembros", "fichas_de_miembros", "actividad_de_grupo"] as const)
    void qc.invalidateQueries({ queryKey: claveDeTabla(t) });
  return id;
}

/** Tu lugar en un grupo, con el id de tu usuario (`sesionActual()`). */
export const miMiembro = (
  miembros: readonly Fila<"miembros">[],
  grupo: string,
  usuario: string,
): string | undefined => miembros.find((m) => m.grupo_id === grupo && m.usuario_id === usuario)?.id;

// Un gasto -------------------------------------------------------------------------------------------------------------

export interface GastoAGuardar {
  /** `nuevaId()` si es nuevo. */
  id: string;
  grupo: string;
  descripcion: string;
  fecha: Fecha;
  hora: string | null;
  total: Money;
  /** El miembro que pagó. */
  pagadoPor: string;
  /** El mes en que suma, para todos: el de la fecha, o el que se eligió si es del mes. En cuotas, el de la primera. */
  mes: Mes;
  /** Si no, es del mes: algo que todavía no se pagó (crédito) o en cuotas. */
  esDaily: boolean;
  /** 1, una vez. Más: en cuotas, sin Daily ni «Solo mío». */
  cuotas: number;
  /** Las de `dividirEnGrupo`. */
  partes: readonly ParteDeGrupo[];
  /** Lo tuyo, que el otro no ve. Va siempre completo: lo que falta queda vacío. */
  medio: string | null;
  canal: string | null;
  nota: string | null;
}

export interface ContextoDelGasto {
  /** Tu miembro (`miMiembro`). */
  yo: string;
  fichas: readonly Fila<"fichas_de_miembros">[];
  /** El mes en que arrancó el grupo: hace falta para pasar una compra en cuotas que ya estaba en curso. */
  desde?: Mes;
  /** El gasto como estaba al abrirlo, con sus partes. Sin esto, es nuevo. */
  antes?: { gasto: Fila<"gastos_de_grupo">; partes: readonly Fila<"partes">[] };
  /** Tu fila: la del gasto que se edita o, en uno nuevo, la que ya tenías (un movimiento o una compra en cuotas). */
  mia?: MiFila;
}

/** Tu fila de un gasto: un movimiento o, en cuotas, un plan. */
export type MiFila = Fila<"movimientos"> | Fila<"planes_de_cuotas">;
export const esPlan = (f: MiFila): f is Fila<"planes_de_cuotas"> => "primer_mes" in f;
const borrarMia = (f: MiFila): Cambio =>
  esPlan(f) ? borrar("planes_de_cuotas", f) : borrar("movimientos", f);

/** Una compra que ya se dividía cuando arrancó el grupo: hasta qué mes queda en la cuenta de antes (lo mismo que en la base). */
function antesHasta(p: Fila<"planes_de_cuotas"> | null, en: ContextoDelGasto): Mes | null {
  if (!p || en.antes) return p?.antes_hasta ?? null;
  const yaSeDividia = p.pagado_por !== null || p.reparto !== "mio";
  return yaSeDividia && en.desde && p.primer_mes < en.desde ? sumarMeses(en.desde, -1) : null;
}

/** Cómo queda tu fila: lo mismo que hace `sincronizar_gasto` en la base. Null si no pagaste ni te toca nada. */
export function miFilaDe(x: GastoAGuardar, en: ContextoDelGasto): MiFila | null {
  const { yo } = en;
  const mia = x.partes.find((p) => p.miembro === yo);
  const pagueYo = x.pagadoPor === yo;
  if (!mia && !pagueYo) return null;
  const ficha = (m: string) => en.fichas.find((f) => f.miembro_id === m)?.persona_id ?? m;
  const participan = x.partes.map((p) => p.miembro).filter((m) => m !== yo);
  const con = participan.filter((m) => m !== x.pagadoPor).sort();
  const reparto = pagueYo
    ? con.length > 1
      ? "varios"
      : mia
        ? "mitad"
        : "otro"
    : !participan.length
      ? "mio"
      : con.length
        ? "varios"
        : "mitad";
  const seDivide = reparto === "mitad" || reparto === "varios";
  const comun = {
    id: en.mia?.id ?? nuevaId(),
    origen: en.mia?.origen ?? "manual",
    origen_ref: en.mia?.origen_ref ?? null,
    created_at: en.mia?.created_at ?? new Date().toISOString(),
    descripcion: x.descripcion.trim(),
    moneda: x.total.currency,
    pagado_por: pagueYo ? null : ficha(x.pagadoPor),
    reparto,
    reparto_con: con.map(ficha),
    gasto_id: x.id,
    mi_parte: toDecimalString(mia?.monto ?? zero(x.total.currency)),
    medio_id: pagueYo ? x.medio : null,
    canal: pagueYo ? x.canal : null,
    nota: x.nota,
  };
  if (x.cuotas > 1) {
    const era = en.mia && esPlan(en.mia) ? en.mia : null;
    return {
      ...comun,
      fecha_compra: x.fecha,
      total: toDecimalString(x.total),
      cantidad: x.cuotas,
      primer_mes: x.mes,
      antes_hasta: antesHasta(era, en),
    };
  }
  return {
    ...comun,
    operacion_id: null,
    tipo: "gasto",
    estado: "confirmado",
    fecha: x.fecha,
    hora: x.hora,
    monto: toDecimalString(x.total),
    solo_mio: seDivide && mia?.solo ? toDecimalString(mia.solo) : null,
    es_daily: x.esDaily,
    mes_impacto: x.mes,
  };
}

/** Lo que cambia en la cache al guardar un gasto. */
export function cambiosDeGasto(x: GastoAGuardar, en: ContextoDelGasto): Cambio[] {
  const { antes, mia } = en;
  const compartido = {
    descripcion: x.descripcion.trim(),
    fecha: x.fecha,
    hora: x.hora,
    total: toDecimalString(x.total),
    moneda: x.total.currency,
    pagado_por: x.pagadoPor,
    mes: x.mes,
    es_daily: x.esDaily,
    cantidad: x.cuotas,
  };
  const cambios: Cambio[] = [
    antes
      ? editar("gastos_de_grupo", antes.gasto, compartido)
      : crear("gastos_de_grupo", {
          ...compartido,
          id: x.id,
          grupo_id: x.grupo,
          saldado_hasta: null,
          version: 1,
          borrado_at: null,
          created_at: new Date().toISOString(),
        }),
    ...(antes?.partes ?? []).map((p) => borrar("partes", p)),
    ...x.partes.map((p) =>
      crear("partes", {
        gasto_id: x.id,
        miembro_id: p.miembro,
        grupo_id: x.grupo,
        monto: toDecimalString(p.monto),
        solo: p.solo && toDecimalString(p.solo),
      }),
    ),
  ];
  const fila = miFilaDe(x, en);
  // si cambia de una vez a cuotas (o al revés), tu fila se muda de tabla con el mismo id
  const sigue = fila && mia && esPlan(fila) === esPlan(mia);
  if (sigue && esPlan(mia) && esPlan(fila)) cambios.push(editar("planes_de_cuotas", mia, fila));
  else if (sigue && !esPlan(mia) && !esPlan(fila)) cambios.push(editar("movimientos", mia, fila));
  else {
    if (mia) cambios.push(borrarMia(mia));
    if (fila)
      cambios.push(esPlan(fila) ? crear("planes_de_cuotas", fila) : crear("movimientos", fila));
  }
  return cambios;
}

/**
 * Carga un gasto o lo cambia, para todos. Devuelve la versión que queda. Con `repetido` se guarda igual después del aviso de que ya
 * hay uno parecido.
 */
export function guardarGasto(
  qc: QueryClient,
  x: GastoAGuardar,
  en: ContextoDelGasto,
  repetido = false,
): Promise<number> {
  const cambios = cambiosDeGasto(x, en);
  const mia = cambios.find(
    (c) => (c.tabla === "movimientos" || c.tabla === "planes_de_cuotas") && c.tipo === "crear",
  );
  const nace = mia?.tipo === "crear" ? (mia.fila as MiFila).id : null;
  return cambiar(qc, cambios, () =>
    llamar("guardar_gasto", {
      p_id: x.id,
      p_grupo: x.grupo,
      p_version: en.antes?.gasto.version ?? null,
      p_descripcion: x.descripcion,
      p_fecha: x.fecha,
      p_hora: x.hora,
      p_total: toDecimalString(x.total),
      p_moneda: x.total.currency,
      p_pagado_por: x.pagadoPor,
      p_mes: x.mes,
      p_es_daily: x.esDaily,
      p_partes: x.partes.map((p) => ({
        miembro: p.miembro,
        monto: toDecimalString(p.monto),
        solo: p.solo && toDecimalString(p.solo),
      })),
      p_movimiento: en.antes ? null : (en.mia?.id ?? nace),
      p_medio: x.medio,
      p_canal: x.canal,
      p_nota: x.nota,
      p_repetido: repetido,
      p_cantidad: x.cuotas,
    }),
  );
}

const SOLO: Partial<Fila<"movimientos">> = {
  reparto: "mio",
  reparto_con: [],
  solo_mio: null,
  mi_parte: null,
};
const AUTOMATICOS = ["mail_mp", "mail_modo", "mail_santander", "apple_pay", "mercado_pago"];
/** Si al borrar el gasto tu fila vuelve a Confirmaciones: lo pagaste vos y ese pago llegó solo. */
export const vuelveAConfirmar = (f: MiFila | undefined) =>
  !!f && f.pagado_por === null && AUTOMATICOS.includes(f.origen);

function quitar(
  qc: QueryClient,
  g: Fila<"gastos_de_grupo">,
  mia: MiFila | undefined,
  sacar: boolean,
): Promise<number> {
  const cambios: Cambio[] = [
    editar("gastos_de_grupo", g, { borrado_at: new Date().toISOString() }),
  ];
  if (mia && mia.pagado_por === null && sacar)
    cambios.push(
      esPlan(mia)
        ? editar("planes_de_cuotas", mia, { reparto: "mio", reparto_con: [], mi_parte: null })
        : editar("movimientos", mia, SOLO),
    );
  // en cuotas, el que vuelve a Confirmaciones llega al revalidar
  else if (mia && !esPlan(mia) && vuelveAConfirmar(mia))
    cambios.push(editar("movimientos", mia, { ...SOLO, es_daily: false, estado: "a_confirmar" }));
  else if (mia) cambios.push(borrarMia(mia));
  return cambiar(qc, cambios, () =>
    llamar(sacar ? "sacar_del_grupo" : "borrar_gasto", { p_id: g.id, p_version: g.version }),
  );
}

/**
 * Lo borra para todos: 7 días en la papelera de cada uno. Si lo pagaste vos y ese pago vino del banco, además vuelve a tus
 * Confirmaciones. `mia`: tu fila del gasto.
 */
export const borrarGasto = (qc: QueryClient, g: Fila<"gastos_de_grupo">, mia?: MiFila) =>
  quitar(qc, g, mia, false);

/** Deja de ser del grupo y queda como todo de quien lo pagó. */
export const sacarDelGrupo = (qc: QueryClient, g: Fila<"gastos_de_grupo">, mia?: MiFila) =>
  quitar(qc, g, mia, true);

/** Devuelve al grupo un gasto borrado o sacado. Si ya había vuelto, no hace nada. */
export const restaurarGasto = (qc: QueryClient, id: string) =>
  cambiar(qc, [], () => llamar("restaurar_gasto", { p_id: id }));

/**
 * El otro ya había cargado algo que pagaste vos y ahora te llegó ese pago (`llego`): tu fila pasa a ser esa, en lugar de la que
 * te habían creado (`era`).
 */
export function ligarPago(qc: QueryClient, era: MiFila, llego: Fila<"movimientos">): Promise<void> {
  const pedir = () => llamar("ligar_pago", { p_gasto: era.gasto_id ?? "", p_movimiento: llego.id });
  if (esPlan(era)) {
    const queda: Fila<"planes_de_cuotas"> = {
      ...era,
      id: llego.id,
      origen: llego.origen,
      origen_ref: llego.origen_ref,
      created_at: llego.created_at,
      nota: era.nota ?? llego.nota,
      medio_id: llego.medio_id ?? era.medio_id,
      canal: llego.canal ?? era.canal,
    };
    const cambios = [
      borrar("planes_de_cuotas", era),
      borrar("movimientos", llego),
      crear("planes_de_cuotas", queda),
    ];
    return cambiar(qc, cambios, pedir);
  }
  const queda: Fila<"movimientos"> = {
    ...era,
    id: llego.id,
    origen: llego.origen,
    origen_ref: llego.origen_ref,
    created_at: llego.created_at,
    nota: era.nota ?? llego.nota,
    medio_id: llego.medio_id ?? era.medio_id,
    canal: llego.canal ?? era.canal,
  };
  return cambiar(qc, [borrar("movimientos", era), editar("movimientos", llego, queda)], pedir);
}

// Un pago entre los dos ------------------------------------------------------------------------------------------------

export interface PagoAGuardar {
  id: string;
  grupo: string;
  /** De qué miembro a cuál. */
  de: string;
  a: string;
  monto: Money;
  fecha: Fecha;
  /** Lo que ves solo vos: la cuenta donde entró o de donde salió, y tu nota. Van siempre completos, o se pierden. */
  medio: string | null;
  nota: string | null;
}

/** Carga un pago o cambia el que estaba (`antes`, y `mio`: lo tuyo de ese pago). Devuelve la versión que queda. */
export function guardarPago(
  qc: QueryClient,
  x: PagoAGuardar,
  antes?: Fila<"pagos_de_grupo">,
  mio?: Fila<"mis_pagos_de_grupo">,
): Promise<number> {
  const datos = {
    de: x.de,
    a: x.a,
    monto: toDecimalString(x.monto),
    moneda: x.monto.currency,
    fecha: x.fecha,
  };
  const tuyo = { medio_id: x.medio, nota: x.nota?.trim() || null };
  const vacio = !tuyo.medio_id && !tuyo.nota;
  const cambio = antes
    ? editar("pagos_de_grupo", antes, datos)
    : crear("pagos_de_grupo", {
        ...datos,
        id: x.id,
        grupo_id: x.grupo,
        version: 1,
        borrado_at: null,
        created_at: new Date().toISOString(),
      });
  const privado = mio
    ? [vacio ? borrar("mis_pagos_de_grupo", mio) : editar("mis_pagos_de_grupo", mio, tuyo)]
    : vacio
      ? []
      : [
          crear("mis_pagos_de_grupo", {
            ...tuyo,
            pago_id: x.id,
            created_at: new Date().toISOString(),
          }),
        ];
  return cambiar(qc, [cambio, ...privado], () =>
    llamar("guardar_pago", {
      p_id: x.id,
      p_grupo: x.grupo,
      p_version: antes?.version ?? null,
      p_de: x.de,
      p_a: x.a,
      p_monto: datos.monto,
      p_moneda: datos.moneda,
      p_fecha: x.fecha,
      p_nota: tuyo.nota,
      p_medio: tuyo.medio_id,
    }),
  );
}

export const borrarPago = (qc: QueryClient, p: Fila<"pagos_de_grupo">) =>
  cambiar(qc, [editar("pagos_de_grupo", p, { borrado_at: new Date().toISOString() })], () =>
    llamar("borrar_pago", { p_id: p.id, p_version: p.version }),
  );

export const restaurarPago = (qc: QueryClient, id: string) =>
  cambiar(qc, [], () => llamar("restaurar_pago", { p_id: id }));
