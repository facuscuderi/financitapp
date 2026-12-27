import { describe, expect, it } from "vitest";
import { leerSplitwise } from "./splitwise";

const CABEZA =
  "Note: does not include group expenses\r\n\r\nDate,Description,Category,Cost,Currency,Una,Otra\r\n\r\n";
const archivo = (...l: string[]) => CABEZA + l.join("\r\n");

describe("leerSplitwise", () => {
  it("lee gastos, pagos y dólares, con comas y comillas en el nombre", () => {
    const { filas, saldos } = leerSplitwise(
      archivo(
        '2026-01-02,"Pan, queso y ""otros""",General,100.01,ARS,50.01,-50.01',
        "2026-01-03,Entrada,Movies,30.5,USD,-30.50,30.50",
        "2026-01-04,Otra paid Una,Payment,20.00,ARS,-20.00,20.00",
        "",
        "2026-01-05,Total balance, , ,ARS,30.01,-30.01",
        "2026-01-05,Total balance, , ,USD,-30.50,30.50",
      ),
      "Una",
    );
    expect(filas.map((f) => [f.descripcion, f.total, f.neto, f.moneda, f.esPago, f.orden])).toEqual(
      [
        ['Pan, queso y "otros"', 10001, 5001, "ARS", false, 1],
        ["Entrada", 3050, -3050, "USD", false, 2],
        ["Otra paid Una", 2000, -2000, "ARS", true, 3],
      ],
    );
    expect(saldos).toEqual({ ARS: 3001, USD: -3050 });
  });

  it("dos filas iguales no se confunden, y agregar otras no les cambia la referencia", () => {
    const igual = "2026-01-02,Pan,General,10.00,ARS,5.00,-5.00";
    const antes = leerSplitwise(
      archivo(igual, igual, "2026-01-05,Total balance,,,ARS,10.00,-10.00"),
      "Una",
    ).filas.map((f) => f.ref);
    const despues = leerSplitwise(
      archivo(
        "2026-01-01,Nuevo,General,4.00,ARS,2.00,-2.00",
        ...[igual, igual],
        "2026-01-05,Total balance,,,ARS,12.00,-12.00",
      ),
      "Una",
    ).filas.map((f) => f.ref);
    expect(new Set(antes).size).toBe(2);
    expect(despues.slice(1)).toEqual(antes);
  });

  it("desde la otra columna es lo mismo al revés", () => {
    const t = archivo(
      "2026-01-02,Pan,General,10.00,ARS,5.00,-5.00",
      "2026-01-05,Total balance,,,ARS,5.00,-5.00",
    );
    expect(leerSplitwise(t, "Otra").filas[0]?.neto).toBe(-500);
  });

  it("si algo no cierra, falla en vez de adivinar", () => {
    const fin = "2026-01-05,Total balance,,,ARS,5.00,-5.00";
    const con =
      (l: string, f = fin) =>
      () =>
        leerSplitwise(archivo(l, f), "Una");
    expect(con("2026-01-02,Pan,General,10.00,ARS,5.00,-4.00")).toThrow("No es entre dos");
    expect(con("2026-01-02,Pan,General,4.00,ARS,5.00,-5.00")).toThrow("no cierran");
    expect(con("2026-01-02,Pan,General,10.00,ARS,4.00,-4.00")).toThrow("no dan el saldo");
    expect(con("2026-01-02,Pan,General,10.00,EUR,5.00,-5.00")).toThrow("Otra moneda");
    expect(con("2026-01-02,Pan,General,1.000,ARS,5.00,-5.00")).toThrow("No es un importe");
    expect(con("2026-01-02,Pan,General,10.00,ARS,5.00,-5.00", "")).toThrow("falta el saldo");
    expect(() => leerSplitwise(archivo(fin), "Nadie")).toThrow("No hay una columna");
    expect(() => leerSplitwise("a,b,c", "Una")).toThrow("No es un archivo");
  });
});
