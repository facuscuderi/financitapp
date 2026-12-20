import { describe, expect, it } from "vitest";
import { type Money, money, toDecimalString } from "../domain";
import { fijosDelMes, mayorSalto, sueldoDelMes, ultimoAumento, yaSePago } from "./fijos";
import { borrarFijo, calcularFijo, cambiosDeFijo, formFijoDe } from "./panel/fijo";
import type { Catalogo, Fijo, FijoMonto } from "./panel/formulario";

const T = "2026-01-01T00:00:00Z";
const fijo = (id: string, extra: Partial<Fijo> = {}): Fijo => ({
  id,
  tipo: "gasto",
  descripcion: id,
  grupo: "suscripciones",
  moneda: "ARS",
  dia_pago: 9,
  medio_id: "visa",
  pagado_por: null,
  reparto: "mio",
  reparto_con: [],
  desde: "2026-01",
  hasta: null,
  orden: 0,
  origen: "manual",
  origen_ref: null,
  created_at: T,
  ...extra,
});
const monto = (fijo_id: string, mes: string, m: string, solo = false): FijoMonto => ({
  id: `${fijo_id}-${mes}-${solo}`,
  fijo_id,
  mes,
  monto: m,
  solo_ese_mes: solo,
  created_at: T,
});
const cat: Catalogo = {
  personas: [
    {
      id: "agos",
      nombre: "Agos",
      boton_rapido: true,
      daily_suma_a_cuenta: false,
      orden: 0,
      borrado_at: null,
      created_at: T,
    } as unknown as Catalogo["personas"][number],
  ],
  medios: [
    {
      id: "visa",
      nombre: "Visa",
      tipo: "credito",
      banco: null,
      dia_cierre: 25,
      orden: 0,
      borrado_at: null,
      created_at: T,
    } as unknown as Catalogo["medios"][number],
  ],
  cierres: [],
};
const ars = (s: string) => money(s, "ARS");
const texto = (m: Money) => toDecimalString(m);

const alquiler = fijo("Alquiler", { grupo: "alquiler_expensas", dia_pago: 1, medio_id: null });
const netflix = fijo("Netflix", { reparto: "mitad", reparto_con: ["agos"], dia_pago: 20 });
const sueldo = fijo("Sueldo", { tipo: "ingreso", grupo: null, dia_pago: 1 });
const montos = [
  monto("Alquiler", "2026-01", "560000"),
  monto("Alquiler", "2026-09", "720000"),
  monto("Netflix", "2026-01", "20000"),
  monto("Netflix", "2026-12", "26000", true),
  monto("Sueldo", "2026-01", "4000000"),
];
const fijos = [netflix, alquiler, sueldo];

describe("fijos del mes", () => {
  it("van por grupo, con tu parte, cuándo se pagan y el último aumento", () => {
    const filas = fijosDelMes(fijos, montos, "2026-12", "ARS", "2026-12-14");
    expect(filas.map((r) => [r.desc, texto(r.parte), r.estado, r.aumento])).toEqual([
      ["Alquiler", "-720000.00", "Pagado el 1", "Subió 29 % en septiembre"],
      ["Netflix", "-13000.00", "Vence el 20", "Solo en diciembre, un 30 % más"],
    ]);
    expect(texto(sueldoDelMes(fijos, montos, "2026-12", "ARS"))).toBe("4000000.00");
  });

  it("sin aumentos dice desde cuándo; uno nuevo, que es nuevo", () => {
    expect(ultimoAumento(netflix, montos, "2026-06")).toBe("Sin cambios desde enero");
    const nuevo = fijo("Gym", { desde: "2026-12" });
    expect(ultimoAumento(nuevo, [monto("Gym", "2026-12", "30000")], "2026-12")).toBe(
      "Nuevo, desde diciembre",
    );
  });

  it("ya se pagó: un mes pasado sí, uno que viene no, este según el día", () => {
    expect(yaSePago("2026-11", 30, "2026-12-14")).toBe(true);
    expect(yaSePago("2027-01", 1, "2026-12-14")).toBe(false);
    expect(yaSePago("2026-12", 14, "2026-12-14")).toBe(true);
    expect(yaSePago("2026-12", 15, "2026-12-14")).toBe(false);
  });

  it("el salto más grande del año es el aumento del alquiler", () => {
    const meses = Array.from({ length: 12 }, (_, i) => `2026-${String(i + 1).padStart(2, "0")}`);
    expect(mayorSalto(fijos, montos, meses, "ARS")).toEqual({ mes: "2026-09", fijo: "Alquiler" });
  });
});

