import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it, vi } from "vitest";

/** `public/avisos-sw.js` adentro de un service worker de mentira. */
function servicio(ventanas: object[] = []) {
  const oyentes: Record<string, (e: object) => void> = {};
  const showNotification = vi.fn(async () => undefined);
  const openWindow = vi.fn(async () => null);
  const self = {
    location: { origin: "https://financitapp.com" },
    addEventListener: (que: string, fn: (e: object) => void) => {
      oyentes[que] = fn;
    },
    registration: { showNotification },
    clients: { matchAll: async () => ventanas, openWindow },
  };
  runInNewContext(readFileSync("public/avisos-sw.js", "utf8"), { self, URL });
  const mandar = async (que: string, e: object) => {
    let espera: Promise<unknown> | undefined;
    oyentes[que]?.({ ...e, waitUntil: (p: Promise<unknown>) => (espera = p) });
    // sin waitUntil el navegador lo puede apagar antes de mostrarlo
    expect(espera).toBeDefined();
    await espera;
  };
  return {
    push: (data: unknown) =>
      mandar("push", { data: data === null ? null : { json: () => JSON.parse(String(data)) } }),
    tocar: (abre: unknown) => {
      const close = vi.fn();
      return mandar("notificationclick", { notification: { close, data: { abre } } }).then(() =>
        expect(close).toHaveBeenCalled(),
      );
    },
    showNotification,
    openWindow,
  };
}
const INICIO = "https://financitapp.com/";
const AVISOS = "https://financitapp.com/configuracion#avisos";

describe("el service worker de los avisos", () => {
  it("muestra lo que llega y guarda qué abre", async () => {
    const s = servicio();
    await s.push(
      JSON.stringify({
        web_push: 8030,
        notification: { title: "Hola", body: "Qué tal", navigate: AVISOS, tag: "prueba" },
      }),
    );
    expect(s.showNotification).toHaveBeenCalledWith(
      "Hola",
      expect.objectContaining({
        body: "Qué tal",
        tag: "prueba",
        renotify: true,
        data: { abre: AVISOS },
      }),
    );
  });

  it.each([null, "no es json", "{}", '{"notification":{"title":3}}', "null"])(
    "siempre muestra algo, también con %s",
    async (data) => {
      const s = servicio();
      await s.push(data);
      expect(s.showNotification).toHaveBeenCalledWith(
        "Financitapp",
        expect.objectContaining({ data: { abre: INICIO } }),
      );
    },
  );

  it("al tocarlo abre la app, y nunca otro sitio", async () => {
    const s = servicio();
    await s.tocar(AVISOS);
    expect(s.openWindow).toHaveBeenLastCalledWith(AVISOS);
    for (const otro of ["https://otro.com/", "javascript:alert(1)", undefined]) {
      await s.tocar(otro);
      expect(s.openWindow).toHaveBeenLastCalledWith(INICIO);
    }
  });

  it("si ya está abierta la usa, y si no la puede llevar abre otra", async () => {
    const ventana = { focus: vi.fn(async () => undefined), navigate: vi.fn(async () => null) };
    const s = servicio([ventana]);
    await s.tocar(AVISOS);
    expect(ventana.focus).toHaveBeenCalled();
    expect(ventana.navigate).toHaveBeenCalledWith(AVISOS);
    expect(s.openWindow).not.toHaveBeenCalled();
    ventana.navigate.mockRejectedValueOnce(new TypeError("no la controla"));
    await s.tocar(AVISOS);
    expect(s.openWindow).toHaveBeenCalledWith(AVISOS);
  });
});
