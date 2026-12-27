import { describe, expect, it } from "vitest";
import { dividirEnGrupo } from "./grupo";
import { equals, type Money, money, sum, toDecimalString } from "./money";
import { fraccionDe, repartir, YO } from "./reparto";

const ars = (v: string) => money(v, "ARS");
const enTexto = (...args: Parameters<typeof dividirEnGrupo>) =>
  dividirEnGrupo(...args).map((p) => [
    p.miembro,
    toDecimalString(p.monto),
    p.solo && toDecimalString(p.solo),
  ]);

describe("dividir un gasto del grupo", () => {
  it("a medias, quien pagó se lleva el centavo que sobra, esté donde esté en la lista", () => {
    expect(enTexto(ars("100.01"), "agos", ["facu", "agos"])).toEqual([
      ["agos", "50.01", null],
      ["facu", "50.00", null],
    ]);
  });

  it("todo de la otra, y «Solo mío» de cada uno", () => {
    expect(enTexto(ars("100"), "facu", ["agos"])).toEqual([["agos", "100.00", null]]);
    const solos = new Map([
      ["facu", ars("2000")],
      ["agos", ars("500")],
    ]);
    expect(enTexto(ars("62500"), "facu", ["facu", "agos"], solos)).toEqual([
      ["facu", "32000.00", "2000.00"],
      ["agos", "30500.00", "500.00"],
    ]);
  });

  it("no divide lo que no se puede", () => {
    expect(() => dividirEnGrupo(ars("10"), "facu", [])).toThrow();
    for (const solo of ["10", "11", "-1"])
      expect(() =>
        dividirEnGrupo(ars("10"), "facu", ["facu", "agos"], new Map([["facu", ars(solo)]])),
      ).toThrow();
  });

  it("suma siempre el total y da lo mismo que el reparto de siempre", () => {
    for (const total of ["0.03", "1", "99.99", "33333.34", "1000000.01"].map(ars))
      for (const paga of ["facu", "agos"])
        for (const solo of [null, "0.01"]) {
          const solos = new Map<string, Money>(solo ? [["facu", ars(solo)]] : []);
          const partes = dividirEnGrupo(total, paga, ["facu", "agos", "yami"], solos);
          expect(
            equals(
              sum(
                partes.map((p) => p.monto),
                "ARS",
              ),
              total,
            ),
          ).toBe(true);
          // Facu es «yo»
          const yo = (m: string) => (m === "facu" ? YO : m);
          const deSiempre = repartir(total, yo(paga), {
            tipo: "varios",
            con: ["agos", "yami"],
            ...(solo ? { soloMio: fraccionDe(ars(solo), total) } : {}),
          });
          const cada = (xs: readonly { quien: string; monto: Money }[]) =>
            Object.fromEntries(
              xs.filter((x) => x.monto.amount).map((x) => [x.quien, x.monto.amount]),
            );
          expect(cada(partes.map((p) => ({ quien: yo(p.miembro), monto: p.monto })))).toEqual(
            cada(deSiempre.map((p) => ({ quien: p.persona, monto: p.monto }))),
          );
        }
  });
});
