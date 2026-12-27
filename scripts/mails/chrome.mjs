// Chrome sin ventana, para dibujar los cuadros con la letra de la marca.
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CHROME = process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const LETRA = readFileSync(
  new URL("../../src/app/ds/fonts/SchibstedGrotesk-latin.woff2", import.meta.url),
).toString("base64");

export async function abrir({ ancho, alto, escala = 2 }) {
  const perfil = mkdtempSync(join(tmpdir(), "mails-"));
  const chrome = spawn(
    CHROME,
    ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${perfil}`, "--no-first-run"],
    { stdio: ["ignore", "ignore", "pipe"] },
  );
  const url = await new Promise((ok, mal) => {
    let todo = "";
    const tope = setTimeout(() => mal(new Error("Chrome no abrió")), 15_000);
    chrome.stderr.on("data", (d) => {
      todo += d;
      const u = /ws:\/\/\S+/.exec(todo)?.[0];
      if (u) {
        clearTimeout(tope);
        ok(u);
      }
    });
  });
  const ws = new WebSocket(url);
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  let id = 0;
  const esperan = new Map();
  ws.addEventListener("message", (m) => {
    const d = JSON.parse(m.data);
    esperan.get(d.id)?.(d);
    esperan.delete(d.id);
  });
  const cdp = (method, params = {}, sessionId) =>
    new Promise((ok, mal) => {
      const n = ++id;
      esperan.set(n, (d) =>
        d.error ? mal(new Error(`${method}: ${d.error.message}`)) : ok(d.result),
      );
      ws.send(JSON.stringify({ id: n, method, params, sessionId }));
    });
  const { targetId } = await cdp("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await cdp("Target.attachToTarget", { targetId, flatten: true });
  const en = (m, p) => cdp(m, p, sessionId);
  await en("Emulation.setDeviceMetricsOverride", {
    width: ancho,
    height: alto,
    deviceScaleFactor: escala,
    mobile: false,
  });
  const evaluar = async (expression) =>
    (await en("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true })).result
      .value;
  await evaluar(
    `document.documentElement.innerHTML = '<head><style>@font-face{font-family:"Schibsted Grotesk";src:url(data:font/woff2;base64,${LETRA});font-weight:400 900}body{margin:0}svg{display:block}</style></head><body><p style="font-family:Schibsted Grotesk">a <b>a</b></p></body>'; document.fonts.ready.then(() => document.fonts.size)`,
  );
  return {
    en,
    evaluar,
    /** Un PNG de lo que se pase como HTML. */
    async foto(html) {
      await evaluar(
        `document.body.innerHTML = ${JSON.stringify(html)}; document.fonts.ready.then(() => 1)`,
      );
      return Buffer.from((await en("Page.captureScreenshot", { format: "png" })).data, "base64");
    },
    async cerrar() {
      await cdp("Browser.close").catch(() => undefined);
      await new Promise((r) => (chrome.exitCode === null ? chrome.once("exit", r) : r()));
      // Windows tarda en soltar los archivos del perfil: si no deja, queda en la carpeta temporal
      try {
        rmSync(perfil, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
      } catch {}
    },
  };
}
