import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { procesarSalidas } from "../salidas";
import { leerVerificacion, recibirMail } from "./recibir";

/** Supabase de mentira: guarda lo que se inserta y lo devuelve después. */
type FilaSuelta = Record<string, unknown>;
let tablas: Record<string, FilaSuelta[]>;
const CLAVE = "a1b2c3d4e5f6";
const env = {
  SUPABASE_URL: "https://base.test",
  SUPABASE_SECRET_KEY: "sb_secret_x",
  DUENO_ID: "no-se-usa",
} as unknown as Env;
const cfg = { url: "https://base.test", clave: "sb_secret_x" };
const AHORA = new Date("2026-12-22T15:00:00Z");

beforeEach(() => {
  tablas = {
    buzones: [{ owner_id: "agos", clave: CLAVE, verificacion_de: "Agos@example.com" }],
    medios_de_pago: [
      { id: "visa", nombre: "Visa Santander", tipo: "credito", banco: "Santander", dia_cierre: 28 },
      { id: "sant", nombre: "Santander", tipo: "debito", banco: "Santander" },
    ],
  };
  vi.stubGlobal("fetch", async (entrada: string, init?: RequestInit) => {
    const url = new URL(entrada);
    const tabla = url.pathname.split("/").at(-1) ?? "";
    tablas[tabla] ??= [];
    const filas = tablas[tabla];
    if (init?.method !== "POST") {
      const clave = url.searchParams.get("clave")?.replace("eq.", "");
      const monto = url.searchParams.get("monto")?.replace("eq.", "");
      const origenes = url.searchParams.get("origen")?.match(/[a-z_]+/g);
      return Response.json(
        filas.filter(
          (f) =>
            (!clave || f.clave === clave) &&
            (!monto || f.monto === monto) &&
            (!origenes || origenes.includes(String(f.origen))),
        ),
      );
    }
    // la prueba de verdad de la función está en `scripts/base/base.test.ts`
    if (tabla === "sumar_pago") {
      const p = JSON.parse(String(init.body)) as FilaSuelta;
      tablas.pagos_mp ??= [];
      if (tablas.pagos_mp.some((v) => v.id === p.p_id)) return Response.json(false);
      tablas.pagos_mp.push({
        id: p.p_id,
        fecha: p.p_fecha,
        monto: p.p_monto,
        moneda: p.p_moneda,
        clave: p.p_clave,
        resultado: "fijo",
        fijo_id: p.p_fijo,
        mes: p.p_mes,
      });
      filas.push(p);
      return Response.json(true);
    }
    const nuevas = JSON.parse(String(init.body)) as FilaSuelta[];
    if (tabla === "buzones") Object.assign(filas[0] ?? {}, nuevas[0]);
    else filas.push(...nuevas);
    return Response.json(nuevas, { status: 201 });
  });
});
afterEach(() => vi.unstubAllGlobals());

const HTML = `<p>Te acercamos el detalle de tu consumo con la <b>Tarjeta Santander Visa Cr=C3=A9dito</b> terminada =
en <b>0000</b>.</p><table><tr><td>Monto</td><td>$12.345,00</td></tr><tr><td>Cuotas</td><td>1</td></tr>
<tr><td>Comercio</td><td>PAN Y VINO</td></tr><tr><td>Fecha</td><td>21/12/2026</td></tr>
<tr><td>Hora</td><td>18:33</td></tr></table>`;

function mensaje(extra: { to?: string; de?: string; asunto?: string; html?: string } = {}) {
  const crudo = [
    `From: Aviso Santander <${extra.de ?? "mensajesyavisos@mails.santander.com.ar"}>`,
    "To: agos@example.com",
    `Subject: ${extra.asunto ?? "Pagaste $12.345,00"}`,
    "Message-ID: <uno@santander>",
    "Date: Mon, 21 Dec 2026 18:33:10 -0300",
    "MIME-Version: 1.0",
    "Content-Type: text/html; charset=utf-8",
    "Content-Transfer-Encoding: quoted-printable",
    "",
    extra.html ?? HTML,
  ].join("\r\n");
  return {
    to: extra.to ?? `${CLAVE}@example.com`,
    raw: new Blob([crudo]).stream() as ReadableStream<Uint8Array>,
    setReject: vi.fn(),
  };
}
const deMercadoPago = {
  id: "pago:9",
  fecha: "2026-12-21",
  hora: "18:33",
  monto: "12345.00",
  moneda: "ARS",
  claves: ["nombre:pan y vino"],
  nombre: "Pan y vino",
  medio: "visa",
  cuotas: 1,
} as const;
const procesarMp = () =>
  procesarSalidas(cfg, "agos", [deMercadoPago], { origen: "mercado_pago", nombreDe: () => "x" });

it("el pago va a confirmar, a nombre de quien tiene esa dirección, y una sola vez", async () => {
  expect(await recibirMail(mensaje(), env, AHORA)).toBe("a_confirmar");
  expect(tablas.movimientos).toMatchObject([
    {
      owner_id: "agos",
      descripcion: "Pan y Vino",
      monto: "12345.00",
      medio_id: "visa",
      estado: "a_confirmar",
      origen: "mail_santander",
    },
  ]);
  expect(tablas.buzones?.[0]).toMatchObject({ ultimo_at: AHORA.toISOString() });
  expect(await recibirMail(mensaje(), env, AHORA)).toBe("ya_visto");
  expect(tablas.movimientos).toHaveLength(1);
});

