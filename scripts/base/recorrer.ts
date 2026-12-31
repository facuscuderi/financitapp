/**
 * Abre cada pantalla de la app con la sesión de una persona, sobre una copia local del último respaldo: qué errores da
 * y si se ve algo de otra cuenta. Las capturas quedan en la carpeta que se indique. No escribe en producción; los
 * precios se leen de financitapp.com, sin sesión.
 * Con `RUTAS=inversiones,daily` adelante, abre solo esas.
 * Con `invitacion` en vez de una cuenta, hace el circuito de invitar a alguien y crear la suya (`circuito.ts`).
 * Con `grupo`, dos cuentas de muestra cargan, cambian y borran lo del grupo, y se mira que las dos vean el mismo saldo
 * (`circuitoDeGrupo.ts`). No usa el respaldo.
 * Con `gestos`, desliza las tabs y arrastra un panel con el dedo, a 390 px si no se dice otra cosa (`gestos.ts`). Tampoco usa el respaldo.
 * Uso: npm run build && npm run recorrer -- [nuevo | la de siempre: dueno | invitacion | grupo | gestos] [carpeta de capturas] [ancho]
 */
import { type ChildProcess, spawn } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";
import { atender } from "./api";
import { abrir, elUltimo } from "./archivos";
import { datosDeLaCuenta, tokenDe } from "./auth";
import { atenderInvitacion, circuito, MAIL_INVITADO } from "./circuito";
import { circuitoDeGrupo, DOLAR, sembrarElGrupo } from "./circuitoDeGrupo";
import { DONDE, probarGestos, probarPanel, sembrarGestos } from "./gestos";
import { baseLocal, migraciones, migrar } from "./local";
import { restaurar } from "./restaurar";
import { UNA } from "./sembrar";

const quien = process.argv[2] ?? "nuevo";
const carpeta = process.argv[3] ?? mkdtempSync(join(tmpdir(), "recorrer-"));
/** Una tabla que llega 1,5 s después que las demás: así se ve si una pantalla la da por cargada antes de tiempo. */
const LENTA = process.env.LENTA;
const ancho = Number(process.argv[4] ?? (quien === "gestos" ? 390 : 1440));
/** Con cuentas de muestra, sin el respaldo. */
const deMuestra = quien === "grupo" || quien === "gestos";
mkdirSync(carpeta, { recursive: true });
/** La primera compra que hace la cuenta nueva: `PRIMERA=Binance,ETH` para probar otra. */
const PRIMERA = (process.env.PRIMERA ?? "Cocos,MELI").split(",") as [string, string];

const CHROME = [
  // `CHROME=/ruta/al/navegador` donde no está en ninguno de estos lugares
  process.env.CHROME ?? "",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
].find(existsSync);
if (!CHROME) throw new Error("Falta Google Chrome");
const SUPABASE = "https://omddarsajjgyhezclhvn.supabase.co";
/** `PUERTO=4281` para correr dos a la vez. */
const PUERTO = Number(process.env.PUERTO ?? 4181);
const PUERTO_CDP = PUERTO + 5153;
const base = `http://localhost:${PUERTO}`;
const RUTAS = [
  "/",
  "/confirmaciones",
  "/movimientos",
  "/gasto-del-mes",
  "/gasto-del-mes#cinco",
  "/daily",
  "/fijos",
  "/cuotas",
  "/inversiones",
  "/cuentas",
  "/freelance",
  "/mas",
  ...[
    "",
    "#cierres",
    "#personas",
    "#notificaciones",
    "#integ",
    "#reglas",
    "#acceso",
    "#papelera",
  ].map((s) => `/configuracion${s}`),
];

// ---- la base: el último respaldo, con las migraciones que falten y una cuenta recién creada ----
const db = await (deMuestra ? baseLocal() : delRespaldo());
async function delRespaldo() {
  const { migraciones: aplicadas, volcado } = abrir(elUltimo());
  const copia = await baseLocal(aplicadas);
  await restaurar(copia, volcado);
  await migrar(
    copia,
    migraciones().filter((m) => !aplicadas.includes(m)),
  );
  return copia;
}
if (deMuestra) await sembrarElGrupo(db);
if (quien === "gestos") await sembrarGestos(db);
const dueno = (
  await db.query<{ id: string }>("select id from perfiles order by created_at limit 1")
).rows[0]?.id;
if (!dueno) throw new Error("El respaldo no tiene ningún perfil");
if (!deMuestra)
  await db.query("insert into auth.users (id, email) values ($1, 'nueva@ejemplo.test')", [UNA]);
