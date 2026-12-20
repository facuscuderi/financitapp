import { describe, expect, it } from "vitest";
import type { Fila } from "../src/data/tablas";
import {
  claveDelPago,
  leerFecha,
  leerMonto,
  mismoToken,
  movimientoDelAtajo,
  reconocerMedio,
} from "./atajo";

type Medio = Fila<"medios_de_pago">;

const medio = (
  id: string,
  nombre: string,
  tipo: string,
  banco: string,
  extra: Partial<Medio> = {},
): Medio => ({
  id,
  nombre,
  tipo,
  banco,
  dia_cierre: null,
  cierre_ultimo: null,
  dia_vencimiento: null,
  orden: 0,
  borrado_at: null,
  cuenta_id: null,
  created_at: "2026-12-17T00:00:00Z",
  ...extra,
});

// Los medios de Facu (20/12/2026).
const MEDIOS: Medio[] = [
  medio("visa", "Visa Santander", "credito", "Santander", {
    dia_cierre: 28,
    cierre_ultimo: 4,
    dia_vencimiento: 10,
  }),
  medio("mc", "Mastercard Mercado Pago", "credito", "Mercado Pago", {
    dia_cierre: 12,
    dia_vencimiento: 18,
  }),
  medio("amex", "Amex Santander", "credito", "Santander", {
    dia_cierre: 28,
    cierre_ultimo: 4,
    dia_vencimiento: 10,
  }),
  medio("deb", "Santander", "debito", "Santander"),
  medio("mp", "Mercado Pago", "saldo", "Mercado Pago"),
];

const AHORA = new Date("2026-12-20T17:35:42Z"); // 14:35 en Argentina

describe("leerMonto", () => {
  it.each([
    ["$ 12.345,67", "12345.67", "ARS"],
    ["$12.345", "12345.00", "ARS"],
    ["ARS 1.234,5", "1234.50", "ARS"],
    ["1234.56", "1234.56", "ARS"],
    ["1,234.56", "1234.56", "ARS"],
    ["1.234.567,89", "1234567.89", "ARS"],
    ["2500", "2500.00", "ARS"],
    ["US$ 12,50", "12.50", "USD"],
    ["USD 1,234.00", "1234.00", "USD"],
  ])("%s → %s %s", (entrada, monto, moneda) => {
    expect(leerMonto(entrada)).toEqual({ monto, moneda });
  });

  it("acepta un número", () => {
    expect(leerMonto(899.9)).toEqual({ monto: "899.90", moneda: "ARS" });
  });

  it.each([["$ 0,00"], ["-$ 100"], ["gratis"], [""], [null], [Number.NaN], ["1,2345"]])(
    "rechaza %s",
    (entrada) => {
      expect(leerMonto(entrada)).toBeNull();
    },
  );
});

describe("leerFecha", () => {
  it("pasa una fecha con zona a la hora argentina", () => {
    expect(leerFecha("2026-12-20T14:35:12-03:00", AHORA)).toEqual({
      fecha: "2026-12-20",
      hora: "14:35",
    });
    expect(leerFecha("2026-12-21T02:10:00Z", AHORA)).toEqual({
      fecha: "2026-12-20",
      hora: "23:10",
    });
  });

  it("sin zona la toma como hora argentina", () => {
    expect(leerFecha("2026-12-20T09:05:00", AHORA)).toEqual({
      fecha: "2026-12-20",
      hora: "09:05",
    });
  });

  it("sin fecha usa ahora", () => {
    expect(leerFecha(undefined, AHORA)).toEqual({ fecha: "2026-12-20", hora: "14:35" });
    expect(leerFecha("", AHORA)).toEqual({ fecha: "2026-12-20", hora: "14:35" });
  });

  it("rechaza lo que no es ISO 8601 con hora", () => {
    expect(leerFecha("20 dic 2026", AHORA)).toBeNull();
    expect(leerFecha(1734700000, AHORA)).toBeNull();
  });
});

