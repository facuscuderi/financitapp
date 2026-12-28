import { describe, expect, it } from "vitest";
import wrangler from "../wrangler.jsonc?raw";
import { aHttps, servirApp } from "./app";

const archivos = { fetch: async (r: Request) => new Response(`app en ${new URL(r.url).pathname}`) };
const pedir = (ruta: string, headers?: HeadersInit) =>
  servirApp(new Request(`https://financitapp.com${ruta}`, { headers }), archivos);

describe("servirApp", () => {
  it("da la app en cualquier dirección, también con un punto en el nombre", async () => {
    for (const ruta of ["/movimientos", "/inversiones/BRK.B", "/no-existe?x=1"]) {
      const r = await pedir(ruta);
      expect(r.status).toBe(200);
      expect(await r.text()).toBe("app en /index.html");
      expect(r.headers.get("x-robots-tag")).toBe("noindex");
    }
  });

  it("en la entrada da la landing, que Google puede mostrar, y con sesión la app", async () => {
    const afuera = await pedir("/?utm_source=x", { cookie: "otra=1; fa-dentro=" });
    expect(await afuera.text()).toBe("app en /landing.html");
    expect(afuera.headers.has("x-robots-tag")).toBe(false);
    expect(afuera.headers.get("vary")).toBe("Cookie");

    const adentro = await pedir("/", { cookie: "otra=1; fa-dentro=1" });
    expect(await adentro.text()).toBe("app en /index.html");
    expect(adentro.headers.get("x-robots-tag")).toBe("noindex");
    expect(adentro.headers.get("vary")).toBe("Cookie");
  });

  it("la dirección vieja y el archivo de la landing van a la entrada", async () => {
    for (const ruta of ["/bienvenida", "/landing", "/landing.html"]) {
      const r = await pedir(ruta);
      expect(r.status).toBe(301);
      expect(r.headers.get("location")).toBe("/");
    }
  });

  it("la privacidad da su página con sesión o sin ella solo si está publicada", async () => {
    const pedido = () =>
      new Request("https://financitapp.com/privacidad", { headers: { cookie: "fa-dentro=1" } });
    const prendida = await servirApp(pedido(), archivos, true);
    expect(await prendida.text()).toBe("app en /privacidad.html");
    expect(prendida.headers.has("x-robots-tag")).toBe(false);

    const apagada = await servirApp(pedido(), archivos, false);
    expect(await apagada.text()).toBe("app en /index.html");
    expect(apagada.headers.get("x-robots-tag")).toBe("noindex");
  });

  it("la app se puede pedir por su archivo: Cloudflare no la redirige a la entrada, que sin sesión es la landing", () => {
    // de ahí la guarda el service worker; con un redirect, la app instalada se quedaba con la landing
    expect(wrangler).toContain('"html_handling": "none"');
    expect(/"run_worker_first": \[[^\]]*\]/.exec(wrangler)?.[0]).not.toContain("index.html");
  });

  it("un archivo del build que ya no está da 404 y no se cachea, nunca la app", async () => {
    for (const ruta of [
      "/assets/index-viejo.js",
      "/assets/logo-viejo.webp",
      "/workbox-viejo.js",
      "/avisos-sw.js?v=1",
    ]) {
      const r = await pedir(ruta);
      expect(r.status).toBe(404);
      expect(r.headers.get("cache-control")).toBe("no-store");
    }
  });
});

describe("aHttps", () => {
  const llega = (url: string, headers?: HeadersInit) => aHttps(new Request(url, { headers }));

  it("manda lo que llega por http a la misma dirección en https", () => {
    const r = llega("http://financitapp.com/movimientos?mes=2026-12", { "cf-ray": "x" });
    expect(r?.status).toBe(308);
    expect(r?.headers.get("location")).toBe("https://financitapp.com/movimientos?mes=2026-12");
  });

  it("no toca lo que ya es https ni lo local", () => {
    expect(llega("https://financitapp.com/", { "cf-ray": "x" })).toBeNull();
    expect(llega("http://financitapp.com/")).toBeNull();
    expect(llega("http://localhost:5173/")).toBeNull();
  });
});