const usuario = quien === "nuevo" ? UNA : dueno;

/** Los nombres que cargó la otra cuenta: ninguno puede aparecer en la pantalla de esta. */
const ajenos = new Set<string>();
if (quien !== "dueno")
  for (const [tabla, col] of [
    ["personas", "nombre"],
    ["cuentas", "nombre"],
    ["medios_de_pago", "nombre"],
    ["plataformas", "nombre"],
    ["clientes", "nombre"],
    ["movimientos", "descripcion"],
    ["fijos", "descripcion"],
    ["planes_de_cuotas", "descripcion"],
  ])
    for (const r of (await db.query<{ v: string }>(`select distinct ${col} as v from ${tabla}`))
      .rows)
      if (r.v?.trim()) ajenos.add(r.v.trim());
// palabras de la app que además son el nombre de algo cargado: una sección, una pestaña y el banco que cualquiera conecta
for (const propia of ["Gastos", "Papelera", "Santander"]) ajenos.delete(propia);

// ---- la app compilada ----
const TIPOS: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
};
const servidor = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", base);
  if (quien === "grupo" && url.pathname === "/api/precios/dolar") {
    // fijo, para saber cuánto tiene que dar lo que está en dólares
    const mep = { compra: String(DOLAR), venta: String(DOLAR), fecha: new Date().toISOString() };
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ actualizado: mep.fecha, datos: { mep } }));
    return;
  }
  if (url.pathname.startsWith("/api/precios")) {
    const r = await fetch(`https://financitapp.com${url.pathname}${url.search}`).catch(() => null);
    res.writeHead(r?.status ?? 502, { "content-type": "application/json" });
    res.end(r ? await r.text() : "{}");
    return;
  }
  if (url.pathname.startsWith("/api/invitaciones")) {
    const partes: Buffer[] = [];
    for await (const parte of req) partes.push(parte as Buffer);
    const r = await atenderInvitacion(db, req, url, Buffer.concat(partes).toString());
    res.writeHead(r.status, { "content-type": "application/json" }).end(await r.text());
    return;
  }
  // sin service worker: su precarga compite con cada pantalla
  if (url.pathname === "/sw.js") {
    res.writeHead(200, { "content-type": "text/javascript" }).end("// vacío");
    return;
  }
  let archivo = join("dist/client", normalize(decodeURIComponent(url.pathname)));
  if (!existsSync(archivo) || statSync(archivo).isDirectory()) archivo = "dist/client/index.html";
  res.writeHead(200, {
    "content-type": TIPOS[extname(archivo)] ?? "application/octet-stream",
    "cache-control": "no-store",
  });
  res.end(readFileSync(archivo));
});
await new Promise<void>((r) => servidor.listen(PUERTO, r));

// ---- Chrome por el protocolo de DevTools, con un perfil que se borra al terminar ----
const perfil = mkdtempSync(join(tmpdir(), "recorrer-perfil-"));
const chrome: ChildProcess = spawn(
  CHROME,
  [
    "--headless=new",
    `--remote-debugging-port=${PUERTO_CDP}`,
    `--user-data-dir=${perfil}`,
    "--no-first-run",
    // la API local contesta por la de Supabase, que es otro origen
    "--disable-web-security",
    `--window-size=${ancho},900`,
  ],
  { stdio: "ignore" },
);
const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms));
let ws: WebSocket | undefined;
for (let i = 0; i < 50 && !ws; i++) {
  try {
    const v = (await (await fetch(`http://127.0.0.1:${PUERTO_CDP}/json/version`)).json()) as {
      webSocketDebuggerUrl: string;
    };
    ws = new WebSocket(v.webSocketDebuggerUrl);
  } catch {
    await dormir(200);
  }
}
if (!ws) throw new Error("Chrome no abrió");
const canal = ws;
await new Promise((r) => canal.addEventListener("open", r, { once: true }));

