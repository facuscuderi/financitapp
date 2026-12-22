import { describe, expect, it } from "vitest";
import { servirApp } from "./app";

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
