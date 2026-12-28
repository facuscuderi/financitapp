import { describe, expect, it } from "vitest";
import type { Fila } from "../../data";
import { money, toDecimalString } from "../../domain";
import {
  cambiosDeSaldar,
  erroresDe,
  formDeSaldar,
  pagoAGuardar,
  pagoDelGrupo,
  saldoCon,
} from "./saldar";

const ahora = new Date(2026, 11, 14, 10, 0);
const pago: Fila<"pagos_entre_personas"> = {
  id: "p1",
  persona_id: "agos",
  sentido: "me_paso",
  monto: "59200.00000000",
  moneda: "ARS",
  fecha: "2026-12-12",
  medio_id: "mp",
  nota: null,
  origen: "manual",
  origen_ref: null,
  created_at: "2026-12-12T10:00:00Z",
};

describe("saldar", () => {
  it("un pago nuevo arranca en lo que se deben, en el sentido que lo salda", () => {
    const teDebe = formDeSaldar(money("139510", "ARS"), undefined, "mp", ahora);
    expect([teDebe.sentido, teDebe.monto, teDebe.medio]).toEqual(["me_paso", 139510, "mp"]);
    const leDebes = formDeSaldar(money("-7800.5", "ARS"), undefined, null, ahora);
    expect([leDebes.sentido, leDebes.monto]).toEqual(["le_pase", 7800.5]);
    expect(formDeSaldar(money("0", "ARS"), undefined, null, ahora).monto).toBeNull();
  });

  it("uno guardado arranca con lo suyo", () => {
    const f = formDeSaldar(money("0", "ARS"), pago, null, ahora);
    expect([f.sentido, f.monto, f.medio, f.fecha.getDate()]).toEqual(["me_paso", 59200, "mp", 12]);
  });

  it("así queda: si te pasó te debe menos, si le pasaste le debés menos", () => {
    const hoy = money("100000", "ARS");
    expect(toDecimalString(saldoCon(hoy, { sentido: "me_paso", monto: 100000 }))).toBe("0.00");
    expect(
      toDecimalString(saldoCon(money("-7800", "ARS"), { sentido: "le_pase", monto: 5000 })),
    ).toBe("-2800.00");
  });

  it("pide el monto", () => {
    expect(
      erroresDe({ sentido: "me_paso", monto: null, fecha: ahora, medio: null, nota: "" }),
    ).toEqual({ monto: "Falta el monto" });
  });

  it("en el grupo va de un miembro al otro, y no puede ser de antes del arranque", () => {
    const g = { id: "g", yo: "yo", otro: "el" };
    const f = { sentido: "me_paso" as const, monto: 7000, fecha: ahora, medio: "mp", nota: " " };
    const x = pagoAGuardar(f, g, "ARS", "p");
    expect(x).toMatchObject({ de: "el", a: "yo", fecha: "2026-12-14", medio: "mp", nota: null });
    expect(pagoAGuardar({ ...f, sentido: "le_pase" }, g, "ARS", "p")).toMatchObject({
      de: "yo",
      a: "el",
    });
    expect(pagoAGuardar({ ...f, monto: null }, g, "ARS", "p")).toBeNull();
    expect(erroresDe(f, "2026-12")).toEqual({});
    expect(erroresDe(f, "2027-01")).toEqual({ fecha: "El grupo arranca en enero" });
    // y al abrirlo se lee desde tu lado, con lo que solo ves vos
    const fila = { a: "yo", monto: "7000", fecha: "2026-12-14" } as Fila<"pagos_de_grupo">;
    expect(
      pagoDelGrupo(fila, { pago_id: "p", medio_id: "mp", nota: null, created_at: "" }, "yo"),
    ).toMatchObject({
      sentido: "me_paso",
      medio_id: "mp",
    });
    expect(pagoDelGrupo(fila, undefined, "el")).toMatchObject({
      sentido: "le_pase",
      medio_id: null,
    });
  });

  it("crea el pago o edita el guardado", () => {
    const f = {
      sentido: "le_pase" as const,
      monto: 7800,
      fecha: ahora,
      medio: null,
      nota: " Netflix ",
    };
    const [nuevo] = cambiosDeSaldar(f, { persona: "agustina", moneda: "ARS" }, ahora);
    expect(nuevo?.tipo).toBe("crear");
    if (nuevo?.tipo === "crear")
      expect(nuevo.fila).toMatchObject({
        persona_id: "agustina",
        sentido: "le_pase",
        monto: "7800.00",
        moneda: "ARS",
        fecha: "2026-12-14",
        nota: "Netflix",
        origen: "manual",
        origen_ref: null,
      });
    const [edit] = cambiosDeSaldar(
      { ...f, sentido: "me_paso", monto: 60000 },
      { persona: "agos", moneda: "ARS", pago },
      ahora,
    );
    expect(
      edit?.tipo === "editar" && [edit.despues.id, edit.despues.monto, edit.despues.sentido],
    ).toEqual(["p1", "60000.00", "me_paso"]);
  });
});
