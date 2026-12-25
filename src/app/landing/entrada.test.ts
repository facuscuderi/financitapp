import { describe, expect, it } from "vitest";
import html from "../../../landing.html?raw";
import privacidad from "../../../privacidad.html?raw";
import sitemap from "../../../public/sitemap.xml?raw";
import { cookieDentro, estaDentro } from "../../data/dentro";
import supabase from "../../data/supabase.ts?raw";
import { html as escribirLanding, privacidad as escribirPrivacidad } from "./html";
import { PRIVACIDAD_PUBLICA } from "./publica";

describe("landing.html", () => {
  it("reconoce la sesión con la clave que usa la app y avisa con la cookie que mira el Worker", () => {
    const clave = /CLAVE_SESION = "([^"]+)"/.exec(supabase)?.[1];
    expect(clave).toBeTruthy();
    expect(html).toContain(`localStorage.getItem("${clave}")`);
    expect(html).toContain(`document.cookie = "${cookieDentro(true)}"`);
  });

  it("no lleva noindex: se muestra en Google", () => {
    expect(html).not.toContain("noindex");
  });
});

describe("privacidad", () => {
  it("se linkea y va al sitemap solo si está publicada", () => {
    expect(escribirLanding().includes('href="/privacidad"')).toBe(PRIVACIDAD_PUBLICA);
    expect(sitemap.includes("https://financitapp.com/privacidad<")).toBe(PRIVACIDAD_PUBLICA);
    expect(privacidad).toContain(
      '<link rel="canonical" href="https://financitapp.com/privacidad" />',
    );
  });

  it("habla de Financitapp y nunca de quien la hace", () => {
    const texto = escribirPrivacidad();
    expect(texto).toContain("Qué pasa con tus datos");
    expect(texto).not.toMatch(/facu(?!ra)/i);
  });
});

describe("la marca de sesión", () => {
  it("solo vale puesta en 1, entre otras cookies", () => {
    expect(estaDentro("a=b; fa-dentro=1; c=d")).toBe(true);
    expect(estaDentro("fa-dentro=; xfa-dentro=1")).toBe(false);
    expect(estaDentro(null)).toBe(false);
  });
});
