import { describe, expect, it } from "vitest";
import { seCierra } from "./bajar";

describe("cerrar un panel arrastrándolo", () => {
  it("se cierra pasado un tercio del alto o con un tirón corto", () => {
    expect(seCierra(250, 0, 600)).toBe(true);
    expect(seCierra(40, 0.8, 600)).toBe(true);
  });
  it("vuelve si se movió poco y despacio, o si al soltar iba para arriba", () => {
    expect(seCierra(120, 0.1, 600)).toBe(false);
    expect(seCierra(400, -0.6, 600)).toBe(false);
    expect(seCierra(0, 2, 600)).toBe(false);
  });
});
