import { describe, expect, it } from "vitest";
import { anotar, type Camino, pestanaDe, SIN_CAMINO, vueltaDe } from "./camino";

/** El camino después de abrir cada pantalla, una atrás de otra. */
const abrir = (...rutas: string[]): Camino =>
  rutas.reduce((c, r, i) => anotar(c, i, r), SIN_CAMINO);

describe("volver", () => {
  it("lleva a la pantalla desde la que entraste", () => {
    expect(vueltaDe(abrir("/gasto-del-mes", "/cuotas"))).toEqual({
      ruta: "/gasto-del-mes",
      pasos: 1,
    });
    expect(vueltaDe(abrir("/mas", "/compartido/agos", "/cuotas"))).toEqual({
      ruta: "/compartido/agos",
      pasos: 1,
    });
  });

  it("no aparece en las pantallas de la barra, vengas de donde vengas", () => {
    for (const raiz of ["/", "/confirmaciones", "/gasto-del-mes", "/inversiones", "/mas"])
      expect(vueltaDe(abrir("/mas", "/cuotas", raiz))).toBeNull();
  });

  it("si entraste derecho, va a Más; un activo, a Inversiones", () => {
    expect(vueltaDe(abrir("/movimientos"))).toEqual({ ruta: "/mas", pasos: null });
    expect(vueltaDe(abrir("/inversiones/BTC"))).toEqual({ ruta: "/inversiones", pasos: null });
  });

  it("si no se sabe qué había antes en el historial, tampoco se inventa", () => {
    expect(vueltaDe(anotar(SIN_CAMINO, 4, "/daily"))).toEqual({ ruta: "/mas", pasos: null });
  });

  it("saltea la misma pantalla en otra pestaña", () => {
    expect(vueltaDe(abrir("/mas", "/configuracion", "/configuracion"))).toEqual({
      ruta: "/mas",
      pasos: 2,
    });
  });

  it("después de volver, sigue desde donde quedaste", () => {
    const ida = abrir("/mas", "/compartido/agos", "/cuotas");
    const vuelta = anotar(ida, 1, "/compartido/agos");
    expect(vueltaDe(vuelta)).toEqual({ ruta: "/mas", pasos: 1 });
    // adelante del navegador: el camino sigue ahí
    expect(vueltaDe(anotar(vuelta, 2, "/cuotas"))?.ruta).toBe("/compartido/agos");
    // abrir otra borra lo de adelante
    expect(anotar(vuelta, 2, "/daily").rutas).toEqual(["/mas", "/compartido/agos", "/daily"]);
  });

  it("refrescar no cambia nada", () => {
    const c = abrir("/", "/daily");
    expect(anotar(c, 1, "/daily")).toBe(c);
  });

  it("reemplazar la pantalla (una dirección vieja, o volver a Más) cambia solo ese lugar", () => {
    expect(anotar(abrir("/", "/daily"), 1, "/mas").rutas).toEqual(["/", "/mas"]);
  });
});

describe("la pestaña marcada", () => {
  it("es la de la pantalla de la barra desde la que entraste", () => {
    expect(pestanaDe(abrir("/gasto-del-mes", "/cuotas"))).toBe("mes");
    expect(pestanaDe(abrir("/mas", "/cuotas"))).toBe("mas");
    expect(pestanaDe(abrir("/", "/daily", "/movimientos"))).toBe("dashboard");
    expect(pestanaDe(abrir("/mas", "/cuotas", "/inversiones"))).toBe("inversiones");
  });

  it("si entraste derecho, Más o Cartera", () => {
    expect(pestanaDe(abrir("/movimientos"))).toBe("mas");
    expect(pestanaDe(abrir("/inversiones/META"))).toBe("inversiones");
  });

  it("sin camino todavía, ninguna", () => {
    expect(pestanaDe(SIN_CAMINO)).toBeUndefined();
  });
});
