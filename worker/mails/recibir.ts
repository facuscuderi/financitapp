/**
 * Los mails que reenvía cada persona. Cada una tiene su dirección (`buzones.clave`@dominio) y un filtro en su
 * casilla que le manda los avisos del banco: de quién es un mail sale de la dirección a la que llegó.
 *
 * Todavía no llega ninguno: falta el dominio con Email Routing (ver «Mails del banco» en `CLAUDE.md`).
 */
import PostalMime from "postal-mime";
import { procesarSalidas } from "../salidas";
import { configSupabase, seleccionar, upsert } from "../supabase";
import { leerSantander, REMITENTE } from "./santander";

const REMITENTE_GMAIL = "forwarding-noreply@google.com";

export interface Verificacion {
  readonly verificacion_link: string | null;
  readonly verificacion_codigo: string | null;
  /** La casilla que pidió reenviar, para que veas que es la tuya. */
  readonly verificacion_de: string | null;
}

/**
 * El pedido de Gmail para reenviar a esta dirección: su link y su código, que se muestran en la app. No se acepta
 * solo: lo confirma la persona. Null si no trae ninguno de los dos.
 */
export function leerVerificacion(asunto: string, cuerpo: string): Verificacion | null {
  const link =
    /https:\/\/mail(?:-settings)?\.google\.com\/mail\/vf-[^\s"'<>]+/
      .exec(cuerpo)?.[0]
      .replace(/&amp;/g, "&") ?? null;
  const codigo = /#(\d{6,12})\b/.exec(asunto)?.[1] ?? null;
  if (!link && !codigo) return null;
  return {
    verificacion_link: link,
    verificacion_codigo: codigo,
    verificacion_de: /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/.exec(asunto)?.[0] ?? null,
  };
}

export type Recibido =
  | "rechazado"
  | "verificacion"
  | "otro"
  | "sin_leer"
  | "ya_visto"
  | "a_confirmar"
  | "fijo"
  | "repetido"
  | "ignorado";

type Entrante = Pick<ForwardableEmailMessage, "to" | "raw" | "setReject">;

/** Si la base falla, tira el error: el mail no se da por recibido. */
export async function recibirMail(
  mensaje: Entrante,
  env: Env,
  ahora = new Date(),
): Promise<Recibido> {
  const cfg = configSupabase(env);
  if (!cfg) throw new Error("sin SUPABASE_SECRET_KEY: no se reciben mails");
  const clave = mensaje.to.split("@")[0]?.toLowerCase() ?? "";
  const [buzon] = /^[0-9a-f]{12}$/.test(clave)
    ? await seleccionar<{ owner_id: string }>(
        cfg,
        `buzones?select=owner_id&clave=eq.${clave}&limit=1`,
      )
    : [];
  if (!buzon) {
    mensaje.setReject("Esta dirección no existe");
    return "rechazado";
  }
  const dueno = buzon.owner_id;
  const anotar = (campos: Record<string, unknown>) =>
    upsert(cfg, "buzones", [{ owner_id: dueno, clave, ...campos }], "owner_id");

  const mail = await PostalMime.parse(mensaje.raw);
  const de = mail.from?.address?.toLowerCase();
  const asunto = mail.subject ?? "";

  if (de === REMITENTE_GMAIL) {
    const v = leerVerificacion(asunto, `${mail.text ?? ""} ${mail.html ?? ""}`);
    if (!v) return "otro";
    await anotar({ ...v, verificacion_at: ahora.toISOString() });
    return "verificacion";
  }
  if (de !== REMITENTE) return "otro";

  const leido = leerSantander(
    {
      id: mail.messageId ?? null,
      asunto,
      fecha: mail.date ?? null,
      texto: mail.text ?? null,
      html: mail.html ?? null,
    },
    ahora,
  );
  if (leido.que === "sin_leer") await anotar({ sin_leer_at: ahora.toISOString() });
  if (leido.que !== "salida") return leido.que;

  const cuenta = await procesarSalidas(cfg, dueno, [leido.salida], {
    origen: "mail_santander",
    nombreDe: () => "Pago con Santander",
  });
  await anotar({ ultimo_at: ahora.toISOString() });
  if (!cuenta) return "ya_visto";
  return (
    (["a_confirmar", "fijo", "repetido", "ignorado"] as const).find((q) => cuenta[q]) ?? "otro"
  );
}
