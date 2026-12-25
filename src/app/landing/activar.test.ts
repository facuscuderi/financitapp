import { describe, expect, it } from "vitest";
import { partes, valorDe } from "./activar";

describe("el campo de lo compartido", () => {
  it("lee un número o una cuenta", () => {
    expect(valorDe("38.600,00")).toBe(38_600);
    expect(valorDe("2.400×3")).toBe(7200);
    expect(valorDe("100÷3")).toBe(33.33);
  });

  it("vacío, a medio escribir o negativo no vale", () => {
    expect(valorDe("")).toBeNull();
    expect(valorDe("5÷0")).toBeNull();
    expect(valorDe("100−300")).toBeNull();
  });

  it("separa los centavos", () => {
    expect(partes(19_300)).toEqual(["19.300", ",00"]);
    expect(partes(0.5)).toEqual(["0", ",50"]);
  });
});
