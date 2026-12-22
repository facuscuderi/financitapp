/**
 * Los mails que reenvía cada persona. Cada una tiene su dirección (`buzones.clave`@dominio) y un filtro en su
 * casilla que le manda los avisos del banco: de quién es un mail sale de la dirección a la que llegó.
 * El catch-all de financitapp.com (Email Routing) los manda todos acá.
 */
import PostalMime from "postal-mime";
import type { Salida } from "../mercadopago/pagos";
import { DE_MAIL, procesarSalidas } from "../salidas";
import {
  type ConfigSupabase,
  configSupabase,
  insertarNuevas,
  seleccionar,
  upsert,
} from "../supabase";
import { mailDe, type Original, originalesDe } from "./reenviado";
import { leerSantander, REMITENTE } from "./santander";

/** Una transferencia a alguien que no conocés todavía. */
const SIN_NOMBRE = "Pago con Santander";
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

/** Una fila de `avisos_del_banco`: qué se leyó de un aviso y qué se hizo con él. */
interface Aviso {
  readonly resultado: Exclude<Recibido, "rechazado" | "verificacion" | "ya_visto">;
  readonly nombre: string | null;
  readonly fecha: string | null;
  readonly monto: string | null;
  readonly moneda: string | null;
}
const sinPago = (resultado: "otro" | "sin_leer"): Aviso => ({
  resultado,
  nombre: null,
  fecha: null,
  monto: null,
  moneda: null,
});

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
  // es solo para contarlo en la app: si falla, el pago ya está y el mail no se rechaza
  const contar = (aMano: boolean, avisos: readonly Aviso[]) =>
    insertarNuevas(
      cfg,
      "avisos_del_banco",
      avisos.map((a) => ({
        owner_id: dueno,
        llego_at: ahora.toISOString(),
        a_mano: aMano,
        ...a,
      })),
      "id",
    ).catch((e) => console.error("avisos_del_banco", e));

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
  const sinLeer = lecturas.filter((l) => l.leido.que === "sin_leer").map(() => sinPago("sin_leer"));
  const leidas = lecturas.flatMap(({ a, leido }): Salida[] => {
    if (leido.que !== "salida") return [];
    // el consumo dice su fecha; la transferencia toma la del mail
    const dudosa = a.sinFecha && leido.salida.id.startsWith(`${DE_MAIL}transferencia:`);
    return [
      dudosa ? { ...leido.salida, nota: "Revisá la fecha: es la del reenvío" } : leido.salida,
    ];
  });
  if (!leidas.length) {
    // la publicidad que deja pasar el filtro no se cuenta; lo que reenvió la persona, siempre
    const avisos = sinLeer.length || !aMano ? sinLeer : [sinPago("otro")];
    if (avisos.length) await contar(aMano, avisos);
    if (!sinLeer.length) return "otro";
    await anotar({ sin_leer_at: ahora.toISOString() });
    return "sin_leer";
  }

  const vistas = await Promise.all(leidas.map((s) => aMano && yaLeido(cfg, dueno, s)));
  const hechas = new Map<string, Pick<Aviso, "resultado" | "nombre">>();
  const cuenta = await procesarSalidas(
    cfg,
    dueno,
    leidas.filter((_, n) => !vistas[n]),
    {
      origen: "mail_santander",
      nombreDe: () => SIN_NOMBRE,
      deAntes: aMano,
      alDecidir: (s, resultado, nombre) => hechas.set(s.id, { resultado, nombre }),
    },
  );
  const pagos = leidas.flatMap((s): Aviso[] => {
    // uno ya leído cuenta solo si lo reenvió la persona: el mismo mail entregado dos veces, no
    const h = hechas.get(s.id) ?? (aMano ? { resultado: "repetido", nombre: s.nombre } : null);
    if (!h) return [];
    const { fecha, monto, moneda } = s;
    return [
      {
        resultado: h.resultado as Aviso["resultado"],
        nombre: h.nombre ?? SIN_NOMBRE,
        fecha,
        monto,
        moneda,
      },
    ];
  });
  if (pagos.length + sinLeer.length) await contar(aMano, [...pagos, ...sinLeer]);
  // al final: la app mira esto para saber que ya puede mostrarlos
  await anotar({
    ultimo_at: ahora.toISOString(),
    ...(sinLeer.length && { sin_leer_at: ahora.toISOString() }),
  });
  if (!cuenta) return "ya_visto";
  return (
    (["a_confirmar", "fijo", "repetido", "ignorado"] as const).find((q) => cuenta[q]) ?? "otro"
  );
}
