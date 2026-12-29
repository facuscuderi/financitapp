/**
 * Los avisos push de punta a punta en Chrome, sobre la base local y con las rutas de verdad del Worker: activarlos, que llegue uno
 * de prueba, cada baja (apagar, sacar, cerrar sesión, otra cuenta, vencido) y el de un gasto que carga la otra persona del grupo, hasta
 * abrirlo. La cola es una lista: no espera el minuto. El aviso sale por el servicio de Google, así que hace
 * falta internet; la clave es una inventada para la corrida. No usa el respaldo ni toca producción.
 * Con `ANTES=<carpeta dist/client de otro build>`, instala primero esa versión y mira que la nueva la reemplace sin romperla.
 * Uso: npm run build && npm run recorrer-avisos -- [carpeta de capturas] [ancho]
 */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";
import { servirApp } from "../../worker/app";
import { atenderCola, avisoDeLaBase, type Mensaje } from "../../worker/avisos/cola";
import { avisos } from "../../worker/avisos/rutas";
import { atender } from "./api";
import { supabaseLocal, tokenDe } from "./auth";
import { sembrarElGrupo } from "./circuitoDeGrupo";
import { baseLocal } from "./local";
import { idDe, OTRA, UNA } from "./sembrar";

const carpeta = process.argv[2] ?? mkdtempSync(join(tmpdir(), "avisos-"));
const ancho = Number(process.argv[3] ?? 1440);
const ANTES = process.env.ANTES;
const PUERTO = Number(process.env.PUERTO ?? 4381);
const base = `http://localhost:${PUERTO}`;
const SUPABASE = "https://omddarsajjgyhezclhvn.supabase.co";
const LOCAL = "https://base.test";
const CHROME = [
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
].find(existsSync);
if (!CHROME) throw new Error("Falta Google Chrome");
mkdirSync(carpeta, { recursive: true });
const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms));

const db = await baseLocal();
await sembrarElGrupo(db);
const filas = async () =>
  (
    await db.query<{ id: string; owner_id: string; nombre: string; ultimo_at: string | null }>(
      "select id, owner_id, nombre, ultimo_at from dispositivos order by created_at",
    )
  ).rows;

// ---- la app y el Worker ----
const deVerdad = globalThis.fetch;
const local = supabaseLocal(db);
/** Como si el servicio ya se hubiera enterado de la baja: de verdad tarda de segundos a un minuto. */
let vencio = false;
globalThis.fetch = async (a, b) => {
  if (String(a).startsWith(LOCAL)) return local(a as string, b);
  if (vencio && b?.method === "POST") return new Response(null, { status: 410 });
  const res = await deVerdad(a, b);
  // qué contestó el servicio del navegador
  if (b?.method === "POST") console.log(`  ${new URL(String(a)).host}: ${res.status}`);
  return res;
};
const { privateKey } = (await crypto.subtle.generateKey(
  { name: "ECDSA", namedCurve: "P-256" },
  true,
  ["sign", "verify"],
)) as CryptoKeyPair;
const cola: Mensaje[] = [];
const FIRMA = `v1,whsec_${Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64")}`;
await db.query("insert into vault.decrypted_secrets values ('avisos_firma', $1)", [FIRMA]);
const env: Record<string, unknown> = {
  AVISOS_SECRET: FIRMA,
  AVISOS: {
    send: async (m: Mensaje) => cola.push(m),
    sendBatch: async (ms: { body: Mensaje }[]) => cola.push(...ms.map((m) => m.body)),
  },
  SUPABASE_URL: LOCAL,
  SUPABASE_SECRET_KEY: "sb_secret_prueba",
  VAPID_CLAVE: JSON.stringify(await crypto.subtle.exportKey("jwk", privateKey)),
};
const TIPOS: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".webmanifest": "application/manifest+json",
};
let dist = ANTES ?? "dist/client";
const archivo = (ruta: string) => {
  const f = join(dist, normalize(decodeURIComponent(ruta)));
  if (!extname(f) || !existsSync(f)) return null;
  return new Response(new Uint8Array(readFileSync(f)), {
    headers: { "content-type": TIPOS[extname(f)] ?? "application/octet-stream" },
  });
};
const servidor = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", base);
  const partes: Buffer[] = [];
  for await (const p of req) partes.push(p as Buffer);
  const pedido = new Request(url, {
    method: req.method,
    headers: Object.entries(req.headers).flatMap(([k, v]) =>
      typeof v === "string" ? [[k, v] as [string, string]] : [],
    ),
    body: partes.length ? Buffer.concat(partes).toString() : undefined,
  });
  const r = url.pathname.startsWith("/api/avisos")
    ? await (url.pathname === "/api/avisos" ? avisoDeLaBase : avisos)(pedido, env as unknown as Env)
    : url.pathname.startsWith("/api/")
      ? new Response("{}", { status: 503 })
      : (archivo(url.pathname) ??
        (await servirApp(pedido, {
          fetch: async (x) =>
            archivo(new URL(x.url).pathname) ?? new Response("No existe", { status: 404 }),
        })));
  // lo que contesta el Worker, para saber dónde falló
  if (url.pathname.startsWith("/api/avisos/") && !r.ok)
    console.log(`  ${url.pathname}: ${r.status} ${await r.clone().text()}`);
  res.writeHead(r.status, { ...Object.fromEntries(r.headers), "cache-control": "no-cache" });
  res.end(Buffer.from(await r.arrayBuffer()));
});
await new Promise<void>((r) => servidor.listen(PUERTO, r));

