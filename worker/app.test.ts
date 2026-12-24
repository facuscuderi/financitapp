import { describe, expect, it } from "vitest";
import { aHttps, servirApp } from "./app";

const archivos = { fetch: async (r: Request) => new Response(`app en ${new URL(r.url).pathname}`) };
const pedir = (ruta: string) => servirApp(new Request(`https://financitapp.com${ruta}`), archivos);

describe("servirApp", () => {
  it("da la app en cualquier dirección, también con un punto en el nombre", async () => {
    for (const ruta of ["/movimientos", "/inversiones/BRK.B", "/no-existe?x=1"]) {
      const r = await pedir(ruta);
      expect(r.status).toBe(200);
      expect(await r.text()).toBe("app en /");
    }
  });

  it("un archivo del build que ya no está da 404 y no se cachea, nunca la app", async () => {
    for (const ruta of ["/assets/index-viejo.js", "/assets/logo-viejo.webp", "/workbox-viejo.js"]) {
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
