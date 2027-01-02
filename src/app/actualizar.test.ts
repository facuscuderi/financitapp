import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { anotando } from "../data/escrituras";
import { actualizarSola } from "./actualizar";

const MINUTO = 60_000;

/** Un navegador mínimo, con la app abierta. */
function navegador({ instalada = true } = {}) {
  const oyentes = new Map<string, (e?: unknown) => void>();
  const oir = (e: string, f: (e?: unknown) => void) => void oyentes.set(e, f);
  const pantalla = { dentro: true, abierto: false, scroll: 0 };
  const document = {
    visibilityState: "visible",
    activeElement: null,
    addEventListener: oir,
    querySelector: (s: string) => {
      if (s === ".hoja") return pantalla.dentro ? {} : null;
      if (s.startsWith(".hoja >")) return { scrollTop: pantalla.scroll };
      return pantalla.abierto ? {} : null;
    },
  };
  const reload = vi.fn();
  const update = vi.fn(async () => undefined);
  const flush = vi.fn();
  vi.stubGlobal("document", document);
  vi.stubGlobal("window", { location: { reload }, addEventListener: oir });
  vi.stubGlobal("navigator", {
    serviceWorker: {
      controller: instalada ? {} : null,
      addEventListener: oir,
      getRegistration: async () => ({ update }),
    },
  });
  actualizarSola({ history: { flush }, subscribe: (e, f) => oir(e, f as () => void) });
  const avisar = (e: string, d?: unknown) => oyentes.get(e)?.(d);
  return {
    pantalla,
    reload,
    update,
    flush,
    llega: () => avisar("controllerchange"),
    toca: () => avisar("pointerdown"),
    va: (pathChanged = true) => avisar("onBeforeNavigate", { pathChanged }),
    vuelve: (despues: number) => {
      document.visibilityState = "hidden";
      avisar("visibilitychange");
      vi.advanceTimersByTime(despues);
      document.visibilityState = "visible";
      avisar("visibilitychange");
    },
  };
}

beforeEach(() => void vi.useFakeTimers({ now: new Date("2027-01-02T12:00:00Z") }));
afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("actualizarSola", () => {
  it("recién abierta y sin tocar, cambia en el acto", () => {
    const n = navegador();
    n.llega();
    expect(n.reload).toHaveBeenCalledTimes(1);
  });

  it("la primera instalación no recarga nada; la versión siguiente, sí", () => {
    const n = navegador({ instalada: false });
    n.llega();
    expect(n.reload).not.toHaveBeenCalled();
    n.llega();
    expect(n.reload).toHaveBeenCalledTimes(1);
  });

  it("en uso espera a que vayas a otra pantalla, con la dirección nueva ya puesta", () => {
    const n = navegador();
    n.toca();
    n.llega();
    vi.advanceTimersByTime(5 * MINUTO);
    n.va(false);
    expect(n.reload).not.toHaveBeenCalled();
    n.va();
    expect(n.reload).toHaveBeenCalledTimes(1);
    expect(n.flush).toHaveBeenCalledBefore(n.reload);
  });

  it("con un panel o un «Deshacer» a la vista no toca nada, tampoco al cambiar de pantalla", () => {
    const n = navegador();
    n.pantalla.abierto = true;
    n.llega();
    n.va();
    vi.advanceTimersByTime(5000);
    expect(n.reload).not.toHaveBeenCalled();
    n.pantalla.abierto = false;
    vi.advanceTimersByTime(1000);
    expect(n.reload).toHaveBeenCalledTimes(1);
  });

  it("afuera de la app (el login) no recarga", () => {
    const n = navegador();
    n.pantalla.dentro = false;
    n.llega();
    n.va();
    expect(n.reload).not.toHaveBeenCalled();
  });

  it("al volver después de un rato busca y cambia sola; si fue un momento o habías bajado, no", () => {
    const n = navegador();
    n.toca();
    n.llega();
    n.vuelve(10_000);
    expect(n.reload).not.toHaveBeenCalled();
    n.pantalla.scroll = 300;
    n.vuelve(MINUTO);
    expect(n.reload).not.toHaveBeenCalled();
    n.pantalla.scroll = 0;
    n.vuelve(MINUTO);
    expect(n.reload).toHaveBeenCalledTimes(1);
  });

  it("busca al volver y al cambiar de pantalla, una vez por minuto como mucho", async () => {
    const n = navegador();
    n.va();
    expect(n.update).not.toHaveBeenCalled();
    n.vuelve(MINUTO);
    n.va();
    await vi.advanceTimersByTimeAsync(0);
    expect(n.update).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(MINUTO);
    n.va();
    await vi.advanceTimersByTimeAsync(0);
    expect(n.update).toHaveBeenCalledTimes(2);
  });

  it("no corta un guardado: espera a que termine y se asiente", async () => {
    vi.advanceTimersByTime(MINUTO);
    const n = navegador();
    let terminar = () => {};
    const pedir = anotando(
      () =>
        new Promise((r) => {
          terminar = () => r(new Response());
        }),
    );
    const guardado = pedir("/rest/v1/movimientos", { method: "POST" });
    n.llega();
    n.va();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(n.reload).not.toHaveBeenCalled();
    terminar();
    await guardado;
    n.va();
    expect(n.reload).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(4000);
    expect(n.reload).toHaveBeenCalled();
  });
});