it("si el mismo pago llega después por Mercado Pago, es repetido", async () => {
  await recibirMail(mensaje(), env, AHORA);
  // aunque ya lo hayas descartado
  tablas.movimientos = [];
  expect(await procesarMp()).toMatchObject({ repetido: 1, a_confirmar: 0 });
  expect(tablas.pagos_mp?.at(-1)).toMatchObject({
    repetido_de: null,
    repetido_del_pago: "mail:<uno@santander>",
  });
});

it("y al revés; un segundo pago igual ya no se empareja", async () => {
  await procesarMp();
  expect(await recibirMail(mensaje(), env, AHORA)).toBe("repetido");
  const otro = { ...deMercadoPago, id: "mail:<dos@santander>" };
  expect(
    await procesarSalidas(cfg, "agos", [otro], { origen: "mail_santander", nombreDe: () => "x" }),
  ).toMatchObject({ a_confirmar: 1 });
});

it("los cobros de un fijo que suma se agregan todos, y el que llega por los dos lados, una vez", async () => {
  tablas.fijos = [
    {
      id: "peaje",
      descripcion: "Peaje",
      moneda: "ARS",
      desde: "2026-01",
      hasta: null,
      meses: null,
      suma_pagos: true,
    },
  ];
  tablas.mp_reglas = [
    { clave: "nombre:pan y vino", fijo_id: "peaje", actualiza_monto: true, ignorar: false },
  ];
  expect(await recibirMail(mensaje(), env, AHORA)).toBe("fijo");
  expect(await recibirMail(mensaje(), env, AHORA)).toBe("ya_visto");
  // el mismo, por Mercado Pago
  expect(await procesarMp()).toMatchObject({ repetido: 1, fijo: 0 });
  // dos iguales el mismo día por el mismo lado son dos cobros
  const mas = ["dos", "tres"].map((n) => ({ ...deMercadoPago, id: `mail:<${n}@santander>` }));
  expect(
    await procesarSalidas(cfg, "agos", mas, { origen: "mail_santander", nombreDe: () => "x" }),
  ).toMatchObject({ fijo: 2, a_confirmar: 0 });
  expect(tablas.sumar_pago).toHaveLength(3);
  expect(tablas.sumar_pago?.[0]).toMatchObject({
    p_owner: "agos",
    p_monto: "12345.00",
    p_fijo: "peaje",
    p_mes: "2027-01",
  });
  expect(tablas.fijo_montos ?? []).toEqual([]);
  expect(tablas.movimientos ?? []).toEqual([]);
  expect(tablas.avisos_del_banco?.[0]).toMatchObject({ resultado: "fijo", nombre: "Peaje" });
});

it("una dirección que no existe se rechaza", async () => {
  for (const to of ["000000000000@example.com", "hola@example.com", `${CLAVE}&x=1@example.com`]) {
    const m = mensaje({ to });
    expect(await recibirMail(m, env, AHORA)).toBe("rechazado");
    expect(m.setReject).toHaveBeenCalledOnce();
  }
  expect(tablas.movimientos ?? []).toEqual([]);
});

it("otro remitente no carga nada aunque copie el mail", async () => {
  expect(await recibirMail(mensaje({ de: "x@example.org" }), env, AHORA)).toBe("otro");
  expect(tablas.movimientos ?? []).toEqual([]);
});

it("un pago que no se entiende queda marcado", async () => {
  expect(await recibirMail(mensaje({ html: "<p>Nuevo formato</p>" }), env, AHORA)).toBe("sin_leer");
  expect(tablas.buzones?.[0]).toMatchObject({ sin_leer_at: AHORA.toISOString() });
});

it("el pedido de Gmail guarda su link y su código, sin confirmarlo", async () => {
  const m = mensaje({
    de: "forwarding-noreply@google.com",
    asunto: "(#123456789) Confirmación - Recibir correo de agos@example.com",
    html: "https://mail.google.com/mail/uf-no y https://mail.google.com/mail/vf-si",
  });
  expect(await recibirMail(m, env, AHORA)).toBe("verificacion");
  expect(tablas.buzones?.[0]).toMatchObject({
    verificacion_link: "https://mail.google.com/mail/vf-si",
    verificacion_codigo: "123456789",
    verificacion_de: "agos@example.com",
  });
});

it("leerVerificacion solo acepta links de Google", () => {
  expect(leerVerificacion("Hola", "https://mail.google.com.malo.test/mail/vf-x")).toBeNull();
  expect(leerVerificacion("Hola", "http://mail.google.com/mail/vf-x")).toBeNull();
});

