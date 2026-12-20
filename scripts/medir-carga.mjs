// Mide la carga de la app como Lighthouse en mobile: CPU 4 veces más lenta y red de 4G lenta (150 ms de ida y
// vuelta, 1,6 Mbps). Sirve el build (`dist/client`) por HTTP/2 y con gzip, como Cloudflare, y entra con la sesión de
// desarrollo y la cache de datos guardada, como vuelve Facu. Cada corrida, sin service worker ni cache HTTP: es
// la primera visita o la primera después de un deploy, lo peor que puede pasar. Da la mediana de FCP, LCP, tiempo
// bloqueado (TBT), JS en CPU y lo que pesa el JS bajado hasta el LCP.
//
// Uso: npm run build && node scripts/medir-carga.mjs [carpeta del build] [corridas] [rutas separadas por coma]
// Por defecto: dist/client, 5 corridas, "/,/movimientos,/gasto-del-mes,/inversiones". Necesita Google Chrome.
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { createSecureServer } from "node:http2";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";
import { gzipSync } from "node:zlib";

const dist = process.argv[2] || "dist/client";
const corridas = Number(process.argv[3] || 5);
const rutas = (process.argv[4] || "/,/movimientos,/gasto-del-mes,/inversiones").split(",");
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const PUERTO_CDP = 9333;
const PUERTO = 4180;
const base = `https://localhost:${PUERTO}`;

// ---- el build, servido como en Cloudflare: HTTP/2 (con un certificado de un día), gzip y, si no es un archivo, la SPA ----
const TIPOS = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
};
const clave = join(mkdtempSync(join(tmpdir(), "medir-cert-")), "c");
execFileSync(
  "openssl",
  [
    "req",
    "-x509",
    "-newkey",
    "ec",
    "-pkeyopt",
    "ec_paramgen_curve:prime256v1",
    "-nodes",
    "-days",
    "1",
    "-subj",
    "/CN=localhost",
    "-keyout",
    `${clave}.key`,
    "-out",
    `${clave}.crt`,
  ],
  { stdio: "ignore" },
);
const cert = { key: readFileSync(`${clave}.key`), cert: readFileSync(`${clave}.crt`) };
const servidor = createSecureServer({ ...cert, allowHTTP1: true }, (req, res) => {
  const ruta = normalize(decodeURIComponent(new URL(req.url, base).pathname));
  if (ruta.startsWith("/api/")) {
    res.writeHead(404).end();
    return;
  }
  let archivo = join(dist, ruta);
  if (!existsSync(archivo) || statSync(archivo).isDirectory()) archivo = join(dist, "index.html");
  const tipo = TIPOS[extname(archivo)] ?? "application/octet-stream";
  let cuerpo = readFileSync(archivo);
  const headers = { "content-type": tipo, "cache-control": "no-store" };
  if (/gzip/.test(req.headers["accept-encoding"] ?? "") && !/image|font/.test(tipo)) {
    cuerpo = gzipSync(cuerpo);
    headers["content-encoding"] = "gzip";
  }
  res.writeHead(200, headers).end(cuerpo);
});
await new Promise((r) => servidor.listen(PUERTO, r));

// ---- Chrome por el protocolo de DevTools ----
const perfil = mkdtempSync(join(tmpdir(), "medir-carga-"));
const chrome = spawn(
  CHROME,
  [
    "--headless=new",
    `--remote-debugging-port=${PUERTO_CDP}`,
    `--user-data-dir=${perfil}`,
    "--no-first-run",
    "--window-size=1440,900",
  ],
  { stdio: "ignore" },
);
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

let ws;
for (let i = 0; i < 50 && !ws; i++) {
  try {
    const v = await (await fetch(`http://127.0.0.1:${PUERTO_CDP}/json/version`)).json();
    ws = new WebSocket(v.webSocketDebuggerUrl);
  } catch {
    await dormir(200);
  }
}
await new Promise((r) => ws.addEventListener("open", r, { once: true }));

let id = 0;
const pendientes = new Map();
const eventos = [];
ws.addEventListener("message", (m) => {
  const d = JSON.parse(m.data);
  if (d.id && pendientes.has(d.id)) {
    const { ok, mal } = pendientes.get(d.id);
    pendientes.delete(d.id);
    d.error ? mal(new Error(JSON.stringify(d.error))) : ok(d.result);
  } else if (d.method) eventos.push(d);
});
const cdp = (method, params = {}, sessionId) =>
  new Promise((ok, mal) => {
    const n = ++id;
    pendientes.set(n, { ok, mal });
    ws.send(JSON.stringify({ id: n, method, params, sessionId }));
  });

