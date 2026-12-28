import { aHttps, servirApp } from "./app";
import { recibirAtajo } from "./atajo";
import { atenderCola, avisoDeLaBase, type Mensaje } from "./avisos/cola";
import { avisos } from "./avisos/rutas";
import { sincronizarBinance } from "./binance/tarea";
import { mailDeEntrada } from "./entrada";
import { invitaciones } from "./invitaciones/rutas";
import { recibirMail } from "./mails/recibir";
import { mercadoPago } from "./mercadopago/tarea";
import { devengoNexo } from "./nexo/tarea";
import { leer, type NombreSegmento } from "./precios/cache";
import { criptoAlMomento, type GuardadoCripto } from "./precios/cripto";
import { intradia } from "./precios/intradia";
import { CLAVE_ESTADO, cierreDiario, refrescarVivo } from "./precios/tareas";
import { conRegistro } from "./procesos";

/** Cron del cierre diario: 23:00 UTC = 20:00 en Argentina. */
const CRON_CIERRE = "0 23 * * *";
/** Cron del devengo de Nexo: 06:05 UTC, apenas después de que Nexo paga los intereses. El resto es el vivo. */
const CRON_NEXO = "5 6 * * *";
/** Cron de Mercado Pago: cada 10 minutos, corrido del de precios. */
const CRON_MP = "4-59/10 * * * *";
/** Cron de Binance: cada 5 minutos, sin pisar a los otros. */
const CRON_BINANCE = "2-59/5 * * * *";

/** Precios: 1 min de cache en el navegador. Los errores no se cachean (si no, quedan pegados). */
const json = (body: unknown, init?: ResponseInit) =>
  Response.json(body, {
    ...init,
    headers: {
      "cache-control": (init?.status ?? 200) < 400 ? "public, max-age=60" : "no-store",
      ...init?.headers,
    },
  });

const SEGMENTOS_CON_FILTRO: readonly NombreSegmento[] = ["cedears", "acciones", "cripto", "fci"];

/**
 * GET /api/precios?cedears=META,GOOGL&cripto=bitcoin&fci=Balanz Performance III - Clase A
 * Solo lo pedido, de cada segmento con su `actualizado`. Lee del cache; solo las criptos se traen al momento
 * si pasó más de un minuto (operan las 24 horas y se mueven rápido).
 */
async function precios(env: Env, url: URL): Promise<Response> {
  const out: Record<string, unknown> = {};
  for (const segmento of SEGMENTOS_CON_FILTRO) {
    const pedidos = url.searchParams.get(segmento);
    if (!pedidos) continue;
    const enCache = await leer(env.PRECIOS, segmento);
    const guardado =
      segmento === "cripto" ? await criptoAlMomento(enCache as GuardadoCripto) : enCache;
    const datos: Record<string, unknown> = guardado?.datos ?? {};
    const elegidos = Object.fromEntries(
      pedidos
        .split(",")
        .map((k) => k.trim())
        .filter((k) => k in datos)
        .map((k) => [k, datos[k]]),
    );
    out[segmento] = { actualizado: guardado?.actualizado ?? null, datos: elegidos };
  }
  // el navegador los pide cada minuto: con 60 s de cache recibiría uno repetido
  return json(out, { headers: { "cache-control": "public, max-age=20" } });
}

/** GET /api/precios/buscar?q=goo — tickers de CEDEARs y acciones que empiezan con q. */
async function buscar(env: Env, url: URL): Promise<Response> {
  const q = (url.searchParams.get("q") ?? "").trim().toUpperCase();
  if (!q) return json({ resultados: [] });
  const [cedears, acciones] = await Promise.all([
    leer(env.PRECIOS, "cedears"),
    leer(env.PRECIOS, "acciones"),
  ]);
  const resultados = [
    ...Object.entries(cedears?.datos ?? {}).map(([t, p]) => ({ ticker: t, clase: "cedear", ...p })),
    ...Object.entries(acciones?.datos ?? {}).map(([t, p]) => ({
      ticker: t,
      clase: "accion",
      ...p,
    })),
  ]
    .filter((r) => r.ticker.startsWith(q))
    .sort((a, b) => a.ticker.length - b.ticker.length || a.ticker.localeCompare(b.ticker))
    .slice(0, 20);
  return json({ resultados });
}

export default {
  async fetch(request, env): Promise<Response> {
    const seguro = aHttps(request);
    if (seguro) return seguro;
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/")) return servirApp(request, env.ASSETS);
    if (url.pathname === "/api/atajo") {
      if (request.method !== "POST")
        return json({ error: "method_not_allowed" }, { status: 405, headers: { allow: "POST" } });
      return recibirAtajo(request, env);
    }
    if (/^\/api\/invitaciones(\/|$)/.test(url.pathname)) return invitaciones(request, env);
    if (url.pathname === "/api/avisos") return avisoDeLaBase(request, env);
    if (url.pathname.startsWith("/api/avisos/")) return avisos(request, env);
    if (url.pathname === "/api/mail-de-entrada") return mailDeEntrada(request, env);
    if (request.method !== "GET") return json({ error: "method_not_allowed" }, { status: 405 });

    switch (url.pathname) {
      case "/api/health":
        return Response.json({ ok: true, service: "financitapp", time: new Date().toISOString() });
      case "/api/precios/dolar": {
        const dolar = await leer(env.PRECIOS, "dolar");
        return dolar ? json(dolar) : json({ error: "sin_datos" }, { status: 503 });
      }
      case "/api/precios/estado":
        return Response.json((await env.PRECIOS.get(CLAVE_ESTADO, "json")) ?? null, {
          headers: { "cache-control": "no-store" },
        });
      case "/api/precios":
        return precios(env, url);
      case "/api/precios/intradia": {
        const r = await intradia(url.searchParams);
        // con una fuente caída no se cachea, así el próximo pedido la vuelve a probar
        return json(r, r.fallas.length ? { headers: { "cache-control": "no-store" } } : undefined);
      }
      case "/api/precios/buscar":
        return buscar(env, url);
      default:
        return Response.json({ error: "not_found" }, { status: 404 });
    }
  },

  /** Los avisos del banco que reenvía cada persona a su dirección (Email Routing). */
  async email(mensaje, env): Promise<void> {
    const que = await recibirMail(mensaje, env);
    // sin asunto ni monto: esto va a los logs
    if (que === "sin_leer") console.warn("mail del banco sin leer: ¿cambió el formato?");
    else console.log("mail", que);
  },

  /** Los avisos del grupo: juntar lo pendiente y mandarlo a cada dispositivo (`worker/avisos/cola.ts`). */
  async queue(batch, env): Promise<void> {
    await atenderCola(batch, env);
  },

  async scheduled(controller, env, ctx): Promise<void> {
    const { cron } = controller;
    const tarea =
      cron === CRON_CIERRE
        ? conRegistro("cierre", cierreDiario, env)
        : cron === CRON_NEXO
          ? conRegistro("nexo", devengoNexo, env)
          : cron === CRON_MP
            ? conRegistro("mercado_pago", mercadoPago, env)
            : cron === CRON_BINANCE
              ? sincronizarBinance(env)
              : conRegistro("precios", refrescarVivo, env);
    ctx.waitUntil(
      tarea.then((r) => {
        if (r.fallas.length) console.warn(cron, r);
        else console.log(cron, r);
      }),
    );
  },
} satisfies ExportedHandler<Env, Mensaje>;