// biome-ignore lint/suspicious/noExplicitAny: los mensajes de DevTools no tienen tipos acá
type Suelto = any;
let id = 0;
const pendientes = new Map<number, (d: Suelto) => void>();
const cdp = (method: string, params: object = {}, sessionId?: string): Promise<Suelto> =>
  new Promise((ok, mal) => {
    const n = ++id;
    const tope = setTimeout(() => mal(new Error(`Chrome no contestó: ${method}`)), 15_000);
    pendientes.set(n, (r) => {
      clearTimeout(tope);
      ok(r);
    });
    canal.send(JSON.stringify({ id: n, method, params, sessionId }));
  });
/** Lo que pasa en cada pestaña: los errores y cuándo fue el último pedido a la base. */
const pestanas = new Map<string, { fallas: string[]; ultimo: number }>();
canal.addEventListener("message", async (m) => {
  const d = JSON.parse(String(m.data));
  if (d.id) {
    pendientes.get(d.id)?.(d.result ?? {});
    pendientes.delete(d.id);
    return;
  }
  const p = pestanas.get(d.sessionId);
  if (!p) return;
  if (d.method === "Runtime.exceptionThrown") {
    const e = d.params.exceptionDetails;
    p.fallas.push(e.exception?.description ?? e.text);
  } else if (d.method === "Runtime.consoleAPICalled" && d.params.type === "error") {
    p.fallas.push(d.params.args.map((a: Suelto) => a.value ?? a.description).join(" "));
  } else if (d.method === "Fetch.requestPaused") {
    p.ultimo = Date.now();
    const { request, requestId } = d.params;
    const url = new URL(request.url);
    if (LENTA && url.pathname.endsWith(`/${LENTA}`)) await dormir(1500);
    const token = /^Bearer [^.]+\.([^.]+)\./.exec(
      request.headers.Authorization ?? request.headers.authorization ?? "",
    )?.[1];
    const deQuien = token ? JSON.parse(atob(token)).sub : usuario;
    const r = url.pathname.startsWith("/rest/v1/")
      ? await atender(db, deQuien, request.method, url, request.postData)
      : url.pathname === "/auth/v1/verify"
        ? { status: 200, cuerpo: await sesionDelInvitado() }
        : conPasskeys.has(d.sessionId) && url.pathname.includes("/passkeys/registration/")
          ? { status: 200, cuerpo: url.pathname.endsWith("/options") ? OPCIONES : { id: "una" } }
          : request.method === "POST"
            ? { status: 400, cuerpo: { error_code: "validation_failed" } } // crear una passkey, sin quién la firme
            : { status: 200, cuerpo: [] }; // Auth: sin passkeys
    if (r.status >= 400 && url.pathname.startsWith("/rest/"))
      p.fallas.push(`${request.method} ${url.pathname}: ${JSON.stringify(r.cuerpo)}`);
    const respuesta = {
      requestId,
      responseCode: r.status,
      responseHeaders: [{ name: "content-type", value: "application/json" }],
      body: r.cuerpo === null ? "" : Buffer.from(JSON.stringify(r.cuerpo)).toString("base64"),
    };
    // si la pestaña ya se cerró, no hay a quién contestarle
    await cdp("Fetch.fulfillRequest", respuesta, d.sessionId).catch(() => undefined);
    p.ultimo = Date.now();
  }
});

/** Una sesión que no vence: la API local no mira la firma del token, solo de quién es. */
const sesionDe = (de: string) => ({
  access_token: tokenDe(de),
  refresh_token: "local",
  token_type: "bearer",
  expires_in: 86400,
  expires_at: Math.floor(Date.now() / 1000) + 86400,
  user: {
    id: de,
    aud: "authenticated",
    app_metadata: datosDeLaCuenta.get(de) ?? {},
    user_metadata: {},
  },
});
/** Lo que manda Auth para crear una passkey, y las pestañas que tienen con qué crearla. */
const OPCIONES = {
  challenge_id: "una",
  expires_at: 0,
  options: {
    challenge: "cHJ1ZWJhLWRlLXBhc3NrZXk",
    rp: { id: "localhost", name: "Financitapp" },
    user: { id: "dW5v", name: "una", displayName: "Una" },
    pubKeyCredParams: [{ type: "public-key", alg: -7 }],
    authenticatorSelection: { residentKey: "required", userVerification: "preferred" },
  },
};
const conPasskeys = new Set<string>();
/** Una pestaña de Safari en un iPhone, sin serlo: su nombre, sin avisos y con Face ID para las passkeys. */
const IPHONE = `delete window.PushManager;
  Object.defineProperty(navigator, "userAgent", { value: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1" });`;
