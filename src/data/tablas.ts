import type { Database, Tables } from "./database.types";

/**
 * Las tablas que lee el front, con la forma en que viajan y se guardan en la cache: la plata como texto
 * (`monto::text`), nunca como `number`. Así una fila se persiste en IndexedDB tal cual y no pierde un centavo;
 * recién la pantalla la pasa a `Money` con el motor (ver `motor.ts`).
 */
export type Tabla =
  | "monedas"
  | "perfiles"
  | "personas"
  | "medios_de_pago"
  | "cierres_de_tarjeta"
  | "movimientos"
  | "fijos"
  | "fijo_montos"
  | "contratos"
  | "planes_de_cuotas"
  | "pagos_entre_personas"
  | "clientes"
  | "facturas"
  | "plataformas"
  | "activos"
  | "operaciones"
  | "cotizaciones"
  | "precios"
  | "cuentas"
  | "saldos"
  | "precios_mensuales"
  | "plazos_fijos"
  | "buzones"
  | "avisos_del_banco"
  | "mp_reglas"
  | "pagos_mp"
  | "sincronizaciones"
  | "invitaciones"
  | "grupos"
  | "miembros"
  | "fichas_de_miembros"
  | "gastos_de_grupo"
  | "partes"
  | "pagos_de_grupo"
  | "actividad_de_grupo"
  | "historial_de_grupo"
  | "mis_pagos_de_grupo";

/** Columnas de plata o cantidades (`numeric`): se leen con `::text` y se escriben como string. */
interface Dinero {
  movimientos: "monto" | "solo_mio" | "mi_parte";
  avisos_del_banco: "monto";
  pagos_mp: "monto";
  fijo_montos: "monto";
  planes_de_cuotas: "total" | "mi_parte";
  pagos_entre_personas: "monto";
  facturas: "monto" | "tipo_cambio" | "impuestos";
  operaciones: "cantidad" | "monto" | "comision" | "tipo_cambio" | "cantidad_destino";
  cotizaciones: "tasa";
  precios: "precio";
  saldos: "monto";
  precios_mensuales: "precio";
  plazos_fijos: "cantidad" | "tasa";
  gastos_de_grupo: "total";
  partes: "monto" | "solo";
  pagos_de_grupo: "monto";
  historial_de_grupo: "total" | "deuda";
}
type DineroDe<T extends Tabla> = T extends keyof Dinero ? Dinero[T] : never;

/** Lo que no viaja al front: el dueño lo pone la base (`auth.uid()`) y `updated_at`, el trigger. */
type Oculta = "owner_id" | "updated_at";

/** Lo que ponen solo las funciones del grupo (`grupo.ts`): viene de la base, y una fila que arma la app no lo lleva. */
interface DeLaBase {
  movimientos: "gasto_id" | "mi_parte";
  planes_de_cuotas: "gasto_id" | "mi_parte" | "antes_hasta";
}
type DeLaBaseDe<T extends Tabla> = T extends keyof DeLaBase ? DeLaBase[T] : never;

type Valor<T extends Tabla, K extends keyof Tables<T>> =
  K extends DineroDe<T> ? (null extends Tables<T>[K] ? string | null : string) : Tables<T>[K];

/** Funciones internas de la base que reciben una fila (`vino_del_banco`): Supabase las da como columnas, pero no se pueden leer. */
type DeTabla = Database["public"]["Tables"];
type Calculada<T extends Tabla> = T extends keyof DeTabla ? DeTabla[T]["ComputedFields"] : never;

/** Una fila como la ve el front: sin `owner_id` ni `updated_at`, y la plata como texto. */
export type Fila<T extends Tabla> = {
  [K in Exclude<keyof Tables<T>, Oculta | DeLaBaseDe<T> | Calculada<T>>]: Valor<T, K>;
} & {
  [K in keyof Tables<T> & DeLaBaseDe<T>]?: Valor<T, K>;
};

type Columnas<T extends Tabla> = Record<keyof Fila<T>, 0 | 1>;

/**
 * Columnas de cada tabla (1 = plata, se lee con `::text`). El tipo obliga a que estén todas y ninguna de más:
 * si una migración suma una columna y se regeneran los tipos, esto no compila hasta sumarla acá.
 */
