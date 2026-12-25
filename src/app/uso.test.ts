import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PANTALLAS } from "./shell/nav";
import { contarUso, pantallaDe } from "./uso";

const rpc = vi.hoisted(() => vi.fn((_f: string, _args: object) => Promise.resolve()));
vi.mock("../data/supabase", () => ({ supabase: { rpc } }));

describe("pantallaDe", () => {
  it("da el id de cada pantalla del menú", () => {
    for (const p of PANTALLAS) expect(pantallaDe(p.to)).toBe(p.id);
  });

  it("no deja pasar tickers ni nombres de personas", () => {
    expect(pantallaDe("/inversiones/META")).toBe("inversiones");
    expect(pantallaDe("/compartido/agos")).toBe("persona");
  });

  it("no cuenta lo que no es una pantalla de la app", () => {
    for (const path of ["/bienvenida", "/login", "/ds", "/admin", "/cualquiera"])
      expect(pantallaDe(path)).toBeNull();
  });

  it("los ids entran en lo que acepta la base (uso_pantalla_check)", () => {
    for (const id of [...PANTALLAS.map((p) => p.id), "persona"])
      expect(id).toMatch(/^[a-z][a-z-]{1,29}$/);
  });
});

describe("contarUso", () => {
  /** Un navegador mínimo: qué dirección tiene, qué mide y qué se le avisa al router y al documento. */
  function navegador(hostname: string, tactil = false) {
    vi.useFakeTimers({ now: new Date("2026-12-25T12:00:00Z") });
    const router = { state: { location: { pathname: "/daily" } }, subscribe: vi.fn() };
    const document = {
      visibilityState: "visible",
      addEventListener: vi.fn(),
      cookie: "fa-dentro=1",
    };
    vi.stubGlobal("window", { location: { hostname }, matchMedia: () => ({ matches: tactil }) });
    vi.stubGlobal("document", document);
    contarUso(router);
    return {
      router,
      salir: () => {
        document.cookie = "";
      },
      ir: (pathname: string, pathChanged = true) =>
        router.subscribe.mock.calls[0]?.[1]({ pathChanged, toLocation: { pathname } }),
      volver: () => document.addEventListener.mock.calls[0]?.[1](),
    };
  }
  const contadas = () => rpc.mock.calls.map(([, args]) => args);

  beforeEach(() => rpc.mockClear());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("en local no cuenta nada", () => {
    expect(navegador("localhost").router.subscribe).not.toHaveBeenCalled();
  });

  it("cuenta cada pantalla que se abre, no los cambios de pestaña ni el login", () => {
    const n = navegador("financitapp.com", true);
    n.ir("/inversiones/META");
    n.ir("/inversiones/META", false);
    n.ir("/login");
    expect(contadas()).toEqual([{ p_pantalla: "inversiones", p_dispositivo: "telefono" }]);
  });

  it("sin sesión, la entrada es la landing y no se cuenta", () => {
    const n = navegador("financitapp.com");
    n.ir("/");
    n.salir();
    n.ir("/");
    expect(contadas()).toEqual([{ p_pantalla: "dashboard", p_dispositivo: "compu" }]);
  });

  it("volver a la app cuenta de nuevo solo después de un rato", () => {
    const n = navegador("financitapp.com");
    n.volver();
    n.ir("/daily");
    vi.advanceTimersByTime(10 * 60_000);
    n.volver();
    expect(contadas()).toHaveLength(1);
    vi.advanceTimersByTime(25 * 60_000);
    n.volver();
    expect(contadas()).toHaveLength(2);
    expect(contadas()[1]).toEqual({ p_pantalla: "daily", p_dispositivo: "compu" });
  });
});
