import { describe, expect, it } from "vitest";
import { posicion, referencia } from "./grilla";
import {
  centavos,
  cuotaEnTexto,
  fechaDeTexto,
  mesDeEncabezado,
  normalizar,
  numeroDeMes,
  slug,
} from "./texto";

const texto = (t: string) => ({ texto: t, negrita: false, italica: false });

describe("centavos", () => {
  it("toma el número real de la celda, redondeado a centavos", () => {
    expect(centavos({ ...texto("1.330,00"), numero: 1330.004 })).toBe(133000n);
  });

  it("lee el formato argentino cuando la celda es texto", () => {
    expect(centavos(texto("$ 29.703,50"))).toBe(2970350n);
    expect(centavos(texto("1.330"))).toBe(133000n);
    expect(centavos(texto("-11.866,00"))).toBe(-1186600n);
    expect(centavos(texto("250,5"))).toBe(25050n);
  });

  it("devuelve null si la celda no tiene un monto", () => {
    expect(centavos(texto(""))).toBeNull();
    expect(centavos(texto("-"))).toBeNull();
    expect(centavos(texto("Spotify"))).toBeNull();
  });
});

describe("meses", () => {
  it("lee el nombre del mes con o sin tildes", () => {
    expect(numeroDeMes("Septiembre")).toBe(9);
    expect(numeroDeMes("SETIEMBRE")).toBe(9);
    expect(numeroDeMes("Mayo 2023")).toBeNull();
  });

  it("encuentra mes y año en los encabezados de la hoja", () => {
    expect(mesDeEncabezado("Agosto 2023")).toBe("2023-08");
    expect(mesDeEncabezado("Diciembre 2023 (Aguinaldo)")).toBe("2023-12");
    expect(mesDeEncabezado("2022, MAYO AUMENTO :))")).toBe("2022-05");
    expect(mesDeEncabezado("Concepto")).toBeNull();
    expect(mesDeEncabezado("Agosto")).toBeNull();
  });
});

describe("cuotaEnTexto", () => {
  it("separa el nombre de la cuota", () => {
    expect(cuotaEnTexto("Regalo Mamá 4/12")).toEqual({ nombre: "Regalo Mamá", numero: 4, de: 12 });
    expect(cuotaEnTexto("Vuelo BRC 2 / 6")).toEqual({ nombre: "Vuelo BRC", numero: 2, de: 6 });
  });

  it("no toma lo que no es una cuota posible", () => {
    expect(cuotaEnTexto("Spotify")).toBeNull();
    expect(cuotaEnTexto("Algo 3/2")).toBeNull();
    expect(cuotaEnTexto("Algo 0/3")).toBeNull();
    expect(cuotaEnTexto("Algo 1/1")).toBeNull();
  });
});

describe("fechaDeTexto", () => {
  it("pasa la fecha de la hoja a ISO", () => {
    expect(fechaDeTexto("6/8/2023")).toEqual({ fecha: "2023-08-06", corregida: false });
  });

  it("corrige un año imposible con el de la fila anterior", () => {
    expect(fechaDeTexto("05/10/0205", 2023)).toEqual({ fecha: "2023-10-05", corregida: true });
    expect(fechaDeTexto("05/10/0205")).toBeNull();
  });
});

describe("nombres y referencias", () => {
  it("normaliza sin tildes, emojis ni signos", () => {
    expect(normalizar("  Vivir solo 🏡 ")).toBe("vivir solo");
    expect(normalizar("Pañalera (Brand)")).toBe("panalera brand");
    expect(slug("Regalo Mamá")).toBe("regalo-mama");
    expect(slug("🏡")).toBe("sin-nombre");
  });

  it("va y vuelve entre A1 y fila/columna", () => {
    expect(posicion("C7")).toEqual({ fila: 6, col: 2 });
    expect(posicion("$AB$10")).toEqual({ fila: 9, col: 27 });
    expect(referencia(6, 2)).toBe("C7");
    expect(referencia(9, 27)).toBe("AB10");
  });
});