/** Lo que contesta Auth al canjear el link de la invitación. */
async function sesionDelInvitado() {
  const { rows } = await db.query<{ id: string }>("select id from auth.users where email = $1", [
    MAIL_INVITADO,
  ]);
  return sesionDe(rows[0]?.id ?? "");
}
const entrarComo = (de: string) => `if (location.protocol !== "about:")
  localStorage.setItem("sb-omddarsajjgyhezclhvn-auth-token", ${JSON.stringify(JSON.stringify(sesionDe(de)))})`;
// Lo que se lee, sin los dibujos de los estados vacíos (traen datos de muestra).
const LEER = `(() => {
  const sobra = [...document.querySelectorAll("[aria-hidden=true]")];
  for (const e of sobra) e.style.visibility = "hidden";
  const t = document.body.innerText;
  for (const e of sobra) e.style.visibility = "";
  return t;
})()`;

type Pestana = (method: string, params?: object) => Promise<Suelto>;
async function tecla(en: Pestana, key: string, code: string, windowsVirtualKeyCode: number) {
  const t = { key, code, windowsVirtualKeyCode };
  await en("Input.dispatchKeyEvent", { type: "keyDown", ...t });
  await en("Input.dispatchKeyEvent", { type: "keyUp", ...t });
}

/** Leer, escribir y tocar en una pestaña, como lo haría una persona. */
function manos(en: Pestana) {
  const leer = async (expression: string) =>
    (await en("Runtime.evaluate", { expression, returnByValue: true })).result?.value;
  const escribir = async (text: string) => {
    await en("Input.insertText", { text });
    await dormir(250);
  };
  /** Clic en lo último que se ve con ese selector y ese texto (lo de arriba de todo). */
  const tocar = async (selector: string, texto: string) => {
    const p = await leer(`(() => {
      const e = [...document.querySelectorAll(${JSON.stringify(selector)})]
        .filter((x) => x.innerText.trim().startsWith(${JSON.stringify(texto)})).at(-1);
      if (!e) return null;
      e.scrollIntoView({ block: "center" });
      const r = e.getBoundingClientRect();
      return [r.x + r.width / 2, r.y + r.height / 2];
    })()`);
    if (!p) throw new Error(`no está «${texto}»`);
    const donde = { x: p[0], y: p[1], button: "left", clickCount: 1 };
    await en("Input.dispatchMouseEvent", { type: "mousePressed", ...donde });
    await en("Input.dispatchMouseEvent", { type: "mouseReleased", ...donde });
    await dormir(450);
  };
  return { leer, escribir, tocar };
}

/**
 * La primera compra de alguien sin plataformas, hecha con el teclado y el mouse: suma la plataforma en el modal, elige
 * un activo, la guarda y mira que quede valiendo algo. `en` habla con la pestaña, con el panel ya abierto.
 */
async function primeraCompra(
  en: Pestana,
  foto: (sufijo: string) => Promise<void>,
  plataforma: string,
  ticker: string,
): Promise<string[]> {
  const { leer, escribir, tocar } = manos(en);
  await escribir(plataforma); // el modal abre con el nombre en foco
  await foto(`_${plataforma}_modal`);
  await tocar(".fa-modal button", "Agregar");
  await tocar(".fa-select__trigger", "Elegí un activo");
  await escribir(ticker);
  await dormir(1200); // lo que busca en el mercado
  await tocar("[role=option]", "");
  await leer(`[...document.querySelectorAll(".fa-sheet label")]
    .find((l) => l.innerText.startsWith("Cantidad")).control.focus()`);
  await escribir("2");
  // una cripto que nadie tuvo todavía no trae precio: se escribe
  const sinPrecio = await leer(`(() => {
    const campo = [...document.querySelectorAll(".fa-sheet .fa-field")]
      .find((l) => l.innerText.startsWith("Precio de cada uno"));
    if (campo.querySelector(".fa-amountinput__ph")?.textContent !== "0") return false;
    campo.querySelector("input").focus();
    return true;
  })()`);
  if (sinPrecio) await escribir("100");
  await foto(`_${plataforma}_compra`);
  await tocar(".fa-sheet button", "Guardar");
  await dormir(4000); // lo que tarda en llegar el precio de un activo nuevo
  await foto(`_${plataforma}_hecha`);
  const texto: string = (await leer(LEER)) ?? "";
  const valor = /Invertido hoy\s+(\S+\s?[\d.,\s]+)/.exec(texto)?.[1]?.replace(/\s/g, "") ?? "";
  const mal =
    /[1-9]/.test(valor) && !/[-−]/.test(valor)
      ? []
      : [`la primera compra en ${plataforma} quedó en «${valor || "nada"}»`];
  // una segunda plataforma, desde la lista del panel
  await tecla(en, "n", "KeyN", 78);
  await dormir(900);
  await tocar(".fa-select__trigger", plataforma);
  await tocar("[role=option]", "Agregar plataforma");
  await escribir("Otra");
  await tocar(".fa-modal button", "Agregar");
  await foto(`_${plataforma}_otra`);
  const elegida = await leer(`document.querySelector(".fa-sheet .fa-select__trigger")?.innerText`);
  if (!String(elegida).startsWith("Otra"))
    mal.push(`la segunda plataforma no quedó elegida: ${elegida}`);
  return mal;
}

