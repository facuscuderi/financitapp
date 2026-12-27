/**
 * Los dos mails que lee una persona (MailInvitacion.dc.html y MailLink.dc.html): tablas y estilos en línea, que es lo único que
 * respetan todos los correos, con los colores de `tokens.css` en claro, y el logo en PNG, porque Gmail no muestra SVG. Todo lo que viene de afuera va escapado.
 */
const TINTA = "#1C1B18";
const GRIS = "#57534C";
const SUAVE = "#6E6A63";
const LINEA = "#E2E0DA";
const FONDO = "#F6F5F2";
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

/** El armado que comparten. `parrafo`, `boton` y `pie` ya vienen como HTML. */
function hoja(m: { titulo: string; parrafo: string; boton: string; url: string; pie: string[] }) {
  const p = (html: string, estilo: string) => `<p style="margin:0;${LETRA};${estilo}">${html}</p>`;
  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<meta name="color-scheme" content="light">
<title>${m.titulo}</title>
</head>
<body style="margin:0;padding:0;background:${FONDO}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${FONDO}"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;background:#FFFFFF;border:1px solid ${LINEA};border-radius:12px"><tr><td align="left" style="padding:40px 32px">
<img src="${ORIGEN}/mail-logo.png" width="152" height="33" alt="Financitapp" style="display:block;border:0">
<h1 style="margin:32px 0 0;${LETRA};font-size:26px;line-height:32px;font-weight:600;letter-spacing:-0.02em;color:${TINTA}">${m.titulo}</h1>
${p(m.parrafo, `padding-top:12px;font-size:15px;line-height:24px;color:${GRIS}`)}
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:28px 0"><tr><td style="background:${COBALTO};border-radius:8px"><a href="${m.url}" style="display:inline-block;padding:12px 20px;${LETRA};font-size:15px;line-height:20px;font-weight:600;color:#FFFFFF;text-decoration:none">${m.boton}</a></td></tr></table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid ${LINEA}"><tr><td style="padding-top:12px">
${m.pie.map((t) => p(t, `padding-top:12px;font-size:13px;line-height:18px;color:${SUAVE};word-break:break-word`)).join("\n")}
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
      titulo: escapar(asunto),
      parrafo: cuenta,
      boton: "Crear mi cuenta",
      url: escapar(i.url),
      pie: [
        vence,
        `Si el botón no anda, copiá esta dirección: <span style="color:${GRIS}">${escapar(i.url)}</span>`,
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
      titulo: "Entrá a Financitapp",
      parrafo: `Tocá el botón para entrar con ${escapar(l.mail)}. No hace falta contraseña.`,
      boton: "Entrar",
      url: escapar(l.url),
      pie: [vence, noFuiste],
    }),
    texto: `Entrá a Financitapp con ${l.mail}: ${l.url}\n\n${vence}\n${noFuiste}\n`,
  };
}
