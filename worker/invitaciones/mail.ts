/**
 * Los dos mails que lee una persona (MailInvitacion.dc.html y MailLink.dc.html): tablas y estilos en línea, que es lo único que
 * respetan todos los correos, con los colores de `tokens.css`. El dibujo es un GIF (`scripts/mails/gif.mjs`), porque Gmail no muestra
 * SVG, y es oscuro siempre: el modo oscuro de un correo no cambia las imágenes. Todo lo que viene de afuera va escapado.
 */
const TINTA = "#1C1B18";
const GRIS = "#57534C";
const SUAVE = "#6E6A63";
const LINEA = "#E2E0DA";
const FONDO = "#F6F5F2";
const PORTADA = "#1A1917";
const COBALTO = "#2346E8";
const LETRA =
  "font-family:'Schibsted Grotesk',-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

const ORIGEN = "https://financitapp.com";

const escapar = (s: string) =>
  s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`).replace(/\s+/g, " ");

/** «lunes 21 de diciembre», en Argentina. */
export const diaDelMail = (cuando: Date) =>
  new Intl.DateTimeFormat("es-AR", {
    timeZone: "America/Argentina/Buenos_Aires",
    weekday: "long",
    day: "numeric",
    month: "long",
  })
    .format(cuando)
    .replace(",", "");

/** Lo que no entra en línea: el teléfono y el modo oscuro. El correo que lo ignora muestra el mail en claro, igual de bien. */
const ESTILO = `@media (max-width:480px){.afuera{padding:0!important}.hoja{border-width:0!important;border-radius:0!important}.portada{border-radius:0!important}.dentro{padding:32px 24px!important}.titulo{font-size:28px!important;line-height:34px!important}}
@media (prefers-color-scheme:dark){.fondo{background:#121110!important}.hoja{background:${PORTADA}!important;border-color:#2F2D29!important}.titulo{color:#F2F0EB!important}.parrafo{color:#C2BDB3!important}.pie{color:#9A958B!important}.raya{border-color:#2F2D29!important}.boton{background:#3D5EF5!important}}`;

/** El armado que comparten. `titulo`, `parrafo`, `boton`, `url` y `pie` ya vienen como HTML; `gif` está en `public/`. */
function hoja(m: {
  gif: string;
  titulo: string;
  parrafo: string;
  boton: string;
  url: string;
  pie: string[];
}) {
  const tabla = `role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"`;
  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<meta name="color-scheme" content="light dark">
<title>${m.titulo}</title>
<style>
${ESTILO}
</style>
</head>
<body class="fondo" style="margin:0;padding:0;background:${FONDO}">
<table class="fondo" ${tabla} style="background:${FONDO}"><tr><td class="afuera" align="center" style="padding:32px 16px">
<table class="hoja" ${tabla} style="max-width:560px;border-collapse:separate;background:#FFFFFF;border:1px solid ${LINEA};border-radius:12px">
<tr><td class="portada" style="background:${PORTADA};border-radius:11px 11px 0 0;font-size:0;line-height:0"><img class="portada" src="${ORIGEN}/${m.gif}" width="560" alt="Financitapp" style="display:block;width:100%;height:auto;border:0;border-radius:11px 11px 0 0;${LETRA};font-size:20px;line-height:80px;font-weight:600;color:#F2F0EB;text-align:center"></td></tr>
<tr><td class="dentro" align="left" style="padding:40px 40px 36px">
<h1 class="titulo" style="margin:0;${LETRA};font-size:32px;line-height:38px;font-weight:600;letter-spacing:-0.025em;color:${TINTA}">${m.titulo}</h1>
<p class="parrafo" style="margin:0;padding-top:12px;${LETRA};font-size:16px;line-height:25px;color:${GRIS}">${m.parrafo}</p>
<table ${tabla} style="margin:28px 0 32px;border-collapse:separate"><tr><td class="boton" align="center" bgcolor="${COBALTO}" style="background:${COBALTO};border-radius:10px;mso-padding-alt:18px 24px"><a href="${m.url}" style="display:block;padding:18px 24px;${LETRA};font-size:18px;line-height:24px;font-weight:600;letter-spacing:-0.01em;color:#FFFFFF;text-decoration:none">${m.boton}</a></td></tr></table>
<table ${tabla}><tr><td class="raya" style="border-top:1px solid ${LINEA};padding-top:12px">
${m.pie.map((t) => `<p class="pie" style="margin:0;padding-top:12px;${LETRA};font-size:13px;line-height:19px;color:${SUAVE};word-break:break-word">${t}</p>`).join("\n")}
</td></tr></table>
</td></tr></table>
</td></tr></table>
</body>
</html>
`;
}

export interface Mail {
  asunto: string;
  html: string;
  texto: string;
}

/** La invitación. `de` es el nombre de quien invita; sin nombre cargado, no se inventa uno. */
export function mailDeInvitacion(i: { de: string | null; url: string; vence: Date }): Mail {
  const de = i.de?.replace(/\s+/g, " ").trim() || null;
  const asunto = de ? `${de} te invitó a Financitapp` : "Te invitaron a Financitapp";
  const cuenta =
    "Ahí llevás tus gastos, tus cuotas, tus cuentas y tus inversiones en un solo lugar. Lo tuyo lo ves solo vos.";
  const vence = `El link sirve una sola vez y vence el ${diaDelMail(i.vence)}.`;
  const noConoces = de
    ? `Si no conocés a ${de}, borrá este mail.`
    : "Si no sabés de qué se trata, borrá este mail.";
  return {
    asunto,
    html: hoja({
      gif: "mail-invitacion.gif",
      titulo: escapar(asunto),
      parrafo: cuenta,
      boton: "Crear mi cuenta",
      url: escapar(i.url),
      pie: [
        vence,
        `Si el botón no anda, copiá esta dirección: ${escapar(i.url)}`,
        escapar(noConoces),
      ],
    }),
    texto: `${asunto}\n\n${cuenta}\n\nCreá tu cuenta: ${i.url}\n\n${vence}\n${noConoces}\n`,
  };
}

/** El link para entrar, para quien ya tiene cuenta (`worker/entrada.ts`). */
export function mailDeLink(l: { mail: string; url: string }): Mail {
  const asunto = "Tu link para entrar a Financitapp";
  const vence =
    "El link sirve una sola vez y vence a los 15 minutos. Abrilo en el mismo navegador donde lo pediste.";
  const noFuiste = "Si no lo pediste, borrá este mail: sin el link nadie entra.";
  return {
    asunto,
    html: hoja({
      gif: "mail-entrar.gif",
      titulo: "Entrá a Financitapp",
      parrafo: `Tocá el botón para entrar con ${escapar(l.mail)}. No hace falta contraseña.`,
      boton: "Entrar a Financitapp",
      url: escapar(l.url),
      pie: [vence, noFuiste],
    }),
    texto: `Entrá a Financitapp con ${l.mail}: ${l.url}\n\n${vence}\n${noFuiste}\n`,
  };
}
