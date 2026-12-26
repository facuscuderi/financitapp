import { describe, expect, it } from "vitest";
import { A_LA_VISTA, BANCOS_Y_BILLETERAS, mediosNuevos, REDES, tarjetaNueva } from "./medios";

const opcion = (id: string) => {
  const o = [...A_LA_VISTA, ...BANCOS_Y_BILLETERAS].find((x) => x.id === id);
  if (!o) throw new Error(id);
  return o;
};

describe("con qué pagás", () => {
  it("a la vista van efectivo y los cinco más usados", () => {
    expect(A_LA_VISTA.map((o) => o.nombre)).toEqual([
      "Efectivo",
      "Mercado Pago",
      "Galicia",
      "Santander",
      "BBVA",
      "Ualá",
    ]);
  });

  it("MODO y Apple Pay no son medios de pago", () => {
    expect(BANCOS_Y_BILLETERAS.some((b) => b.id === "modo")).toBe(false);
    expect(REDES.map((r) => r.id)).toEqual(["visa", "mastercard", "amex", "cabal"]);
  });

  it("cada uno se guarda con su tipo, y la tarjeta con sus fechas", () => {
    const t = tarjetaNueva({
      id: "t",
      red: "mastercard",
      banco: "santander",
      cierre: 22,
      vence: 5,
    });
    if (!t) throw new Error("sin tarjeta");
    let n = 0;
    const filas = mediosNuevos(
      [opcion("efectivo"), opcion("mercadopago"), opcion("galicia")],
      [t],
      () => `id${++n}`,
    );
    expect(
      filas.map((m) => [m.id, m.orden, m.nombre, m.tipo, m.banco, m.dia_cierre, m.dia_vencimiento]),
    ).toEqual([
      ["id1", 1, "Efectivo", "efectivo", null, null, null],
      ["id2", 2, "Mercado Pago", "saldo", "Mercado Pago", null, null],
      ["id3", 3, "Galicia", "debito", "Galicia", null, null],
      ["id4", 4, "Mastercard Santander", "credito", "Santander", 22, 5],
    ]);
  });

  it("sin banco no hay tarjeta", () => {
    expect(tarjetaNueva({ id: "t", red: "visa", banco: "", cierre: 1, vence: 9 })).toBeNull();
  });
});
