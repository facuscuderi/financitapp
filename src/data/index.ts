// Capa de datos: cache (TanStack Query persistida en IndexedDB), listas por tabla, cambios optimistas con
// Deshacer y el puente al motor. Cómo se usa: sección «Capa de datos» de CLAUDE.md.
export { queryClient, restaurarCache } from "./cache";
export {
  aplicar,
  borrar,
  type Cambio,
  crear,
  editar,
  inverso,
  inversos,
  nuevaId,
} from "./cambios";
export * from "./compartido";
export { consultas, precargar } from "./consultas";
export * from "./grupo";
export {
  abrirInvitacion,
  cancelarInvitacion,
  crearCuenta,
  FallaDeInvitacion,
  type InvitacionAbierta,
  invitar,
} from "./invitaciones";
export { claveDeTabla, type Filtro, lista } from "./lista";
export * from "./mercado";
export * from "./motor";
export { type Borrado, papelera, recuperar } from "./papelera";
export * from "./reglas";
export { sesionActual, supabase } from "./supabase";
export type { Fila, Tabla } from "./tablas";
