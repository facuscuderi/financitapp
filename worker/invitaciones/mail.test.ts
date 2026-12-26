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

  it("el link para entrar deja los dos datos que completa Supabase", () => {
    const { html } = mailDeLink();
    expect(html).toContain('href="{{ .ConfirmationURL }}"');
    expect(html).toContain("{{ .Email }}");
  });
});
