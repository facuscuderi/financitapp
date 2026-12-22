import { describe, expect, it } from "vitest";
import { itemsDeCompartido, personaDe } from "./personas";

const persona = (id: string, nombre: string, cuenta: string | null = "propia") => ({
  id,
  nombre,
  cuenta,
});

describe("Compartido", () => {
  it("cada persona en Compartido tiene su pestaña, no solo la primera", () => {
    const items = itemsDeCompartido([
      persona("1", "Agustina"),
      persona("2", "Yami", "familia"),
      persona("3", "Agos"),
      persona("4", "Papá", null),
    ]);
    expect(items.map((i) => [i.id, i.label, i.to])).toEqual([
      ["1", "Agustina", "/compartido/agustina"],
      ["3", "Agos", "/compartido/agos"],
    ]);
  });

  it("la dirección va sin tildes ni espacios, y dos con el mismo nombre no se pisan", () => {
    const lista = [persona("1", "Mamá"), persona("2", "Ana Laura"), persona("3", "mama")];
    expect(itemsDeCompartido(lista).map((i) => i.to)).toEqual([
      "/compartido/mama",
      "/compartido/ana-laura",
      "/compartido/mama-2",
    ]);
    expect(personaDe(lista, "mama")?.id).toBe("1");
    expect(personaDe(lista, "mama-2")?.id).toBe("3");
    expect(personaDe(lista, "nadie")).toBeUndefined();
  });

  it("se llega a la cuenta de alguien que no está en el menú", () => {
    expect(personaDe([persona("2", "Yami", "familia")], "yami")?.id).toBe("2");
  });
});
