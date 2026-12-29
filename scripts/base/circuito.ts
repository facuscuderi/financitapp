/**
 * El circuito de una invitación, en el navegador y sobre la base local: quien administra invita desde la ficha de una persona, y ella
 * crea su cuenta con el link en otro navegador. Las rutas son las del Worker de verdad, con la base local de Supabase y sin mandar mails.
 */
import type { IncomingMessage } from "node:http";
import type { PGlite } from "@electric-sql/pglite";
import { invitaciones } from "../../worker/invitaciones/rutas";
import { supabaseLocal } from "./auth";

export const MAIL_INVITADO = "invitada@ejemplo.test";
const LOCAL = "https://base.test";

let real: typeof fetch | undefined;
const mandados: string[] = [];

/** Lo que contestaría el Worker en `/api/invitaciones…`. */
export async function atenderInvitacion(
  db: PGlite,
  req: IncomingMessage,
  url: URL,
  cuerpo: string,
): Promise<Response> {
  if (!real) {
    const deVerdad = globalThis.fetch;
    const local = supabaseLocal(db);
    real = deVerdad;
    globalThis.fetch = (a, b) =>
      String(a).startsWith(LOCAL) ? local(a as string, b) : deVerdad(a, b);
  }
  const env = {
    SUPABASE_URL: LOCAL,
    SUPABASE_SECRET_KEY: "sb_secret_prueba",
    MAILS: { send: async (m: { to: string }) => void mandados.push(m.to) },
  } as unknown as Parameters<typeof invitaciones>[1];
  const headers = new Headers({ "content-type": "application/json" });
  if (req.headers.authorization) headers.set("authorization", req.headers.authorization);
  const pedido = new Request(url, {
    method: req.method,
    headers,
    body: cuerpo && req.method !== "GET" ? cuerpo : undefined,
  });
  return invitaciones(pedido, env);
}

interface Abierta {
  leer: (js: string) => Promise<unknown>;
  escribir: (texto: string) => Promise<void>;
  tocar: (selector: string, texto: string) => Promise<void>;
  foto: (nombre: string) => Promise<void>;
  fallas: string[];
}
export interface Herramientas {
  db: PGlite;
  dueno: string;
  ajenos: Set<string>;
  /** `iphone`: como en Safari de un iPhone, que puede crear una passkey y no recibe avisos hasta estar en el inicio. */
  abrirEn: (
    ruta: string,
    conSesion: boolean,
    contexto?: string,
    iphone?: boolean,
  ) => Promise<Abierta>;
  otroNavegador: () => Promise<string>;
  dormir: (ms: number) => Promise<unknown>;
  /** Lo que se lee en la pantalla, sin los dibujos (traen datos de muestra). */
  LEER: string;
  /** En el teléfono la tabla de personas no lleva la columna de la cuenta. */
  enTelefono: boolean;
}

