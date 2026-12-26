import { expect, it } from "vitest";
import { errorDeNombre, plataformaNueva, tipoPorNombre } from "./plataforma";

const balanz = plataformaNueva(" Balanz ", "tradicional", [], "b", "2026-12-26T00:00:00Z");

it("propone cripto solo si reconoce el nombre", () => {
  expect(["Binance", "lemon cash", "Satoshi Tango"].map(tipoPorNombre)).toEqual([
    "cripto",
    "cripto",
    "cripto",
  ]);
  expect(["", "Balanz", "Cocos", "Belorizonte"].map(tipoPorNombre)).toEqual(
    Array(4).fill("tradicional"),
  );
});

it("pide un nombre que no tengas", () => {
  expect(errorDeNombre("  ", [])).toBe("Poné un nombre");
  expect(errorDeNombre("balanz", [balanz])).toBe("Ya tenés Balanz");
  expect(errorDeNombre("balanz", [{ ...balanz, borrada_at: "2026-12-26" }])).toBeUndefined();
});

it("la nueva va al final de la lista", () => {
  expect(balanz).toMatchObject({ nombre: "Balanz", orden: 1 });
  expect(plataformaNueva("Lemon", "cripto", [balanz], "l", "x").orden).toBe(2);
});