/** Lo que manda Gmail al reenviar desde tu casilla. */
function reenvio(
  partes: readonly string[],
  asunto = "Fwd: Pagaste $12.345,00",
  de = "agos@example.com",
) {
  const crudo = [
    `From: Agos <${de}>`,
    `Subject: ${asunto}`,
    "Message-ID: <reenvio@gmail>",
    "Date: Tue, 22 Dec 2026 11:59:00 -0300",
    "MIME-Version: 1.0",
    'Content-Type: multipart/mixed; boundary="b"',
    "",
    ...partes.flatMap((p) => ["--b", p]),
    "--b--",
  ].join("\r\n");
  return {
    to: `${CLAVE}@example.com`,
    raw: new Blob([crudo]).stream() as ReadableStream<Uint8Array>,
    setReject: vi.fn(),
  };
}
const citado = (cuerpo: string) =>
  `Content-Type: text/html; charset=utf-8\r\n\r\n<div>---------- Forwarded message ---------<br>De: <b>Aviso Santander</b>
  &lt;<a href="mailto:mensajesyavisos@mails.santander.com.ar">mensajesyavisos@mails.santander.com.ar</a>&gt;<br>Date: lun, 21 dic 2026 a
  las 18:33<br>Subject: Pagaste<br></div>${cuerpo.replaceAll("=C3=A9", "é").replaceAll("=\n", "\n")}`;
const adjunto = (id: string, de = "mensajesyavisos@mails.santander.com.ar") =>
  [
    "Content-Type: message/rfc822",
    'Content-Disposition: attachment; filename="aviso.eml"',
    "",
    `From: Aviso Santander <${de}>`,
    "Subject: Pagaste $12.345,00",
    `Message-ID: <${id}>`,
    "Date: Mon, 21 Dec 2026 18:33:10 -0300",
    "Content-Type: text/html; charset=utf-8",
    "Content-Transfer-Encoding: quoted-printable",
    "",
    HTML,
  ].join("\r\n");

it("un aviso que reenviás a mano se lee, y no se suma dos veces", async () => {
  expect(await recibirMail(reenvio([citado(HTML)]), env, AHORA)).toBe("a_confirmar");
  expect(tablas.movimientos).toMatchObject([
    { descripcion: "Pan y Vino", monto: "12345.00", fecha: "2026-12-21", medio_id: "visa" },
  ]);
  expect(tablas.buzones?.[0]).toMatchObject({ ultimo_at: AHORA.toISOString() });
  // citado otra vez, y después adjunto con su Message-ID
  expect(await recibirMail(reenvio([citado(HTML)]), env, AHORA)).toBe("ya_visto");
  expect(await recibirMail(reenvio([adjunto("uno@santander")]), env, AHORA)).toBe("ya_visto");
  expect(tablas.movimientos).toHaveLength(1);
});

it("varios adjuntos en un solo mail: cada uno es un pago", async () => {
  const m = reenvio([adjunto("uno@santander"), adjunto("dos@santander")]);
  expect(await recibirMail(m, env, AHORA)).toBe("a_confirmar");
  expect(tablas.movimientos).toHaveLength(2);
  expect(tablas.avisos_del_banco).toHaveLength(2);
});

it("cuenta qué hizo con cada aviso, también si no sumó nada", async () => {
  const cuentas = () => tablas.avisos_del_banco?.map((a) => [a.resultado, a.nombre, a.a_mano]);
  await recibirMail(mensaje(), env, AHORA);
  expect(tablas.avisos_del_banco).toMatchObject([
    { owner_id: "agos", fecha: "2026-12-21", monto: "12345.00", moneda: "ARS" },
  ]);
  // el mismo mail entregado dos veces no se cuenta de nuevo; reenviado por vos, sí
  await recibirMail(mensaje(), env, AHORA);
  await recibirMail(reenvio([citado(HTML)]), env, AHORA);
  await recibirMail(reenvio(["Content-Type: text/html\r\n\r\nHola"]), env, AHORA);
  await recibirMail(mensaje({ html: "<p>Nuevo formato</p>" }), env, AHORA);
  expect(cuentas()).toEqual([
    ["a_confirmar", "Pan y Vino", false],
    ["repetido", "Pan y Vino", true],
    ["otro", null, true],
    ["sin_leer", null, false],
  ]);
});

it("uno de antes que ya estaba en la planilla es repetido", async () => {
  tablas.movimientos = [
    { id: "m", origen: "sheet", fecha: "2026-12-21", monto: "12345.00", moneda: "ARS" },
  ];
  expect(await recibirMail(reenvio([citado(HTML)]), env, AHORA)).toBe("repetido");
});

it("a mano, solo desde tu casilla y con un aviso de Santander adentro", async () => {
  const ajeno = reenvio([citado(HTML)], undefined, "x@example.org");
  expect(await recibirMail(ajeno, env, AHORA)).toBe("otro");
  expect(tablas.avisos_del_banco ?? []).toEqual([]);
  const sinAviso = reenvio(["Content-Type: text/html\r\n\r\n" + HTML]);
  expect(await recibirMail(sinAviso, env, AHORA)).toBe("otro");
  expect(await recibirMail(reenvio([adjunto("a@b", "x@example.org")]), env, AHORA)).toBe("otro");
  expect(tablas.movimientos ?? []).toEqual([]);
});