/** Una pestaña con la base local detrás. Sin sesión, en un navegador aparte: no ve la de las demás. */
async function pestana(conSesion: boolean, browserContextId?: string, de = usuario) {
  const { targetId } = await cdp("Target.createTarget", { url: "about:blank", browserContextId });
  const { sessionId: s } = await cdp("Target.attachToTarget", { targetId, flatten: true });
  const p = { fallas: [] as string[], ultimo: Date.now() };
  pestanas.set(s, p);
  const en = (method: string, params?: object) => cdp(method, params, s);
  await en("Page.enable");
  await en("Runtime.enable");
  await en("Fetch.enable", { patterns: [{ urlPattern: `${SUPABASE}/*` }] });
  await en("Emulation.setFocusEmulationEnabled", { enabled: true });
  await en("Emulation.setDeviceMetricsOverride", {
    width: ancho,
    height: 900,
    deviceScaleFactor: 1,
    mobile: ancho < 768,
  });
  // la oferta de las notificaciones taparía cada pantalla: tiene su recorrido (avisosEnChrome.ts)
  await en("Page.addScriptToEvaluateOnNewDocument", {
    source: `if (location.protocol !== "about:") localStorage.setItem("fa-notificaciones", '{"veces":3,"ultima":0}')`,
  });
  if (conSesion) await en("Page.addScriptToEvaluateOnNewDocument", { source: entrarComo(de) });
  const foto = async (nombre: string) => {
    const { data } = await en("Page.captureScreenshot", { format: "png" });
    if (data) writeFileSync(join(carpeta, `${nombre}.png`), Buffer.from(data, "base64"));
  };
  return { targetId, sesion: s as string, p, en, foto };
}

async function mirar(ruta: string): Promise<string[]> {
  const { targetId, p, en, foto: sacar } = await pestana(true);
  await en("Page.navigate", { url: base + ruta });
  await dormir(700);
  // hasta que deje de pedir datos
  for (let i = 0; i < 60 && Date.now() - p.ultimo < 700; i++) await dormir(100);
  // con la compu ocupada, la app puede tardar en aparecer
  let texto = "";
  for (let i = 0; i < 25 && texto.length < 60; i++) {
    if (i) await dormir(200);
    const leido = await en("Runtime.evaluate", { expression: LEER, returnByValue: true });
    texto = leido.result?.value ?? "";
  }
  const lineas = new Set(texto.split(/[\n\t]/).map((l) => l.trim()));
  const visto = [...ajenos].filter((a) => lineas.has(a));
  const foto = async (sufijo = "") => {
    await sacar((ruta.replace(/[^a-z-]+/g, "_").replace(/^_/, "") || "inicio") + sufijo);
  };
  await foto();
  // el panel de carga de la pantalla, con su atajo
  if (!ruta.includes("#") && !ruta.includes("configuracion")) {
    await tecla(en, "n", "KeyN", 78);
    await dormir(900);
    await foto("_panel");
  }
  let compra: string[] = [];
  if (ruta === "/inversiones" && quien === "nuevo")
    compra = await primeraCompra(en, foto, PRIMERA[0], PRIMERA[1]).catch((e: Error) => [e.message]);
  await cdp("Target.closeTarget", { targetId });
  return [
    ...compra,
    ...p.fallas.map((f) => `error: ${f.split("\n")[0]}`),
    ...(visto.length ? [`se ve de la otra cuenta: ${visto.join(", ")}`] : []),
    ...(texto.length < 60 ? ["la pantalla quedó casi vacía"] : []),
  ];
}

