import { describe, expect, it } from "vitest";
import {
  comoQuedaron,
  conArticulo,
  estadoDeAvisos,
  nombreDelDispositivo,
  type Situacion,
} from "./avisos";

const IPHONE = (version: string) =>
  `Mozilla/5.0 (iPhone; CPU iPhone OS ${version} like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1`;
const MAC =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko)";
const CHROME = `${MAC} Chrome/159.0.0.0 Safari/537.36`;
const nav = (userAgent: string, maxTouchPoints = 0) => ({ userAgent, maxTouchPoints });

describe("el nombre del dispositivo", () => {
  it.each([
    [IPHONE("18_5"), 5, "iPhone"],
    [`${MAC} Version/18.5 Safari/605.1.15`, 5, "iPad"],
    [`${MAC} Version/18.5 Safari/605.1.15`, 0, "Safari en Mac"],
    [CHROME, 0, "Chrome en Mac"],
    [
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/159.0.0.0 Safari/537.36 Edg/159.0",
      10,
      "Edge en Windows",
    ],
    [
      "Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0",
      0,
      "Firefox en Linux",
    ],
    [
      "Mozilla/5.0 (Linux; Android 10; K) Chrome/159.0.0.0 Mobile Safari/537.36",
      5,
      "Chrome en Android",
    ],
    [
      "Mozilla/5.0 (Linux; Android 10; K) SamsungBrowser/29.0 Chrome/136.0 Mobile Safari/537.36",
      5,
      "Samsung Internet en Android",
    ],
    ["algo raro", 0, "Navegador"],
  ])("%s (%i) es «%s»", (ua, toques, nombre) => {
    expect(nombreDelDispositivo(nav(ua, toques))).toBe(nombre);
  });

  it("se lee bien en una oración", () => {
    expect(conArticulo("iPhone")).toBe("el iPhone");
    expect(conArticulo("Chrome en Mac")).toBe("Chrome en Mac");
  });
});

describe("qué se muestra", () => {
  const compu: Situacion = {
    navegador: nav(CHROME),
    puede: true,
    instalada: false,
    permiso: "default",
    activo: false,
    caidos: false,
  };
  const pestana: Situacion = { ...compu, navegador: nav(IPHONE("18_5"), 5), puede: false };

  it("en una compu: apagados, activos o bloqueados", () => {
    expect(estadoDeAvisos(compu)).toBe("apagados");
    expect(estadoDeAvisos({ ...compu, permiso: "granted", activo: true })).toBe("activos");
    // el permiso se sacó después de activarlos
    expect(estadoDeAvisos({ ...compu, permiso: "denied", activo: true })).toBe("bloqueados");
    expect(estadoDeAvisos({ ...compu, puede: false })).toBe("no-disponible");
  });

  it("en un iPhone sin instalar, los pasos; si es viejo, que no puede", () => {
    expect(estadoDeAvisos(pestana)).toBe("sin-instalar");
    expect(estadoDeAvisos({ ...pestana, navegador: nav(IPHONE("16_4"), 5) })).toBe("sin-instalar");
    expect(estadoDeAvisos({ ...pestana, navegador: nav(IPHONE("16_3"), 5) })).toBe("no-disponible");
    expect(estadoDeAvisos({ ...pestana, instalada: true })).toBe("no-disponible");
    expect(estadoDeAvisos({ ...pestana, instalada: true, puede: true })).toBe("apagados");
  });

  it("si los apagamos nosotros se dice, pero quien ya los tenía los puede sacar", () => {
    expect(estadoDeAvisos({ ...compu, caidos: true })).toBe("caidos");
    expect(estadoDeAvisos({ ...compu, caidos: true, activo: true })).toBe("activos");
  });
});

describe("al activarlas desde una oferta", () => {
  it("dice dónde te llegan, o que quedaron bloqueadas", () => {
    expect(comoQuedaron("activos", nav(IPHONE("18_5"), 5))?.message).toBe(
      "Listo, te llegan a este iPhone",
    );
    expect(comoQuedaron("activos", nav(CHROME))?.message).toBe(
      "Listo, te llegan a este dispositivo",
    );
    expect(comoQuedaron("bloqueados", nav(CHROME))?.message).toMatch("Quedaron bloqueadas");
    expect(comoQuedaron("caidos", nav(CHROME))).toBeNull();
  });
});
