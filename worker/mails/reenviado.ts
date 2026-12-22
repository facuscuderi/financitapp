/**
 * Un aviso del banco que la persona reenvía a mano, para probar la conexión o traer los de antes: el mail viene de
 * su casilla y el original va adentro, citado («Reenviar») o adjunto («Reenviar como archivo adjunto», uno o varios).
 * Puro, con tests.
 */
import PostalMime, { type Email } from "postal-mime";
import { type Mail, REMITENTE, textoDe } from "./santander";

const MESES = "ene feb mar abr may jun jul ago sep oct nov dic".split(" ");
const MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
const HORA = String.raw`,?(?: (?:a las?|a la\(s\)|at))? (\d{1,2}):(\d{2})(?::\d{2})?(?: ?([ap])\.? ?m\b)?`;
const DIA_MES = new RegExp(
  String.raw`\b(\d{1,2}) (?:de )?([a-z]{3})[a-z]*\.? (?:de )?(\d{4})${HORA}`,
  "i",
);
const MES_DIA = new RegExp(String.raw`\b([a-z]{3})[a-z]* (\d{1,2}), (\d{4})${HORA}`, "i");

/**
 * La fecha del original en el encabezado que arma el correo al reenviar («vie, 18 dic 2026 a las 13:09», «Fri, Dec 18,
 * 2026 at 1:09 PM»), sin zona: es la hora de la casilla. Null si no se entiende.
 */
export function fechaDelOriginal(texto: string): string | null {
  const desde = texto.toLowerCase().indexOf(REMITENTE);
  if (desde < 0) return null;
  const cabeza = texto.slice(desde, desde + 300);
  const a = DIA_MES.exec(cabeza);
  const b = a ? null : MES_DIA.exec(cabeza);
  const [, x = "", y = "", anio, h = "", min, ampm] = a ?? b ?? [];
  const [dia, nombre] = a ? [x, y] : [y, x];
  const abreviado = nombre.toLowerCase().replace("set", "sep");
  const mes = Math.max(MESES.indexOf(abreviado), MONTHS.indexOf(abreviado)) + 1;
  if (!anio || !mes) return null;
  const hora = ampm ? (Number(h) % 12) + (ampm.toLowerCase() === "p" ? 12 : 0) : Number(h);
  const dos = (n: number | string) => String(n).padStart(2, "0");
  return `${anio}-${dos(mes)}-${dos(dia)}T${dos(hora)}:${min}`;
}

export const mailDe = (m: Email): Mail => ({
  id: m.messageId ?? null,
  asunto: m.subject ?? "",
  fecha: m.date ?? null,
  texto: m.text ?? null,
  html: m.html ?? null,
});

export interface Original extends Mail {
  /** No se pudo leer cuándo llegó el original: la fecha es la del reenvío. */
  readonly sinFecha?: boolean;
}

/** Los avisos de Santander que trae adentro. Vacío si no hay ninguno. */
export async function originalesDe(mail: Email): Promise<Original[]> {
  const adjuntos = await Promise.all(
    mail.attachments
      .filter((a) => a.mimeType === "message/rfc822")
      .map((a) => PostalMime.parse(a.content)),
  );
  const out: Original[] = adjuntos
    .filter((m) => m.from?.address?.toLowerCase() === REMITENTE)
    .map(mailDe);
  if (out.length) return out;

  const texto = [mail.text, mail.html && textoDe(mail.html)].find((t) =>
    t?.toLowerCase().includes(REMITENTE),
  );
  if (!texto) return [];
  const fecha = fechaDelOriginal(texto.replace(/\s+/g, " "));
  return [
    {
      ...mailDe(mail),
      // el Message-ID es el del reenvío: no dice cuál es el original
      id: null,
      asunto: (mail.subject ?? "").replace(/^\s*((fwd?|rv|reenv\w*)\s*:\s*)+/i, ""),
      fecha: fecha ?? mail.date ?? null,
      ...(fecha ? {} : { sinFecha: true }),
    },
  ];
}
