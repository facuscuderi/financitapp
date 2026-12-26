import { describe, expect, it } from "vitest";
import type { Fila } from "../data";
import { esMail, estadoDeCuenta, textoDeCuenta } from "./invitacion";

const AHORA = new Date("2026-12-26T12:00:00Z");
const fila = (x: Partial<Fila<"invitaciones">> = {}): Fila<"invitaciones"> => ({
  id: "i",
  persona_id: "p",
  mail: "sofia@ejemplo.test",
  token: "abc",
  vence_at: "2027-01-02T12:00:00Z",
  enviada_at: "2026-12-26T12:00:00Z",
  usada_at: null,
  usuario_id: null,
  created_at: "2026-12-26T12:00:00Z",
  ...x,
});
const texto = (i?: Fila<"invitaciones">) => textoDeCuenta(estadoDeCuenta(i, AHORA));

describe("la cuenta de una persona", () => {
  it("pasa de sin cuenta a invitada y a tener la suya", () => {
    expect(texto()).toBe("Sin cuenta");
    expect(texto(fila())).toBe("Con invitación");
    expect(texto(fila({ vence_at: "2026-12-26T11:59:00Z" }))).toBe("Invitación vencida");
    const usada = fila({ token: null, usada_at: "2026-12-26T13:00:00Z", usuario_id: "u" });
    expect(texto(usada)).toBe("Tiene cuenta");
    expect(estadoDeCuenta(usada, AHORA)).toMatchObject({ desde: new Date("2026-12-26T13:00:00Z") });
  });

  it("si la cuenta se borró, vuelve a estar sin cuenta", () => {
    expect(texto(fila({ token: null, usada_at: "2026-12-26T13:00:00Z" }))).toBe("Sin cuenta");
  });

  it("reconoce un mail completo", () => {
    expect(esMail(" sofia@ejemplo.test ")).toBe(true);
    for (const mal of ["", "sofia", "sofia@", "sofia@ejemplo", "so fia@ejemplo.test"])
      expect(esMail(mal), mal).toBe(false);
  });
});