const COLUMNAS: { [T in Tabla]: Columnas<T> } = {
  monedas: { codigo: 0, nombre: 0, decimales: 0, es_cripto: 0 },
  perfiles: {
    id: 0,
    nombre: 0,
    moneda_vista: 0,
    monotributo_categoria: 0,
    created_at: 0,
  },
  personas: {
    id: 0,
    nombre: 0,
    cuenta: 0,
    daily_suma_a_cuenta: 0,
    boton_rapido: 0,
    orden: 0,
    borrada_at: 0,
    origen: 0,
    origen_ref: 0,
    created_at: 0,
  },
  medios_de_pago: {
    id: 0,
    nombre: 0,
    tipo: 0,
    banco: 0,
    dia_cierre: 0,
    cierre_ultimo: 0,
    dia_vencimiento: 0,
    orden: 0,
    borrado_at: 0,
    cuenta_id: 0,
    created_at: 0,
  },
  cierres_de_tarjeta: { medio_id: 0, mes: 0, cierre: 0, vencimiento: 0, created_at: 0 },
  movimientos: {
    id: 0,
    tipo: 0,
    descripcion: 0,
    fecha: 0,
    hora: 0,
    monto: 1,
    moneda: 0,
    medio_id: 0,
    pagado_por: 0,
    reparto: 0,
    reparto_con: 0,
    solo_mio: 1,
    gasto_id: 0,
    mi_parte: 1,
    es_daily: 0,
    mes_impacto: 0,
    estado: 0,
    origen: 0,
    origen_ref: 0,
    nota: 0,
    operacion_id: 0,
    canal: 0,
    created_at: 0,
  },
  fijos: {
    id: 0,
    tipo: 0,
    descripcion: 0,
    grupo: 0,
    moneda: 0,
    dia_pago: 0,
    medio_id: 0,
    pagado_por: 0,
    reparto: 0,
    reparto_con: 0,
    desde: 0,
    hasta: 0,
    orden: 0,
    origen: 0,
    origen_ref: 0,
    meses: 0,
    canal: 0,
    suma_pagos: 0,
    created_at: 0,
  },
  fijo_montos: { id: 0, fijo_id: 0, mes: 0, monto: 1, solo_ese_mes: 0, created_at: 0 },
  contratos: {
    id: 0,
    fijo_id: 0,
    desde: 0,
    meses: 0,
    ajuste_cada: 0,
    indice: 0,
    created_at: 0,
  },
  planes_de_cuotas: {
    id: 0,
    descripcion: 0,
    fecha_compra: 0,
    total: 1,
    moneda: 0,
    cantidad: 0,
    primer_mes: 0,
    gasto_id: 0,
    mi_parte: 1,
    antes_hasta: 0,
    medio_id: 0,
    pagado_por: 0,
    reparto: 0,
    reparto_con: 0,
    origen: 0,
    origen_ref: 0,
    nota: 0,
    canal: 0,
    created_at: 0,
  },
  pagos_entre_personas: {
    id: 0,
    persona_id: 0,
    sentido: 0,
    monto: 1,
    moneda: 0,
    fecha: 0,
    medio_id: 0,
    nota: 0,
    origen: 0,
    origen_ref: 0,
    created_at: 0,
  },
  clientes: { id: 0, nombre: 0, pais: 0, borrado_at: 0, origen: 0, origen_ref: 0, created_at: 0 },
  facturas: {
    id: 0,
    cliente_id: 0,
    tipo: 0,
    numero: 0,
    descripcion: 0,
    fecha: 0,
    fecha_cobro: 0,
    monto: 1,
    moneda: 0,
    tipo_cambio: 1,
    medio_id: 0,
    impuestos: 1,
    razon_social: 0,
    cuit: 0,
    nota: 0,
    origen: 0,
    origen_ref: 0,
    created_at: 0,
  },
  plataformas: { id: 0, nombre: 0, tipo: 0, orden: 0, borrada_at: 0, created_at: 0 },
  activos: {
    id: 0,
    ticker: 0,
    nombre: 0,
    clase: 0,
    moneda: 0,
    logo_url: 0,
    ids_proveedor: 0,
    created_at: 0,
  },
  operaciones: {
    id: 0,
    plataforma_id: 0,
    tipo: 0,
    fecha: 0,
    activo_id: 0,
    cantidad: 1,
    monto: 1,
    moneda: 0,
    comision: 1,
    plataforma_destino_id: 0,
    cantidad_destino: 1,
    tipo_cambio: 1,
    origen: 0,
    origen_ref: 0,
    nota: 0,
    medio_id: 0,
    parte_de: 0,
    created_at: 0,
  },
  cotizaciones: { tipo: 0, de: 0, a: 0, fecha: 0, tasa: 1, fuente: 0, actualizada_at: 0 },
  precios: { activo_id: 0, fecha: 0, precio: 1, moneda: 0, fuente: 0, actualizada_at: 0 },
  cuentas: { id: 0, nombre: 0, tipo: 0, moneda: 0, orden: 0, borrada_at: 0, created_at: 0 },
  saldos: { id: 0, cuenta_id: 0, fecha: 0, monto: 1, created_at: 0 },
  precios_mensuales: { activo_id: 0, fecha: 0, precio: 1, moneda: 0, fuente: 0, actualizada_at: 0 },
  plazos_fijos: {
    id: 0,
    plataforma_id: 0,
    activo_id: 0,
    cantidad: 1,
    desde: 0,
    hasta: 0,
    tasa: 1,
    paga_en_id: 0,
    origen: 0,
    origen_ref: 0,
    nota: 0,
    created_at: 0,
  },
  buzones: {
    clave: 0,
    verificacion_link: 0,
    verificacion_codigo: 0,
    verificacion_de: 0,
    verificacion_at: 0,
    ultimo_at: 0,
    sin_leer_at: 0,
    created_at: 0,
  },
  avisos_del_banco: {
    id: 0,
    llego_at: 0,
    a_mano: 0,
    resultado: 0,
    nombre: 0,
    fecha: 0,
    monto: 1,
    moneda: 0,
  },
  sincronizaciones: { origen: 0, al_dia_at: 0, avisos: 0 },
  invitaciones: {
    id: 0,
    persona_id: 0,
    mail: 0,
    token: 0,
    vence_at: 0,
    enviada_at: 0,
    usada_at: 0,
    usuario_id: 0,
    created_at: 0,
  },
  grupos: { id: 0, nombre: 0, creado_por: 0, desde: 0, created_at: 0 },
  miembros: { id: 0, grupo_id: 0, usuario_id: 0, nombre: 0, created_at: 0 },
  fichas_de_miembros: { miembro_id: 0, persona_id: 0 },
  gastos_de_grupo: {
    id: 0,
    grupo_id: 0,
    descripcion: 0,
    fecha: 0,
    hora: 0,
    total: 1,
    moneda: 0,
    pagado_por: 0,
    cantidad: 0,
    mes: 0,
    es_daily: 0,
    saldado_hasta: 0,
    version: 0,
    borrado_at: 0,
    created_at: 0,
  },
  partes: { gasto_id: 0, miembro_id: 0, grupo_id: 0, monto: 1, solo: 1 },
  pagos_de_grupo: {
    id: 0,
    grupo_id: 0,
    de: 0,
    a: 0,
    monto: 1,
    moneda: 0,
    fecha: 0,
    version: 0,
    borrado_at: 0,
    created_at: 0,
  },
  mis_pagos_de_grupo: { pago_id: 0, medio_id: 0, nota: 0, created_at: 0 },
  historial_de_grupo: {
    id: 0,
    grupo_id: 0,
    fuente: 0,
    ref: 0,
    orden: 0,
    es_pago: 0,
    fecha: 0,
    descripcion: 0,
    categoria: 0,
    total: 1,
    moneda: 0,
    pagado_por: 0,
    debe: 0,
    deuda: 1,
    created_at: 0,
  },
  actividad_de_grupo: {
    id: 0,
    grupo_id: 0,
    miembro_id: 0,
    que: 0,
    gasto_id: 0,
    pago_id: 0,
    antes: 0,
    despues: 0,
    created_at: 0,
  },
  mp_reglas: {
    id: 0,
    clave: 0,
    nombre: 0,
    fijo_id: 0,
    actualiza_monto: 0,
    ignorar: 0,
    created_at: 0,
  },
  pagos_mp: {
    id: 0,
    fecha: 0,
    monto: 1,
    moneda: 0,
    clave: 0,
    resultado: 0,
    fijo_id: 0,
    mes: 0,
    repetido_de: 0,
    repetido_del_pago: 0,
    created_at: 0,
  },
};

