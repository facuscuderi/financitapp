import { existsSync, statSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { mailDeInvitacion, mailDeLink } from "./mail";

const url = "https://financitapp.com/invitacion/abc";
const vence = new Date("2026-12-22T01:30:00Z");

describe("mails", () => {
  it("la invitación dice quién invita y cuándo vence, en hora argentina", () => {
    const m = mailDeInvitacion({ de: "Sofía", url, vence });
    expect(m.asunto).toBe("Sofía te invitó a Financitapp");
    expect(m.texto).toContain("vence el lunes 21 de diciembre.");
    expect(m.texto).toContain("Si no conocés a Sofía");
    expect(m.html.split(url)).toHaveLength(3);
    expect(m.html).not.toMatch(/undefined|<svg/);
  });

  it("sin nombre no inventa uno", () => {
    const m = mailDeInvitacion({ de: null, url, vence });
    expect(m.asunto).toBe("Te invitaron a Financitapp");
    expect(m.html).not.toContain("null");
  });

  it("un nombre con HTML o saltos de línea no se mete en el mail", () => {
    const m = mailDeInvitacion({ de: '<img src=x onerror="a">\nBcc: x', url, vence });
    expect(m.html).not.toContain("<img src=x");
    expect(m.asunto).not.toContain("\n");
  });

  it("el link para entrar dice con qué cuenta y escapa la dirección", () => {
    const m = mailDeLink({ mail: "sofia@ejemplo.test", url: "https://base.test/v?a=1&b=2" });
    expect(m.asunto).toBe("Tu link para entrar a Financitapp");
    expect(m.html).toContain('href="https://base.test/v?a=1&#38;b=2"');
    expect(m.html).toContain("entrar con sofia@ejemplo.test.");
    expect(m.texto).toContain("https://base.test/v?a=1&b=2");
    expect(m.html).not.toContain("{{");
  });

  it("cada mail lleva su dibujo, que está en public y no pesa de más", () => {
    const html = [
      mailDeInvitacion({ de: null, url, vence }).html,
      mailDeLink({ mail: "sofia@ejemplo.test", url }).html,
    ];
    const gifs = html.map((h) => /https:\/\/financitapp\.com\/(mail-[a-z]+\.gif)/.exec(h)?.[1]);
    expect(gifs).toEqual(["mail-invitacion.gif", "mail-entrar.gif"]);
    for (const g of gifs) {
      expect(existsSync(`public/${g}`)).toBe(true);
      expect(statSync(`public/${g}`).size).toBeLessThan(600_000);
    }
  });
});