await cdp("Security.setIgnoreCertificateErrors", { ignore: true }); // el certificado es nuestro, de un día
const { targetId } = await cdp("Target.createTarget", { url: "about:blank" });
const { sessionId: s } = await cdp("Target.attachToTarget", { targetId, flatten: true });
const en = (method, params) => cdp(method, params, s);
await en("Page.enable");
await en("Network.enable");
await en("Runtime.enable");
await en("Performance.enable");
const metricas = async () =>
  Object.fromEntries((await en("Performance.getMetrics")).metrics.map((m) => [m.name, m.value]));

async function ir(url) {
  eventos.length = 0;
  await en("Page.navigate", { url });
  for (let i = 0; i < 600; i++) {
    if (eventos.some((e) => e.method === "Page.loadEventFired" && e.sessionId === s)) return;
    await dormir(50);
  }
}
const evaluar = async (expression) =>
  (await en("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true })).result
    .value;

// Entrar con el link de desarrollo (no se imprime).
const link = execFileSync("node", ["scripts/sesion-dev.mjs", base], { encoding: "utf8" }).trim();
await ir(link);
for (let i = 0; i < 100; i++) {
  if ((await evaluar("location.pathname")) === "/") break;
  await dormir(100);
}
await dormir(3000); // que la cache de datos quede guardada en IndexedDB

// Observadores desde el primer byte: LCP y tareas largas. Sin service worker: su precarga competiría por la red.
await en("Page.addScriptToEvaluateOnNewDocument", {
  source: `window.__m={lcp:0,lt:[]};
new PerformanceObserver(l=>{for(const e of l.getEntries())__m.lcp=e.startTime}).observe({type:'largest-contentful-paint',buffered:true});
new PerformanceObserver(l=>{for(const e of l.getEntries())__m.lt.push([e.startTime,e.duration])}).observe({type:'longtask',buffered:true});`,
});
await en("Network.setBlockedURLs", { urls: ["*/registerSW.js", "*/sw.js"] });
await en("Emulation.setCPUThrottlingRate", { rate: 4 });
await en("Network.setCacheDisabled", { cacheDisabled: true });
await en("Network.emulateNetworkConditions", {
  offline: false,
  latency: 150,
  downloadThroughput: (1.6 * 1024 * 1024) / 8,
  uploadThroughput: (750 * 1024) / 8,
});

const mediana = (xs) => {
  const o = [...xs].sort((a, b) => a - b);
  return o[Math.floor(o.length / 2)];
};

const resultado = {};
for (const ruta of rutas) {
  const fcp = [];
  const lcp = [];
  const tbt = [];
  const cpu = [];
  let js = [];
  for (let i = 0; i < corridas; i++) {
    await en("Storage.clearDataForOrigin", {
      origin: base,
      storageTypes: "service_workers,cache_storage",
    });
    await ir(base + ruta);
    await dormir(3000);
    // las métricas de CDP arrancan de cero en cada navegación
    cpu.push((await metricas()).ScriptDuration * 1000);
    const m = await evaluar(`(() => {
      const f = performance.getEntriesByType('paint').find(p => p.name === 'first-contentful-paint');
      const fcp = f ? f.startTime : 0;
      const tbt = __m.lt.filter(([t]) => t >= fcp).reduce((a, [, d]) => a + Math.max(0, d - 50), 0);
      const js = performance.getEntriesByType('resource')
        .filter(e => /\\.js$/.test(e.name) && e.startTime < __m.lcp + 1)
        .map(e => [new URL(e.name).pathname, e.transferSize]);
      return { fcp, lcp: __m.lcp, tbt, js };
    })()`);
    if (!m.js.length)
      throw new Error(`No cargó la app en ${ruta}: ${await evaluar("location.href")}`);
    fcp.push(m.fcp);
    lcp.push(m.lcp);
    tbt.push(m.tbt);
    js = m.js;
  }
  resultado[ruta] = {
    FCP: Math.round(mediana(fcp)),
    LCP: Math.round(mediana(lcp)),
    TBT: Math.round(mediana(tbt)),
    "JS en CPU (ms)": Math.round(mediana(cpu)),
    "JS bajado hasta el LCP (kB)": Math.round(js.reduce((a, [, t]) => a + t, 0) / 1024),
    archivos: js.length,
  };
}
console.table(resultado);

ws.close();
chrome.kill();
servidor.close();
await dormir(300);
rmSync(perfil, { recursive: true, force: true });
