import { describe, expect, it } from "vitest";
import html from "../../../landing.html?raw";
import { cookieDentro, estaDentro } from "../../data/dentro";
import supabase from "../../data/supabase.ts?raw";

describe("landing.html", () => {
  it("reconoce la sesión con la clave que usa la app y avisa con la cookie que mira el Worker", () => {
    const clave = /CLAVE_SESION = "([^"]+)"/.exec(supabase)?.[1];
    expect(clave).toBeTruthy();
    expect(html).toContain(`localStorage.getItem("${clave}")`);
    expect(html).toContain(`document.cookie = "${cookieDentro(true)}"`);
  });

  it("no lleva noindex: es la única que se muestra en Google", () => {
    expect(html).not.toContain("noindex");
  });
});

describe("la marca de sesión", () => {
  it("solo vale puesta en 1, entre otras cookies", () => {
    expect(estaDentro("a=b; fa-dentro=1; c=d")).toBe(true);
    expect(estaDentro("fa-dentro=; xfa-dentro=1")).toBe(false);
    expect(estaDentro(null)).toBe(false);
  });
});
