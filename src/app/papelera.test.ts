import { describe, expect, it } from "vitest";
import type { Borrado } from "../data";
import { toDecimalString } from "../domain";
import { cuandoSeVa, filasDePapelera } from "./papelera";

const ahora = new Date(2026, 11, 14, 20, 0);
const b = (x: Partial<Borrado>): Borrado =>
  ({
    fila_id: "x",
    borrada_at: new Date(2026, 11, 14, 18, 40).toISOString(),
    moneda: "ARS",
    ...x,
  }) as Borrado;
const una = (x: Partial<Borrado>, nombres = {}) => filasDePapelera([b(x)], nombres, ahora)[0];

describe("papelera", () => {
  it("un gasto va con su fecha, cuándo se borró, cuánto le queda y el monto en negativo", () => {
    const f = una({
      tabla: "movimientos",
      tipo: "gasto",
      estado: "confirmado",
      descripcion: "Hotel en Colonia",
      fecha: "2026-12-01",
      monto: "300.00000000",
      moneda: "USD",
    });
    expect(f).toMatchObject({
      nombre: "Hotel en Colonia",
      tipo: "Gasto",
      fecha: "Martes 1/12",
      borrado: "Hoy 18:40",
      seVa: "En 7 días",
    });
    expect(f?.monto && toDecimalString(f.monto)).toBe("-300.00");
    expect(f?.monto?.currency).toBe("USD");
  });

  it("un pago entre los dos va con quién se lo pasó a quién, sea de tu cuenta o del grupo", () => {
    for (const tabla of ["pagos_entre_personas", "pagos_de_grupo"] as const) {
      const x = { tabla, persona_id: "n", monto: "7000", fecha: "2026-12-01" };
      const nombres = { personas: [{ id: "n", nombre: "Nico" }] };
      expect(una({ ...x, sentido: "me_paso" }, nombres)?.nombre).toBe("Te pasó Nico");
      const f = una({ ...x, sentido: "le_pase" }, nombres);
      expect(f?.nombre).toBe("Le pasaste a Nico");
      expect(f?.monto && toDecimalString(f.monto)).toBe("-7000.00");
    }
  });

  it("un fijo toma su último monto (no el de solo un mes) y sus montos no van en filas aparte", () => {
    const filas = filasDePapelera(
      [
        b({ tabla: "fijos", fila_id: "luz", tipo: "gasto", descripcion: "Luz", dia_pago: "5" }),
        b({ tabla: "fijo_montos", fila_id: "m1", fijo_id: "luz", mes: "2026-10", monto: "40000" }),
        b({
          tabla: "fijo_montos",
          fila_id: "m2",
          fijo_id: "luz",
          mes: "2026-11",
          monto: "42000",
          solo_ese_mes: "false",
        }),
        b({
          tabla: "fijo_montos",
          fila_id: "m3",
          fijo_id: "luz",
          mes: "2026-12",
          monto: "9000",
          solo_ese_mes: "true",
        }),
        b({ tabla: "contratos", fila_id: "c", fijo_id: "luz" }),
      ],
      {},
      ahora,
    );
    expect(filas.map((f) => [f.nombre, f.tipo, f.fecha])).toEqual([["Luz", "Fijo", "Día 5"]]);
    expect(filas[0]?.monto && toDecimalString(filas[0].monto)).toBe("-42000.00");
  });

  it("un contrato borrado solo va en su fila; el que se fue con su fijo, no", () => {
    const contrato = { tabla: "contratos", fila_id: "c", fijo_id: "alq", desde: "2027-09" };
    expect(una(contrato)).toMatchObject({
      nombre: "Contrato del alquiler",
      tipo: "Contrato",
      fecha: "Desde septiembre 2027",
      monto: null,
    });
    // el fijo se borró dos horas después: el contrato no vuelve con él
    const fijo = (hora: number) =>
      b({
        tabla: "fijos",
        fila_id: "alq",
        tipo: "gasto",
        descripcion: "Alquiler",
        borrada_at: new Date(2026, 11, 14, hora, 40).toISOString(),
      });
    const nombres = (hora: number) =>
      filasDePapelera([fijo(hora), b(contrato)], {}, ahora).map((f) => f.nombre);
    expect(nombres(18)).toEqual(["Alquiler"]);
    expect(nombres(16)).toEqual(["Alquiler", "Contrato del alquiler"]);
  });

  it("de una operación va solo la principal, con el nombre del activo", () => {
    const activos = [{ id: "btc", ticker: "BTC" }];
    const op = { tabla: "operaciones", activo_id: "btc", moneda: "USD", monto: "100" };
    const filas = filasDePapelera(
      [
        b({ ...op, fila_id: "o1", tipo: "compra", fecha: "2026-12-10" }),
        b({ ...op, fila_id: "o2", tipo: "venta", parte_de: "o1" }),
        b({ tabla: "movimientos", fila_id: "i", tipo: "ingreso", operacion_id: "o2" }),
      ],
      { activos } as never,
      ahora,
    );
    expect(filas.map((f) => f.nombre)).toEqual(["Compra de BTC"]);
  });

  it("cuotas, lo que estaba por confirmar y un pago dicen qué eran", () => {
    expect(
      una({ tabla: "planes_de_cuotas", descripcion: "Zapatillas", cantidad: "6", total: "186000" })
        ?.tipo,
    ).toBe("En 6 cuotas");
    expect(una({ tabla: "movimientos", tipo: "gasto", estado: "a_confirmar" })?.tipo).toBe(
      "Por confirmar",
    );
    expect(
      una(
        { tabla: "pagos_entre_personas", persona_id: "a", sentido: "me_paso" },
        { personas: [{ id: "a", nombre: "Agos" }] },
      )?.nombre,
    ).toBe("Te pasó Agos");
  });

  it("cuánto le queda antes de irse", () => {
    const hace = (dias: number) => new Date(2026, 11, 14 - dias, 10).toISOString();
    expect([0, 1, 6, 7].map((d) => cuandoSeVa(hace(d), ahora))).toEqual([
      "En 7 días",
      "En 6 días",
      "Mañana",
      "Hoy",
    ]);
  });
});
