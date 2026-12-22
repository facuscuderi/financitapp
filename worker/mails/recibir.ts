/**
 * Los mails que reenvía cada persona. Cada una tiene su dirección (`buzones.clave`@dominio) y un filtro en su
 * casilla que le manda los avisos del banco: de quién es un mail sale de la dirección a la que llegó.
 * El catch-all de financitapp.com (Email Routing) los manda todos acá.
 */
import PostalMime from "postal-mime";
import type { Salida } from "../mercadopago/pagos";
import { DE_MAIL, procesarSalidas } from "../salidas";
import { type ConfigSupabase, configSupabase, seleccionar, upsert } from "../supabase";
import { mailDe, type Original, originalesDe } from "./reenviado";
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

/** El id lleva el Message-ID («mail:<…>») o, en un reenvío citado, lo que dice el aviso. */
const conMessageId = (id: string) => id.startsWith(`${DE_MAIL}<`);

/**
 * Un aviso reenviado a mano puede ser uno que ya se leyó, sin el Message-ID para saberlo: si a uno de los dos le falta,
 * vale el mismo comercio, monto y día.
 */
async function yaLeido(cfg: ConfigSupabase, dueno: string, s: Salida): Promise<boolean> {
  const mismos = await seleccionar<{ id: string }>(
    cfg,
    `pagos_mp?select=id&owner_id=eq.${dueno}&fecha=eq.${s.fecha}&monto=eq.${s.monto}&moneda=eq.${s.moneda}&clave=eq.${encodeURIComponent(s.claves[0])}`,
  );
  return mismos.some(
    (m) => m.id.startsWith(DE_MAIL) && !(conMessageId(m.id) && conMessageId(s.id)),
  );
}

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
    ? await seleccionar<{ owner_id: string; verificacion_de: string | null }>(
        cfg,
        `buzones?select=owner_id,verificacion_de&clave=eq.${clave}&limit=1`,
      )
    : [];
  if (!buzon) {
    mensaje.setReject("Esta dirección no existe");
    return "rechazado";
  }
  const dueno = buzon.owner_id;
  const anotar = (campos: Record<string, unknown>) =>
    upsert(cfg, "buzones", [{ owner_id: dueno, clave, ...campos }], "owner_id");

  const mail = await PostalMime.parse(mensaje.raw, { forceRfc822Attachments: true });
  const de = mail.from?.address?.toLowerCase();
  const asunto = mail.subject ?? "";

  if (de === REMITENTE_GMAIL) {
    const v = leerVerificacion(asunto, `${mail.text ?? ""} ${mail.html ?? ""}`);
    if (!v) return "otro";
    await anotar({ ...v, verificacion_at: ahora.toISOString() });
    return "verificacion";
  }
  // a mano solo vale desde la casilla que confirmó el reenvío
  const aMano = de !== REMITENTE;
  if (aMano && (!de || de !== buzon.verificacion_de?.toLowerCase())) return "otro";
  const avisos: readonly Original[] = aMano ? await originalesDe(mail) : [mailDe(mail)];

  const lecturas = avisos.map((a) => ({ a, leido: leerSantander(a, ahora) }));
  if (lecturas.some((l) => l.leido.que === "sin_leer"))
    await anotar({ sin_leer_at: ahora.toISOString() });
  const leidas = lecturas.flatMap(({ a, leido }): Salida[] => {
    if (leido.que !== "salida") return [];
    // el consumo dice su fecha; la transferencia toma la del mail
    const dudosa = a.sinFecha && leido.salida.id.startsWith(`${DE_MAIL}transferencia:`);
    return [
      dudosa ? { ...leido.salida, nota: "Revisá la fecha: es la del reenvío" } : leido.salida,
    ];
  });
  if (!leidas.length) return lecturas.some((l) => l.leido.que === "sin_leer") ? "sin_leer" : "otro";

  const vistas = await Promise.all(leidas.map((s) => aMano && yaLeido(cfg, dueno, s)));
  const cuenta = await procesarSalidas(
    cfg,
    dueno,
    leidas.filter((_, n) => !vistas[n]),
    { origen: "mail_santander", nombreDe: () => "Pago con Santander", deAntes: aMano },
  );
  await anotar({ ultimo_at: ahora.toISOString() });
  if (!cuenta) return "ya_visto";
  return (
    (["a_confirmar", "fijo", "repetido", "ignorado"] as const).find((q) => cuenta[q]) ?? "otro"
  );
}