describe("reconocerMedio", () => {
  it.each([
    ["Visa Santander", "visa"],
    ["VISA SANTANDER", "visa"],
    ["Mastercard MP", "mc"],
    ["Mastercard Mercado Pago", "mc"],
    ["Master MP", "mc"],
    ["Amex", "amex"],
    ["American Express", "amex"],
    ["Santander Débito", "deb"],
    ["Visa Débito Santander", "deb"],
    ["Santander", "deb"],
    ["Mercado Pago", "mp"],
  ])("%s → %s", (tarjeta, id) => {
    expect(reconocerMedio(tarjeta, MEDIOS)?.id).toBe(id);
  });

  it("no inventa uno si no queda uno solo", () => {
    expect(reconocerMedio("Visa Galicia", MEDIOS)?.id).toBe("visa"); // única Visa
    expect(reconocerMedio("Naranja X", MEDIOS)).toBeNull();
    expect(reconocerMedio("", MEDIOS)).toBeNull();
    const dosVisa = [...MEDIOS, medio("visa2", "Visa Galicia", "credito", "Galicia")];
    expect(reconocerMedio("Visa", dosVisa)).toBeNull();
    expect(reconocerMedio("Visa Galicia", dosVisa)?.id).toBe("visa2");
  });

  it("no toma un medio borrado", () => {
    const borrado = MEDIOS.map((m) =>
      m.id === "amex" ? { ...m, borrado_at: "2026-12-01T00:00:00Z" } : m,
    );
    expect(reconocerMedio("Amex", borrado)).toBeNull();
  });
});

describe("claveDelPago", () => {
  it("es la misma para el mismo pago aunque cambien mayúsculas, espacios o segundos", () => {
    const m = { monto: "12345.67", moneda: "ARS" } as const;
    const a = claveDelPago("Coto  ", m, { fecha: "2026-12-20", hora: "14:35" });
    const b = claveDelPago("COTO", m, { fecha: "2026-12-20", hora: "14:35" });
    expect(a).toBe(b);
    expect(a).toBe("coto|12345.67 ARS|2026-12-20 14:35");
    expect(claveDelPago("Coto", m, { fecha: "2026-12-20", hora: "14:36" })).not.toBe(a);
  });
});

describe("movimientoDelAtajo", () => {
  const cat = { medios: MEDIOS, cierres: [] };

  it("arma el movimiento sin confirmar con el medio y el mes en que suma", () => {
    const r = movimientoDelAtajo(
      {
        comercio: "Coto",
        monto: "$ 12.345,67",
        tarjeta: "Mastercard MP",
        fecha: "2026-12-20T14:35:00-03:00",
      },
      cat,
      "dueno",
      AHORA,
    );
    expect(r).toEqual({
      ok: true,
      medio: MEDIOS[1],
      fila: {
        owner_id: "dueno",
        tipo: "gasto",
        descripcion: "Coto",
        fecha: "2026-12-20",
        hora: "14:35:00",
        monto: "12345.67",
        moneda: "ARS",
        medio_id: "mc",
        // Mercado Pago cierra el 12 y vence el 18: una compra del 20/12 va al resumen que vence el 18/1
        mes_impacto: "2027-01",
        estado: "a_confirmar",
        origen: "apple_pay",
        origen_ref: "coto|12345.67 ARS|2026-12-20 14:35",
        nota: null,
      },
    });
  });

  it("antes del cierre suma en el mismo mes", () => {
    const r = movimientoDelAtajo(
      {
        comercio: "Farmacity",
        monto: 5000,
        tarjeta: "Mastercard MP",
        fecha: "2026-12-10T10:00:00-03:00",
      },
      cat,
      "dueno",
      AHORA,
    );
    expect(r.ok && r.fila.mes_impacto).toBe("2026-12");
  });

  it("con una tarjeta que no conoce queda sin medio y con el nombre en la nota", () => {
    const r = movimientoDelAtajo(
      { comercio: "Shell", monto: "$ 30.000", tarjeta: "Naranja X" },
      cat,
      "dueno",
      AHORA,
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.medio).toBeNull();
    expect(r.fila.medio_id).toBeNull();
    expect(r.fila.mes_impacto).toBe("2026-12");
    expect(r.fila.nota).toBe("Tarjeta en Wallet: Naranja X");
    expect(r.fila.fecha).toBe("2026-12-20");
  });

  it("dice qué falta", () => {
    expect(movimientoDelAtajo({ monto: "100" }, cat, "d", AHORA)).toEqual({
      ok: false,
      error: "Falta el comercio",
    });
    expect(movimientoDelAtajo({ comercio: "X", monto: "nada" }, cat, "d", AHORA).ok).toBe(false);
    expect(
      movimientoDelAtajo({ comercio: "X", monto: "1", fecha: "ayer" }, cat, "d", AHORA).ok,
    ).toBe(false);
  });
});

describe("mismoToken", () => {
  it("compara completo", () => {
    expect(mismoToken("abc", "abc")).toBe(true);
    expect(mismoToken("abc", "abd")).toBe(false);
    expect(mismoToken("abc", "abcd")).toBe(false);
    expect(mismoToken("", "a")).toBe(false);
  });
});