let mal = 0;
const faltan = process.env.RUTAS?.split(",").map((r) => `/${r}`) ?? [...RUTAS];
async function tanda() {
  for (let ruta = faltan.shift(); ruta; ruta = faltan.shift()) {
    const problemas = await mirar(ruta).catch((e: Error) => [e.message]);
    if (problemas.length) mal++;
    console.log(
      `${problemas.length ? "✗" : "✓"} ${ruta}${problemas.map((x) => `\n    ${x}`).join("")}`,
    );
  }
}
const otroNavegador = async () =>
  (await cdp("Target.createBrowserContext")).browserContextId as string;
if (quien === "grupo") {
  const problemas = await circuitoDeGrupo({
    db,
    dormir,
    enTelefono: ancho < 768,
    // cada persona en su navegador
    abrirComo: async (de) => {
      const t = await pestana(true, await otroNavegador(), de);
      return {
        ...manos(t.en),
        foto: t.foto,
        fallas: t.p.fallas,
        ir: async (ruta) => {
          await t.en("Page.navigate", { url: base + ruta });
          await dormir(500);
          for (let i = 0; i < 50 && Date.now() - t.p.ultimo < 350; i++) await dormir(70);
        },
        tecla: (k, code, n) => tecla(t.en, k, code, n),
      };
    },
  }).catch((e: Error) => [e.message]);
  mal = problemas.length;
  for (const x of problemas) console.log(`✗ ${x}`);
} else if (quien === "gestos") {
  // cada pantalla en su pestaña, a la vez
  const una = async (prueba: typeof probarPanel) => {
    const t = await pestana(true, await otroNavegador(), UNA);
    const problemas = await prueba({
      en: t.en,
      dormir,
      foto: t.foto,
      ir: async (ruta) => {
        await t.en("Page.navigate", { url: base + ruta });
        await dormir(700);
        for (let i = 0; i < 50 && Date.now() - t.p.ultimo < 350; i++) await dormir(70);
      },
    }).catch((e: Error) => {
      console.log(`✗ ${e.message}`);
      return [e.message];
    });
    for (const x of t.p.fallas) console.log(`✗ ${x}`);
    return problemas.length + t.p.fallas.length;
  };
  const tabs = DONDE.map(
    (cual): typeof probarPanel =>
      (h) =>
        probarGestos(h, cual),
  );
  mal = (await Promise.all([...tabs, probarPanel].map(una))).reduce((a, b) => a + b, 0);
} else if (quien === "invitacion") {
  const abrirEn = async (ruta: string, conSesion: boolean, contexto?: string, iphone = false) => {
    const t = await pestana(conSesion, contexto);
    if (iphone) {
      conPasskeys.add(t.sesion);
      await t.en("Page.addScriptToEvaluateOnNewDocument", { source: IPHONE });
      await t.en("WebAuthn.enable");
      await t.en("WebAuthn.addVirtualAuthenticator", {
        options: {
          protocol: "ctap2",
          transport: "internal",
          hasResidentKey: true,
          hasUserVerification: true,
          isUserVerified: true,
          automaticPresenceSimulation: true,
        },
      });
    }
    await t.en("Page.navigate", { url: base + ruta });
    await dormir(2500);
    return { ...t, ...manos(t.en), fallas: t.p.fallas };
  };
  const problemas = await circuito({
    db,
    dueno,
    ajenos,
    abrirEn,
    otroNavegador,
    dormir,
    LEER,
    enTelefono: ancho < 768,
  }).catch((e: Error) => [e.message]);
  mal = problemas.length;
  for (const x of problemas) console.log(`✗ ${x}`);
} else await Promise.all([tanda(), tanda(), tanda()]);
console.log(
  `${mal ? `${mal} pantallas con algo para mirar` : "Todas bien"}. Capturas en ${carpeta}`,
);

await cdp("Browser.close");
canal.close();
servidor.close();
servidor.closeAllConnections();
await db.close();
await dormir(500);
chrome.kill();
rmSync(perfil, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
process.exitCode = mal ? 1 : 0;