describe("panel de fijos", () => {
  const base = { kind: "fijo" as const, fila: alquiler, mes: "2026-12", montos };
  const ctx = { otros: ars("-13000"), sueldo: ars("4000000") };

  it("un monto nuevo de acá en adelante pisa el aumento del mes o crea uno", () => {
    const f = { ...formFijoDe(base, cat, "2026-12-14"), monto: 800000 };
    const x = calcularFijo(f, base, cat, ctx);
    expect(x.cambio).toBe(true);
    expect(x.resumen.find((l) => l.label === "Antes")?.extra).toBe(", sube un 11 %");
    expect(x.resumen.at(-1)).toMatchObject({
      label: "Fijos de diciembre",
      extra: ", el 20 % del sueldo",
    });
    const cambios = cambiosDeFijo(f, x, base);
    expect(cambios.map((c) => [c.tabla, c.tipo])).toEqual([
      ["fijos", "editar"],
      ["fijo_montos", "crear"],
    ]);
    expect(cambios[1]).toMatchObject({
      fila: { mes: "2026-12", monto: "800000.00", solo_ese_mes: false },
    });
  });

  it("solo este mes edita el «solo ese mes» que ya había", () => {
    const b = { kind: "fijo" as const, fila: netflix, mes: "2026-12", montos };
    const f = { ...formFijoDe(b, cat, "2026-12-14"), monto: 27000, rige: "mes" as const };
    const x = calcularFijo(f, b, cat, ctx);
    expect(x.resumen.find((l) => l.label === "Desde enero")?.extra).toBe(", como antes");
    const cambios = cambiosDeFijo(f, x, b);
    expect(cambios[1]).toMatchObject({ tabla: "fijo_montos", tipo: "editar" });
  });

  it("borrar: si ya se pagó, deja de sumar el mes que viene; si no, ya no suma este", () => {
    expect(borrarFijo(base, "2026-12-14").aviso).toBe("Borraste Alquiler: deja de sumar en enero");
    expect(borrarFijo(base, "2026-12-14").cambios[0]).toMatchObject({
      despues: { hasta: "2026-12" },
    });
    const b = { kind: "fijo" as const, fila: netflix, mes: "2026-12", montos };
    expect(borrarFijo(b, "2026-12-14").aviso).toBe("Borraste Netflix: ya no suma en diciembre");
    expect(borrarFijo(b, "2026-12-14").cambios[0]).toMatchObject({ despues: { hasta: "2026-11" } });
  });

  it("un fijo sin medio (de la planilla) no pide medio ni se lo inventa", () => {
    const sinMedio = fijo("Luz", { medio_id: null, grupo: "servicios_casa" });
    const b = {
      kind: "fijo" as const,
      fila: sinMedio,
      mes: "2026-12",
      montos: [monto("Luz", "2026-01", "70000")],
    };
    const f = formFijoDe(b, cat, "2026-12-14");
    expect(f.medio).toBeNull();
    const x = calcularFijo({ ...f, monto: 75000 }, b, cat, ctx);
    expect(x.errores.medio).toBeUndefined();
    expect(cambiosDeFijo({ ...f, monto: 75000 }, x, b)[0]).toMatchObject({
      despues: { medio_id: null },
    });
  });
});
