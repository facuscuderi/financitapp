import { type QueryClient, type QueryKey, queryOptions } from "@tanstack/react-query";
import { sesionActual, supabase } from "./supabase";

/**
 * Lo que lee el panel de administración (`/admin`): las funciones `admin_*` de la base, que controlan quién llama
 * (docs/plan-admin.md). Son datos de otras personas: la cache no los guarda en el navegador (`cache.ts`) y los suelta
 * al minuto de salir del panel.
 */
export const CLAVE_ADMIN = "admin";

const MINUTO = 60_000;

/** Los nombres y los null salen de la migración: los tipos generados dan todo por no nulo en lo que devuelve una función. */
export interface ResumenAdmin {
  usuarios: number;
  activos_mes: number;
  activos_mes_anterior: number;
  activos_7_dias: number;
  activos_hoy: number;
  movimientos_30_dias: number;
  /** El primer día con registro de uso. */
  uso_desde: string | null;
}
export interface ActivosDelDia {
  dia: string;
  activos: number;
}
export interface UsuarioAdmin {
  id: string;
  nombre: string | null;
  mail: string;
  alta: string;
  /** Desde cuándo se puede ver su plata; null: solo su uso. */
  aceptada_at: string | null;
  ultima_at: string | null;
  ultimo_dispositivo: string | null;
  dias_activos: number;
  movimientos: number;
  conexiones: string[];
  mail_ultimo_at: string | null;
  mails_leidos: number;
  mails_sin_leer: number;
  mail_sin_leer_at: string | null;
}
export interface PantallaAdmin {
  pantalla: string;
  personas: number;
  veces: number;
  telefono: number;
}
export interface CargasAdmin {
  mes: string;
  origen: string;
  cargados: number;
  en_30_dias: number;
}
export interface TareaAdmin {
  nombre: string;
  ultima_at: string | null;
  ultima_ok_at: string | null;
  fallas: string[];
}
export interface TablaAdmin {
  /** Null: la base entera. */
  tabla: string | null;
  filas: number | null;
  bytes: number;
}

type Funcion =
  | "admin_resumen"
  | "admin_activos"
  | "admin_usuarios"
  | "admin_pantallas"
  | "admin_cargas"
  | "admin_tareas"
  | "admin_base";

const pedir = <T>(f: Funcion) =>
  queryOptions({
    queryKey: [CLAVE_ADMIN, f] as QueryKey,
    gcTime: MINUTO,
    queryFn: async ({ signal }): Promise<T[]> => {
      const { data, error } = await supabase.rpc(f).abortSignal(signal);
      if (error) throw new Error(error.message);
      return data as T[];
    },
  });

export const admin = {
  resumen: () => pedir<ResumenAdmin>("admin_resumen"),
  activos: () => pedir<ActivosDelDia>("admin_activos"),
  usuarios: () => pedir<UsuarioAdmin>("admin_usuarios"),
  pantallas: () => pedir<PantallaAdmin>("admin_pantallas"),
  cargas: () => pedir<CargasAdmin>("admin_cargas"),
  tareas: () => pedir<TareaAdmin>("admin_tareas"),
  base: () => pedir<TablaAdmin>("admin_base"),
};

/**
 * Tu id si administrás Financitapp; null si no. Solo decide si se muestra la entrada del menú: a quien no es admin la
 * base no le contesta nada, muestre lo que muestre el navegador.
 */
export const soyAdmin = () =>
  queryOptions({
    queryKey: ["soy-admin"],
    staleTime: 60 * MINUTO,
    queryFn: async ({ signal }): Promise<string | null> => {
      const { data, error } = await supabase.rpc("soy_admin").abortSignal(signal);
      if (error) throw new Error(error.message);
      return data ? ((await sesionActual())?.user.id ?? null) : null;
    },
  });

/** Lo del Resumen, al pasar por el link; solo si ya se sabe que sos admin. */
export function precargarAdmin(qc: QueryClient) {
  if (!qc.getQueryData(soyAdmin().queryKey)) return;
  for (const q of [admin.resumen(), admin.activos(), admin.usuarios(), admin.tareas()])
    void qc.prefetchQuery(q as { queryKey: QueryKey });
}