// ---- Chrome ----
const perfil = mkdtempSync(join(tmpdir(), "avisos-perfil-"));
const chrome = spawn(
  CHROME,
  [
    "--headless=new",
    `--remote-debugging-port=${PUERTO + 5000}`,
    `--user-data-dir=${perfil}`,
    "--no-first-run",
    "--disable-web-security",
    `--window-size=${ancho},900`,
  ],
  { stdio: "ignore" },
);
// biome-ignore lint/suspicious/noExplicitAny: los mensajes de DevTools no tienen tipos acá
type Suelto = any;
let canal: WebSocket | undefined;
for (let i = 0; i < 50 && !canal; i++) {
  const v = await deVerdad(`http://127.0.0.1:${PUERTO + 5000}/json/version`)
    .then((r) => r.json() as Suelto)
    .catch(() => null);
  if (v) canal = new WebSocket(v.webSocketDebuggerUrl);
  else await dormir(200);
}
if (!canal) throw new Error("Chrome no abrió");
const ws = canal;
await new Promise((r) => ws.addEventListener("open", r, { once: true }));
let n = 0;
const pendientes = new Map<number, (d: Suelto) => void>();
const cdp = (method: string, params: object = {}, sessionId?: string): Promise<Suelto> =>
  new Promise((ok, no) => {
    const id = ++n;
    const tope = setTimeout(() => no(new Error(`Chrome no contestó: ${method}`)), 30_000);
    pendientes.set(id, (d) => {
      clearTimeout(tope);
      if (d.error) no(new Error(`${method}: ${d.error.message}`));
      else ok(d.result);
    });
    ws.send(JSON.stringify({ id, method, params, sessionId }));
  });
const fallas: string[] = [];
/** Lo que Chrome anota de los avisos: `getNotifications()` no los da en Windows, que los muestra él. */
const segundoPlano: Suelto[] = [];
ws.addEventListener("message", async (m) => {
  const d = JSON.parse(String(m.data));
  if (d.id) {
    pendientes.get(d.id)?.(d);
    pendientes.delete(d.id);
  } else if (d.method === "BackgroundService.backgroundServiceEventReceived") {
    segundoPlano.push(d.params.backgroundServiceEvent);
  } else if (d.method === "Runtime.consoleAPICalled" && d.params.type === "warning") {
    console.log(
      `  consola: ${d.params.args.map((x: Suelto) => x.value ?? x.description).join(" ")}`,
    );
  } else if (d.method === "Runtime.exceptionThrown") {
    const e = d.params.exceptionDetails;
    fallas.push(e.exception?.description ?? e.text);
  } else if (d.method === "Fetch.requestPaused") {
    const { request, requestId } = d.params;
    const url = new URL(request.url);
    const token = /^Bearer [^.]+\.([^.]+)\./.exec(
      request.headers.Authorization ?? request.headers.authorization ?? "",
    )?.[1];
    const r =
      url.pathname.startsWith("/rest/v1/") && token
        ? await atender(db, JSON.parse(atob(token)).sub, request.method, url, request.postData)
        : { status: url.pathname.endsWith("/logout") ? 204 : 200, cuerpo: [] };
    if (r.status >= 400) fallas.push(`${request.method} ${url.pathname}: ${JSON.stringify(r)}`);
    await cdp(
      "Fetch.fulfillRequest",
      {
        requestId,
        responseCode: r.status,
        responseHeaders: [{ name: "content-type", value: "application/json" }],
        body: r.cuerpo === null ? "" : Buffer.from(JSON.stringify(r.cuerpo)).toString("base64"),
      },
      d.sessionId,
    ).catch(() => undefined);
  }
});

