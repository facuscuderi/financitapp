import { describe, expect, it } from "vitest";
import { disponibles } from "./conexiones";

const TODAS = ["mercado_pago", "mail_santander", "apple_pay", "balanz", "binance", "nexo"].map(
  (origen) => ({ origen }),
);

describe("disponibles", () => {
  it("la cuenta del Worker ve todas las conexiones", () => {
    expect(disponibles(TODAS, true)).toEqual(TODAS);
  });

  it("cualquier otra, solo el mail de su banco", () => {
    expect(disponibles(TODAS, false)).toEqual([{ origen: "mail_santander" }]);
  });
});
