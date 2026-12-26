/**
 * Invitar a alguien a crear su cuenta, y crearla con el link. Todo pasa por el Worker (`worker/invitaciones/rutas.ts`), que es quien
 * controla que quien invita administre; lo que se invitó se lee de la base con `consultas.invitaciones()`.
 */
import { sesionActual, supabase } from "./supabase";

const RUTA = "/api/invitaciones";

/** Lo que contestó el Worker: «no_sirve», «ya_tiene_cuenta», «mail»… Sin red, «sin_red». */
export class FallaDeInvitacion extends Error {
  readonly codigo: string;
  constructor(codigo: string) {
    super(codigo);
    this.codigo = codigo;
  }
}

async function pedir<T>(ruta: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${RUTA}${ruta}`, init).catch(() => {
    throw new FallaDeInvitacion("sin_red");
  });
  const cuerpo = await res.json().catch(() => null);
  if (!res.ok || !cuerpo) throw new FallaDeInvitacion(cuerpo?.error ?? "no_se_pudo");
  return cuerpo as T;
}

async function conSesion(): Promise<HeadersInit> {
  const token = (await sesionActual())?.access_token ?? "";
  return { authorization: `Bearer ${token}`, "content-type": "application/json" };
}

/** Crea o reemplaza la invitación de esa persona. `enviada`: si salió el mail; si no, queda el link para copiar. */
export const invitar = async (persona_id: string, mail: string) =>
  pedir<{ enviada: boolean }>("", {
    method: "POST",
    headers: await conSesion(),
    body: JSON.stringify({ persona_id, mail }),
  });

export const cancelarInvitacion = async (persona_id: string) =>
  pedir<{ ok: true }>(`?persona=${encodeURIComponent(persona_id)}`, {
    method: "DELETE",
    headers: await conSesion(),
  });

export interface InvitacionAbierta {
  /** El nombre de quien invita; null si no lo cargó. */
  de: string | null;
  nombre: string;
  mail: string;
}

export const abrirInvitacion = (token: string) =>
  pedir<InvitacionAbierta>(`/${encodeURIComponent(token)}`);

/** Crea la cuenta y deja la sesión abierta en este navegador. */
export async function crearCuenta(token: string, nombre: string): Promise<void> {
  const { token_hash } = await pedir<{ token_hash: string }>(`/${encodeURIComponent(token)}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ nombre }),
  });
  const { data } = await supabase.auth.verifyOtp({ token_hash, type: "email" });
  // la cuenta ya está: se entra con el mail
  if (!data.session) throw new FallaDeInvitacion("sin_sesion");
}
