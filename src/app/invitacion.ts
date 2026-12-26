/** En qué está la cuenta de una persona de tu lista: sin cuenta, invitada (el link vence a los 7 días) o con la suya. */
import type { Fila } from "../data";

type Invitacion = Fila<"invitaciones">;

export type EstadoDeCuenta =
  | { que: "sin" }
  | { que: "invitada" | "vencida"; mail: string; vence: Date; token: string; enviada: boolean }
  | { que: "con"; mail: string; desde: Date };

export function estadoDeCuenta(i: Invitacion | undefined, ahora = new Date()): EstadoDeCuenta {
  if (i?.usuario_id)
    return { que: "con", mail: i.mail, desde: new Date(i.usada_at ?? i.created_at) };
  // sin link y sin cuenta: la creó y después se borró
  if (!i?.token) return { que: "sin" };
  const vence = new Date(i.vence_at);
  return {
    que: vence > ahora ? "invitada" : "vencida",
    mail: i.mail,
    vence,
    token: i.token,
    enviada: !!i.enviada_at,
  };
}

const TEXTOS: Record<EstadoDeCuenta["que"], string> = {
  sin: "Sin cuenta",
  invitada: "Con invitación",
  vencida: "Invitación vencida",
  con: "Tiene cuenta",
};
export const textoDeCuenta = (e: EstadoDeCuenta) => TEXTOS[e.que];

export const linkDeInvitacion = (token: string, origen: string) => `${origen}/invitacion/${token}`;

/** Que parezca un mail completo. Si existe de verdad, se sabe recién al mandarlo. */
export const esMail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());