/** Clave primaria de cada tabla: con qué columnas se identifica una fila para editarla o borrarla. */
export const CLAVE: { [T in Tabla]: readonly (keyof Fila<T> & string)[] } = {
  monedas: ["codigo"],
  perfiles: ["id"],
  personas: ["id"],
  medios_de_pago: ["id"],
  cierres_de_tarjeta: ["medio_id", "mes"],
  movimientos: ["id"],
  fijos: ["id"],
  fijo_montos: ["id"],
  contratos: ["id"],
  planes_de_cuotas: ["id"],
  pagos_entre_personas: ["id"],
  clientes: ["id"],
  facturas: ["id"],
  plataformas: ["id"],
  activos: ["id"],
  operaciones: ["id"],
  cotizaciones: ["tipo", "de", "a", "fecha"],
  precios: ["activo_id", "fecha"],
  cuentas: ["id"],
  saldos: ["id"],
  precios_mensuales: ["activo_id", "fecha"],
  plazos_fijos: ["id"],
  buzones: ["clave"],
  avisos_del_banco: ["id"],
  mp_reglas: ["id"],
  pagos_mp: ["id"],
  sincronizaciones: ["origen"],
  invitaciones: ["id"],
  grupos: ["id"],
  miembros: ["id"],
  fichas_de_miembros: ["miembro_id"],
  gastos_de_grupo: ["id"],
  partes: ["gasto_id", "miembro_id"],
  pagos_de_grupo: ["id"],
  actividad_de_grupo: ["id"],
  historial_de_grupo: ["id"],
  mis_pagos_de_grupo: ["pago_id"],
};

/** El `select` de PostgREST de una tabla: todas sus columnas, la plata como texto. */
export function selectDe(tabla: Tabla): string {
  return Object.entries(COLUMNAS[tabla])
    .map(([c, plata]) => (plata ? `${c}::text` : c))
    .join(",");
}

/** Identidad de una fila como texto, para compararla en la cache. */
export function claveDe<T extends Tabla>(tabla: T, fila: Fila<T>): string {
  return CLAVE[tabla].map((c) => String(fila[c])).join("|");
}