export async function circuito(h: Herramientas): Promise<string[]> {
  const mal: string[] = [];
  const ver = async (t: Abierta, texto: string) => {
    const hay = await t.leer(`document.body.innerText.includes(${JSON.stringify(texto)})`);
    console.log(`${hay ? "✓" : "✗"} ${texto}`);
    if (!hay) mal.push(`no dice «${texto}»`);
  };
  const { rows } = await h.db.query<{ id: string; nombre: string }>(
    "select id, nombre from personas where owner_id = $1 order by orden limit 1",
    [h.dueno],
  );
  const persona = rows[0];
  if (!persona) throw new Error("No hay personas para invitar");
  await h.db.query("delete from invitaciones where persona_id = $1", [persona.id]);

  // quien invita
  const suya = await h.abrirEn("/configuracion#personas", true);
  if (!h.enTelefono) await ver(suya, "Sin cuenta");
  await suya.tocar("tbody tr", persona.nombre);
  await h.dormir(500);
  await suya.foto("1_ficha_sin_cuenta");
  await suya.leer(`document.querySelector(".panel-cuenta input").focus()`);
  await suya.escribir("invitada@");
  await suya.tocar(".panel-cuenta button", "Mandar invitación");
  await ver(suya, "Escribí un mail completo");
  await suya.foto("2_ficha_mail_mal");
  await suya.leer(`document.querySelector(".panel-cuenta input").select()`);
  await suya.escribir(MAIL_INVITADO);
  await suya.tocar(".panel-cuenta button", "Mandar invitación");
  await h.dormir(900);
  await ver(suya, `Le mandamos la invitación a ${MAIL_INVITADO}`);
  await ver(suya, "Cancelar invitación");
  await suya.foto("3_ficha_invitada");
  if (mandados.join() !== MAIL_INVITADO)
    mal.push(`salieron mails a: ${mandados.join() || "nadie"}`);

  // la invitada, en su navegador
  const token = async () =>
    (
      await h.db.query<{ token: string | null }>(
        "select token from invitaciones where persona_id = $1",
        [persona.id],
      )
    ).rows[0]?.token;
  const link = `/invitacion/${await token()}`;
  const navegador = await h.otroNavegador();
  const nueva = await h.abrirEn(link, false, navegador);
  await ver(nueva, "Creá tu cuenta");
  await ver(nueva, MAIL_INVITADO);
  await nueva.foto("4_crear");
  await nueva.tocar("button", "Crear mi cuenta");
  await h.dormir(1500);
  await ver(nueva, "Entrá sin esperar el mail");
  await nueva.foto("5_passkey");
  await nueva.tocar("button", "Crear passkey");
  await h.dormir(700);
  await ver(nueva, "No se completó la passkey");
  await nueva.foto("6_passkey_error");
  await nueva.tocar("button", "Ahora no");
  await h.dormir(700);
  await ver(nueva, "¿Con qué pagás?");
  await nueva.foto("7_medios");
  await nueva.tocar("[role=checkbox]", "Efectivo");
  await nueva.tocar("[role=checkbox]", "Mercado Pago");
  await nueva.tocar(".fa-select__trigger", "Otro banco o billetera");
  await nueva.escribir("brub");
  await nueva.tocar("[role=option]", "Brubank");
  await nueva.tocar("button", "Agregar tarjeta");
  await nueva.tocar(".fa-modal button", "Agregar");
  await ver(nueva, "Elegí el banco");
  await nueva.foto("8_tarjeta_error");
  await nueva.tocar(".fa-modal .fa-select__trigger", "Elegí uno");
  await nueva.escribir("gali");
  await nueva.tocar("[role=option]", "Galicia");
  await nueva.foto("9_tarjeta");
  await nueva.tocar(".fa-modal button", "Agregar");
  await h.dormir(500);
  await ver(nueva, "Visa Galicia");
  await nueva.leer(`document.querySelector(".lg__final").scrollIntoView()`);
  await nueva.foto("10_medios_listos");
  await nueva.tocar("button", "Entrar a Financitapp");
  await h.dormir(2500);
  const donde = await nueva.leer("location.pathname");
  if (donde !== "/") mal.push(`al terminar quedó en ${donde}`);
  await nueva.foto("11_adentro");
  const lineas = new Set(
    String(await nueva.leer(h.LEER))
      .split(/[\n\t]/)
      .map((l) => l.trim()),
  );
  const visto = [...h.ajenos].filter((a) => lineas.has(a) && a !== persona.nombre);
  if (visto.length) mal.push(`se ve de la otra cuenta: ${visto.join(", ")}`);
  const medios = await h.db.query<{ m: string }>(
    `select concat_ws(' ', m.nombre, m.tipo, m.banco, m.dia_cierre, m.dia_vencimiento) as m from medios_de_pago m
     join invitaciones i on i.usuario_id = m.owner_id where i.persona_id = $1 order by m.orden`,
    [persona.id],
  );
  console.log(`  guardó: ${medios.rows.map((r) => r.m).join("; ")}`);
  if (medios.rows.length !== 4) mal.push(`guardó ${medios.rows.length} medios de pago y eran 4`);

  // el link ya no sirve, y con una cuenta abierta no deja crear otra
  const conCuenta = await h.abrirEn(link, false, navegador);
  await ver(conCuenta, "Acá ya hay una cuenta abierta");
  await conCuenta.foto("12_otra_cuenta");
  const vieja = await h.abrirEn(link, false, await h.otroNavegador());
  await ver(vieja, "Esta invitación ya no sirve");
  await vieja.foto("13_no_sirve");

  // del lado de quien invitó
  const despues = await h.abrirEn("/configuracion#personas", true);
  if (!h.enTelefono) await ver(despues, "Tiene cuenta");
  await despues.foto("14_personas");
  await despues.tocar("tbody tr", persona.nombre);
  await h.dormir(500);
  await ver(despues, "los ve solo");
  await despues.foto("15_ficha_con_cuenta");

  // otra invitación, que se abre en Safari de un iPhone: al terminar, cómo poner la app en el inicio
  const deNuevo = async () => {
    await h.db.query("delete from auth.users where email = $1", [MAIL_INVITADO]);
    await h.db.query(
      `update invitaciones set token = $2, usada_at = null, usuario_id = null, vence_at = now() + interval '1 day'
       where persona_id = $1`,
      [persona.id, "a".repeat(48)],
    );
  };
  await deNuevo();
  const { rows: quienes } = await h.db.query<{ nombre: string | null }>(
    "select nombre from perfiles where id = $1",
    [h.dueno],
  );
  const enIphone = await h.abrirEn(
    `/invitacion/${"a".repeat(48)}`,
    false,
    await h.otroNavegador(),
    true,
  );
  await enIphone.tocar("button", "Crear mi cuenta");
  await h.dormir(1500);
  await enIphone.tocar("button", "Crear passkey");
  await h.dormir(1500);
  await ver(enIphone, "¿Con qué pagás?");
  await enIphone.tocar("button", "Entrar a Financitapp");
  await h.dormir(1000);
  await ver(enIphone, "Poné Financitapp en tu inicio");
  await ver(enIphone, `te puede avisar cuando ${quienes[0]?.nombre ?? "alguien"} cargue un gasto`);
  await ver(enIphone, "entrá con Face ID");
  const pideCrearla = (t: Abierta) => t.leer(`document.body.innerText.includes("Crear passkey")`);
  if (await pideCrearla(enIphone)) mal.push("pide crear la passkey a quien ya la creó");
  await enIphone.foto("16_iphone_inicio");
  await enIphone.leer("location.reload()");
  await h.dormir(2000);
  await ver(enIphone, "Poné Financitapp en tu inicio");
  await enIphone.tocar("button", "Seguir en Safari");
  await h.dormir(2500);
  await ver(enIphone, "Acá vas a ver tu patrimonio y el mes");
  if (await enIphone.leer(`document.body.innerText.includes("Activar notificaciones")`))
    mal.push("en Safari del iPhone ofrece notificaciones que no pueden llegar");
  await enIphone.foto("17_iphone_adentro");

  // y sin crear la passkey: la misma pantalla se la pide antes de los pasos
  await deNuevo();
  const sinPasskey = await h.abrirEn(
    `/invitacion/${"a".repeat(48)}`,
    false,
    await h.otroNavegador(),
    true,
  );
  await sinPasskey.tocar("button", "Crear mi cuenta");
  await h.dormir(1500);
  await sinPasskey.tocar("button", "Ahora no");
  await sinPasskey.tocar("button", "Entrar a Financitapp");
  await h.dormir(1000);
  await ver(sinPasskey, "Poné Financitapp en tu inicio");
  await ver(sinPasskey, "Primero creá tu passkey");
  await sinPasskey.foto("18_iphone_sin_passkey");
  await sinPasskey.leer("location.reload()");
  await h.dormir(2000);
  await ver(sinPasskey, "Primero creá tu passkey");
  await sinPasskey.tocar("button", "Crear passkey");
  await h.dormir(1500);
  await ver(sinPasskey, "entrá con Face ID");
  if (await pideCrearla(sinPasskey)) mal.push("después de crear la passkey la sigue pidiendo");

  // «Ya no sirve» es un 404 a propósito
  for (const t of [suya, nueva, conCuenta, vieja, despues, enIphone, sinPasskey])
    mal.push(...t.fallas.map((f) => `error: ${f.split("\n")[0]}`));
  return mal;
}