const sesionDe = (id: string, invito?: string) =>
  JSON.stringify({
    access_token: tokenDe(id),
    refresh_token: "local",
    token_type: "bearer",
    expires_in: 86400,
    expires_at: Math.floor(Date.now() / 1000) + 86400,
    user: { id, aud: "authenticated", app_metadata: invito ? { invito } : {}, user_metadata: {} },
  });
const SESION = "sb-omddarsajjgyhezclhvn-auth-token";

async function pestana(ruta: string, antes = "") {
  const { targetId } = await cdp("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await cdp("Target.attachToTarget", { targetId, flatten: true });
  const en = (method: string, params?: object) => cdp(method, params, sessionId);
  await en("Page.enable");
  await en("Runtime.enable");
  await en("Fetch.enable", { patterns: [{ urlPattern: `${SUPABASE}/*` }] });
  for (const service of ["pushMessaging", "notifications"]) {
    await en("BackgroundService.startObserving", { service });
    await en("BackgroundService.setRecording", { service, shouldRecord: true });
  }
  await en("Emulation.setFocusEmulationEnabled", { enabled: true });
  await en("Emulation.setDeviceMetricsOverride", {
    width: ancho,
    height: 900,
    deviceScaleFactor: 1,
    mobile: ancho < 768,
  });
  if (antes) await en("Page.addScriptToEvaluateOnNewDocument", { source: antes });
  const leer = async (expression: string) => {
    const r = await en("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description);
    return r.result?.value;
  };
  const ir = async (a: string) => {
    await en("Page.navigate", { url: base + a });
    await dormir(500);
  };
  await ir(ruta);
  /** Espera a que algo sea cierto en la página. */
  const hasta = async (js: string, ms = 12_000) => {
    for (const fin = Date.now() + ms; Date.now() < fin; await dormir(150))
      if (await leer(js).catch(() => false)) return true;
    return false;
  };
  const dice = (texto: string, ms?: number) =>
    hasta(`document.body.innerText.includes(${JSON.stringify(texto)})`, ms);
  return {
    leer,
    ir,
    hasta,
    dice,
    en,
    recargar: async () => {
      await en("Page.reload");
      await dormir(500);
    },
    foto: async (nombre: string) => {
      await dormir(1500); // el dibujo termina de aparecer
      const { data } = await en("Page.captureScreenshot", { format: "png" });
      writeFileSync(join(carpeta, `${nombre}.png`), Buffer.from(data, "base64"));
    },
    /** Un toque de verdad: el permiso se pide solo adentro de uno. */
    tocar: async (texto: string, selector = "button, [role=switch], label") => {
      const p = await leer(`(() => {
        const e = [...document.querySelectorAll(${JSON.stringify(selector)})]
          .filter((x) => x.checkVisibility() && ((x.innerText ?? "").trim().startsWith(${JSON.stringify(texto)})
            || (x.getAttribute("aria-label") ?? "").startsWith(${JSON.stringify(texto)}))).at(-1);
        if (!e) return null;
        e.scrollIntoView({ block: "center" });
        const r = e.getBoundingClientRect();
        return [r.x + r.width / 2, r.y + r.height / 2];
      })()`);
      if (!p) throw new Error(`no está «${texto}»`);
      const donde = { x: p[0], y: p[1], button: "left", clickCount: 1 };
      await en("Input.dispatchMouseEvent", { type: "mousePressed", ...donde });
      await en("Input.dispatchMouseEvent", { type: "mouseReleased", ...donde });
    },
    cerrar: () => cdp("Target.closeTarget", { targetId }),
  };
}

let mal = 0;
const ver = (que: string, bien: boolean) => {
  console.log(`${bien ? "✓" : "✗"} ${que}`);
  if (!bien) mal++;
};
const permiso = (setting: "granted" | "denied" | "prompt") =>
  cdp("Browser.setPermission", { origin: base, permission: { name: "notifications" }, setting });
const SUSCRIPCION = `navigator.serviceWorker.getRegistration()
  .then((r) => r?.pushManager.getSubscription()).then((s) => s?.endpoint ?? null)`;
const AVISOS = "/configuracion#notificaciones";

try {
  // una página que no es la app, para dejar la sesión puesta antes de abrirla
  const t = await pestana("/api/nada");
  const entrar = (id: string, invito?: string) =>
    t.leer(`localStorage.setItem("${SESION}", ${JSON.stringify(sesionDe(id, invito))})`);
  await entrar(UNA);
  const ACTIVO = `navigator.serviceWorker.getRegistration().then((r) => r?.active?.state === "activated" && !!navigator.serviceWorker.controller)`;

  if (ANTES) {
    await t.ir("/configuracion");
    ver("la versión de antes queda instalada", await t.hasta(ACTIVO, 30_000));
    ver(
      "y no tiene la sección",
      !(await t.leer(`document.body.innerText.includes("Mandar una de prueba")`)),
    );
    dist = "dist/client";
    await t.recargar();
    ver(
      "la nueva la reemplaza sola",
      await t.hasta(
        `caches.keys().then(async (ks) => (await Promise.all(ks.map(async (k) => (await (await caches.open(k)).keys()).map((r) => r.url)))).flat().some((u) => /assets\\/Avisos-/.test(u)))`,
        30_000,
      ),
    );
    await dormir(1500);
  }
  await t.ir(AVISOS);
  await t.recargar();
  ver("la app abre con el service worker nuevo", await t.dice("Activá las notificaciones en este"));
  ver("y queda andando", await t.hasta(ACTIVO, 30_000));
  // la app instalada tiene que abrir sin red y con su propio index.html
  dist = "no-existe";
  await t.recargar();
  ver("abre también si el servidor no da nada", await t.dice("Configuración"));
  dist = "dist/client";
  await t.recargar();
  await t.dice("Activá las notificaciones en este");
  await t.foto("1_apagados");

  await permiso("denied");
  await t.recargar();
  ver("bloqueados: explica cómo destrabarlos", await t.dice("Las notificaciones están bloqueadas"));
  await t.tocar("Ya las permití");
  ver("y si siguen así, lo dice", await t.dice("Siguen bloqueadas"));
  await t.foto("2_bloqueados");

  await permiso("granted");
  const { VAPID_CLAVE } = env;
  delete env.VAPID_CLAVE;
  await t.recargar();
  ver(
    "sin la clave en el Worker, avisa que no están",
    await t.dice("no están disponibles por ahora"),
  );
  await t.foto("3_caidos");
  env.VAPID_CLAVE = VAPID_CLAVE as string;
  await t.recargar();
  await t.dice("Activá las notificaciones en este");
  // el cartel del permiso hace como que se sale y se vuelve a la app: no puede cortar lo que se está activando
  await t.leer(
    `window.volver = setInterval(() => document.dispatchEvent(new Event("visibilitychange")), 100)`,
  );
  await t.tocar("Activar notificaciones");
  // en un perfil recién creado, el primer registro con Google tarda
  const desde = Date.now();
  const activos = await t.dice("Dónde te llegan", 45_000);
  ver(`se activan (${Math.round((Date.now() - desde) / 1000)} s)`, activos);
  await t.leer("clearInterval(window.volver)");
  await dormir(500);
  const [primera] = await filas();
  ver(`queda guardado como «${primera?.nombre}»`, primera?.owner_id === UNA);

  await t.tocar("Mandar una de prueba");
  const salio = await t.dice("Te mandamos una a este dispositivo", 50_000);
  ver("el Worker lo manda", salio);
  if (!salio) await t.foto("no_salio");
  const paso = async (servicio: string, evento: RegExp) => {
    for (const fin = Date.now() + 20_000; Date.now() < fin; await dormir(150)) {
      const e = segundoPlano.find((x) => x.service === servicio && evento.test(x.eventName));
      if (e) return JSON.stringify(e.eventMetadata);
    }
    return null;
  };
  ver("Chrome lo recibe", (await paso("pushMessaging", /received/i)) !== null);
  const mostrado = await paso("notifications", /displayed/i);
  ver(`y lo muestra: ${mostrado}`, !!mostrado?.includes("Las notificaciones funcionan"));
  if (process.env.SOLO_MANDAR) throw new Error("hasta acá");
  ver("queda anotado cuándo", !!(await filas())[0]?.ultimo_at);

  await db.query(
    `insert into dispositivos (owner_id, endpoint, p256dh, auth, nombre, ultimo_at)
     values ($1, 'https://web.push.apple.com/prueba', $2, $3, 'iPhone', now())`,
    [UNA, "B".repeat(87), "A".repeat(22)],
  );
  await t.recargar();
  ver("se ven los otros dispositivos", await t.dice("iPhone"));
  await dormir(500);
  await t.foto("4_activos");

  // qué te avisa
  const guardadas = async () =>
    (
      await db.query<Record<string, boolean>>(
        "select gastos, cambios, pagos, montos from preferencias_de_avisos where owner_id = $1",
        [UNA],
      )
    ).rows[0];
  const prendida = (texto: string) =>
    `[...document.querySelectorAll(".fa-switchrow")].find((x) => x.innerText.startsWith(${JSON.stringify(texto)}))?.querySelector("[role=switch]").getAttribute("aria-checked") === "true"`;
  ver(
    "sin elegir nada, todo prendido",
    !(await guardadas()) && (await t.leer(prendida("Un gasto"))),
  );
  await t.tocar("Plata que se pasan");
  await t.tocar("Mostrar los montos");
  ver("la muestra cambia con la perilla", await t.dice("Abrí Financitapp para ver tu parte"));
  await dormir(800);
  ver(
    "cada una se guarda sola",
    JSON.stringify(await guardadas()) ===
      JSON.stringify({ gastos: true, cambios: true, pagos: false, montos: false }),
  );
  await t.foto("4b_montos_ocultos");
  await t.recargar();
  await t.dice("Qué te avisa");
  await dormir(800);
  ver("y sigue así al volver", !(await t.leer(prendida("Mostrar los montos"))));
  await db.exec("alter table preferencias_de_avisos rename to otra");
  await t.tocar("Un gasto nuevo");
  ver("si no se puede guardar, lo dice", await t.dice("No se pudo guardar"));
  ver("y vuelve a como estaba", await t.hasta(prendida("Un gasto nuevo")));
  await db.exec("alter table otra rename to preferencias_de_avisos");
  fallas.length = 0;
  await db.exec("delete from preferencias_de_avisos");
  await t.recargar();
  await t.dice("Sacar");
  await t.tocar("Sacar iPhone");
  ver("se saca otro", (await t.dice("Sacaste el iPhone")) && (await filas()).length === 1);

  await t.tocar("Notificaciones en este", "[role=switch], label");
  ver("se apagan", await t.dice("Activá las notificaciones en este"));
  ver("sin dejar nada", !(await filas()).length && !(await t.leer(SUSCRIPCION)));

  const activar = async () => {
    await t.dice("Activá las notificaciones en este");
    await t.tocar("Activar notificaciones");
    return t.dice("Dónde te llegan", 30_000);
  };
  ver("se vuelven a activar", await activar());
  await db.query("delete from dispositivos");
  await t.recargar();
  ver("sacado desde otro lado, acá se corta", await t.dice("Activá las notificaciones en este"));
  ver("también en el navegador", !(await t.leer(SUSCRIPCION)));

  await activar();
  // se corta sin avisarle a la base: el servicio contesta que venció
  await t.leer(
    `navigator.serviceWorker.getRegistration().then((r) => r.pushManager.getSubscription()).then((s) => s.unsubscribe())`,
  );
  await db.query("update dispositivos set created_at = now() - interval '1 day'"); // uno nuevo no se borra
  vencio = true;
  await t.tocar("Mandar una de prueba");
  ver("uno vencido lo dice", await t.dice("había dejado de recibirlas"));
  vencio = false;
  ver("y se borra", !(await filas()).length);

  ver("otra vez activos", await activar());
  await entrar(OTRA);
  await t.recargar();
  ver(
    "con otra cuenta en este navegador se cortan",
    await t.dice("Activá las notificaciones en este"),
  );
  ver("y no le llegan a ella", !(await t.leer(SUSCRIPCION)));

  await db.query("delete from dispositivos");
  await entrar(UNA);
  await t.recargar();
  ver("activos antes de salir", await activar());
  if (ancho < 768) await t.ir("/mas");
  else {
    await t.tocar("", ".yo, .fa-navuser, [aria-haspopup=menu]");
    await dormir(500);
  }
  await t.tocar("Cerrar sesión", "button, [role=menuitem], [role=option], a, li");
  ver("al cerrar sesión se borra", await t.hasta(`!localStorage.getItem("${SESION}")`));
  ver("de la base y del navegador", !(await filas()).length && !(await t.leer(SUSCRIPCION)));

  // la oferta al abrir la app
  const oferta = "Enterate de lo que comparten";
  const conGrupo = "Enterate cuando Vera cargue algo";
  await permiso("prompt");
  await entrar(UNA);
  await t.ir("/daily");
  await t.recargar();
  ver("al abrir la app se ofrecen", await t.dice(oferta));
  await t.foto("7_oferta");
  await t.tocar("Ahora no");
  await t.recargar();
  await dormir(3000);
  ver("con «Ahora no» no vuelve enseguida", !(await t.dice(oferta, 500)));
  // a quien invitaron, antes del grupo: una franja en su Dashboard, y nunca las dos cosas
  const franja = "Enterate cuando Vera arme el grupo.";
  await entrar(OTRA, "Vera");
  await t.leer(`localStorage.removeItem("fa-notificaciones")`);
  await t.ir("/");
  await t.recargar();
  ver("a quien invitaron, una franja en su Dashboard", await t.dice(franja));
  await dormir(3000);
  ver("sin el modal encima", !(await t.dice(oferta, 300)));
  await t.foto("7b_franja");
  await t.tocar("Ahora no");
  ver("«Ahora no» la saca", !(await t.dice(franja, 500)));
  await t.recargar();
  await dormir(3000);
  ver("y no vuelve ninguna de las dos", !(await t.dice("Enterate", 300)));
  await t.leer(`localStorage.removeItem("fa-notificaciones")`);
  await t.ir("/daily");
  await t.recargar();
  ver("si abre en otra pantalla, el modal", await t.dice(oferta));
  await t.tocar("Ahora no");
  await t.ir("/");
  await dormir(2500);
  ver("y después no está la franja", !(await t.dice(franja, 300)));
  await t.leer(`localStorage.removeItem("fa-notificaciones")`);
  await permiso("granted");
  await t.recargar();
  await t.dice(franja);
  await t.tocar("Activar notificaciones");
  ver("se activan desde la franja", await t.dice("Listo, te llegan a este dispositivo", 45_000));
  ver("y se va", !(await t.dice(franja, 500)));
  await t.recargar();
  await dormir(3000);
  ver("con todo activo no se ofrece nada", !(await t.dice("Enterate", 300)));
  await db.query("delete from dispositivos");
  await permiso("prompt");
  await entrar(UNA);
  await t.leer(
    `localStorage.setItem("fa-notificaciones", JSON.stringify({ veces: 1, ultima: Date.now() - 8 * 864e5 }))`,
  );
  await t.ir("/daily");
  await t.recargar();
  ver("a la semana, sí", await t.dice(oferta));
  const armado = await atender(
    db,
    UNA,
    "POST",
    new URL(`${LOCAL}/rest/v1/rpc/crear_grupo`),
    JSON.stringify({ p_nombre: "Los dos", p_persona: idDe(UNA, 1), p_desde: "2026-12" }),
  );
  if (armado.status >= 400) throw new Error(JSON.stringify(armado.cuerpo));
  // la otra persona del grupo, en el suyo
  await entrar(OTRA);
  await t.recargar();
  ver("con un grupo dice con quién", await t.dice(conGrupo));
  await t.foto("8_oferta_con_grupo");
  await permiso("granted");
  await t.tocar("Activar notificaciones");
  ver("se activan desde ahí", await t.dice("Listo, te llegan a este dispositivo", 45_000));
  ver("y queda guardado", (await filas()).length === 1);
  await t.recargar();
  await dormir(3000);
  ver("activas, no se ofrecen más", !(await t.dice(conGrupo, 500)));
  await t.ir("/configuracion#avisos");
  ver("el link de antes abre Notificaciones", await t.dice("Dónde te llegan"));

  // los del grupo: Vera carga y a Nico, que está acá, le llega
  const comoVera = async (f: string, args: object) => {
    const r = await atender(
      db,
      UNA,
      "POST",
      new URL(`${LOCAL}/rest/v1/rpc/${f}`),
      JSON.stringify(args),
    );
    if (r.status >= 400) throw new Error(JSON.stringify(r.cuerpo));
    return r.cuerpo as string;
  };
  /** El pedido que dejó la base, firmado por ella, y lo que hace la cola con él. */
  const llega = async (espera = true) => {
    segundoPlano.length = 0;
    const { rows } = await db.query<{ cuerpo: string; headers: Record<string, string> }>(
      "select body::text as cuerpo, headers from net.pedidos order by id desc limit 1",
    );
    const r = await deVerdad(`${base}/api/avisos`, {
      method: "POST",
      headers: rows[0]?.headers,
      body: rows[0]?.cuerpo,
    });
    let abre = "";
    for (let m = cola.shift(); m; m = cola.shift()) {
      if (m.que === "mandar") abre = m.aviso.abre;
      let volver = false;
      const uno = { body: m, attempts: 1, ack: () => {}, retry: () => (volver = true) };
      for (let i = 0; i < 15 && (i === 0 || volver); i++) {
        if (volver) await dormir(3000); // Google todavía no reconoce la dirección
        volver = false;
        await atenderCola({ messages: [uno] } as never, env as unknown as Env);
      }
    }
    const mostrado = espera ? await paso("notifications", /displayed/i) : null;
    return { status: r.status, abre, mostrado: mostrado ?? "" };
  };
  const grupo = armado.cuerpo as string;
  const quienes = (
    await db.query<{ id: string; usuario_id: string }>(
      "select id, usuario_id from public.miembros where grupo_id = $1",
      [grupo],
    )
  ).rows;
  const vera = quienes.find((m) => m.usuario_id === UNA)?.id;
  const gasto = "99999999-0000-4000-8000-000000000001";
  const fecha = new Intl.DateTimeFormat("sv", { dateStyle: "short" }).format(new Date());
  await db.query("delete from net.pedidos");
  await comoVera("guardar_gasto", {
    p_id: gasto,
    p_grupo: grupo,
    p_version: null,
    p_descripcion: "Merienda en Las Violetas",
    p_fecha: fecha,
    p_hora: "17:00",
    p_total: "20000",
    p_moneda: "ARS",
    p_pagado_por: vera,
    p_mes: fecha.slice(0, 7),
    p_es_daily: true,
    p_partes: quienes.map((m) => ({ miembro: m.id, monto: "10000", solo: null })),
    p_nota: "Privada",
  });
  await t.ir("/daily");
  const cargo = await llega();
  ver("la base avisa y el Worker lo acepta", cargo.status === 202);
  console.log(`  ${cargo.mostrado}`);
  ver(
    "a la otra persona le llega qué cargó y cuánto le toca",
    cargo.mostrado.includes("Vera cargó Merienda en Las Violetas") &&
      cargo.mostrado.replaceAll("\u00a0", " ").includes("$ 20.000, tu parte es $ 10.000"),
  );
  ver("sin la nota", !cargo.mostrado.includes("Privada"));

  // lo que hace el service worker al tocarla, sin el clic: Chrome sin ventana no deja tocar una notificación
  const { targetInfos } = await cdp("Target.getTargets");
  const sw = targetInfos.find((x: Suelto) => x.type === "service_worker" && x.url.startsWith(base));
  const { sessionId: enSw } = await cdp("Target.attachToTarget", {
    targetId: sw.targetId,
    flatten: true,
  });
  const tocarla = (abre: string) =>
    cdp(
      "Runtime.evaluate",
      {
        expression: `clients.matchAll({ type: "window" }).then(([v]) => v.navigate(${JSON.stringify(abre)})).then(() => 1)`,
        awaitPromise: true,
      },
      enSw,
    );
  const PANEL = `[...document.querySelectorAll("[role=dialog]")].some((d) => d.checkVisibility() && d.innerText.includes("Merienda en Las Violetas"))`;
  const LIMPIA = `location.pathname.startsWith("/compartido/") && !location.hash`;
  await tocarla(cargo.abre);
  ver("al tocarla se abre ese gasto", await t.hasta(PANEL));
  ver("y el link se gasta", await t.hasta(LIMPIA));
  await t.foto("9_gasto_abierto");
  await t.recargar();
  await dormir(2500);
  ver("refrescar no lo abre de nuevo", !(await t.leer(PANEL)));
  await tocarla(cargo.abre);
  ver("con el grupo ya abierto también", await t.hasta(PANEL));

  await t.leer(`localStorage.removeItem("${SESION}")`);
  await t.ir("/api/nada");
  await t.ir(cargo.abre.slice(base.length));
  ver("sin sesión, va a la entrada", await t.hasta(`location.pathname === "/"`));
  await dormir(500);
  await entrar(OTRA);
  await t.ir("/");
  ver("y después de entrar sigue en el gasto", await t.hasta(PANEL));

  // apagar un tipo en Configuración: ese no llega y los demás sí
  await t.ir(AVISOS);
  await t.dice("Qué te avisa");
  ver("con un grupo dice con quién", await t.dice("También si Vera borra"));
  await dormir(500);
  await t.foto("9b_preferencias");
  await t.tocar("Un gasto nuevo");
  await dormir(800);
  await comoVera("guardar_gasto", {
    p_id: gasto.replace(/1$/, "2"),
    p_grupo: grupo,
    p_version: null,
    p_descripcion: "Taxi",
    p_fecha: fecha,
    p_hora: "18:00",
    p_total: "4000",
    p_moneda: "ARS",
    p_pagado_por: vera,
    p_mes: fecha.slice(0, 7),
    p_es_daily: true,
    p_partes: quienes.map((m) => ({ miembro: m.id, monto: "2000", solo: null })),
  });
  const callado = await llega(false);
  ver("sin «Un gasto nuevo», el que carga no llega", callado.status === 202 && !callado.abre);
  await comoVera("borrar_gasto", { p_id: gasto, p_version: 1 });
  await t.ir("/daily");
  const borro = await llega();
  ver("y si borra uno, sí", borro.mostrado.includes("Vera borró Merienda"));
  await tocarla(cargo.abre);
  ver("y tocar la vieja abre Actividad", await t.hasta(`location.hash === "#actividad"`));
  ver("con «Recuperar»", await t.dice("Recuperar"));
  await t.foto("10_actividad");
  await t.cerrar();

  // lo que se ve en un iPhone, sin serlo
  const iphone = (
    v: string,
  ) => `localStorage.setItem("${SESION}", ${JSON.stringify(sesionDe(UNA))});
    delete window.PushManager;
    Object.defineProperty(navigator, "userAgent", { value: "Mozilla/5.0 (iPhone; CPU iPhone OS ${v} like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1" });`;
  for (const [v, dice, foto] of [
    ["18_5", "Primero, poné Financitapp en tu inicio", "5_sin_instalar"],
    ["15_1", "Este iPhone no puede recibir notificaciones", "6_no_disponible"],
  ] as const) {
    const i = await pestana(AVISOS, iphone(v));
    ver(`iPhone con iOS ${v}: ${dice}`, await i.dice(dice));
    await i.foto(foto);
    await i.cerrar();
  }
} catch (e) {
  mal++;
  console.error(e);
}
for (const f of new Set(fallas)) {
  mal++;
  console.log(`✗ ${f.split("\n")[0]}`);
}
console.log(mal ? `${mal} mal. Capturas en ${carpeta}` : `Todo bien. Capturas en ${carpeta}`);
chrome.kill();
servidor.close();
await dormir(800);
try {
  rmSync(perfil, { recursive: true, force: true, maxRetries: 5 });
} catch {
  // Chrome puede tardar en soltarlo; es temporal
}
process.exit(mal ? 1 : 0);
