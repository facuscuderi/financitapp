import { describe, expect, it } from "vitest";
import { ahoraNo, tocaOfrecer, vaLaFranja } from "./oferta";

describe("ofrecerlas al abrir la app", () => {
  const DIA = 86_400_000;
  const hoy = 1_798_000_000_000;

  it("la primera vez, o si lo guardado no se entiende", () => {
    for (const g of [null, "", "{", "null", "{}", '"no"']) expect(tocaOfrecer(g, hoy)).toBe(true);
  });

  it("con «Ahora no» vuelve a la semana, y a la tercera no vuelve más", () => {
    const una = ahoraNo(null, hoy);
    expect(tocaOfrecer(una, hoy + 6 * DIA)).toBe(false);
    expect(tocaOfrecer(una, hoy + 7 * DIA)).toBe(true);
    const dos = ahoraNo(una, hoy + 7 * DIA);
    expect(tocaOfrecer(dos, hoy + 13 * DIA)).toBe(false);
    expect(tocaOfrecer(dos, hoy + 14 * DIA)).toBe(true);
    expect(tocaOfrecer(ahoraNo(dos, hoy + 14 * DIA), hoy + 900 * DIA)).toBe(false);
  });
});

describe("dónde", () => {
  it("la franja, solo en el Dashboard de quien fue invitado y todavía no tiene un grupo", () => {
    const s = { invito: "Facu", grupos: 0, ruta: "/" };
    expect(vaLaFranja(s)).toBe(true);
    // en lo demás va el modal
    expect(vaLaFranja({ ...s, invito: null })).toBe(false);
    expect(vaLaFranja({ ...s, grupos: 1 })).toBe(false);
    expect(vaLaFranja({ ...s, ruta: "/daily" })).toBe(false);
  });
});
