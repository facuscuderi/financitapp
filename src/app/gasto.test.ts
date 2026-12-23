import { describe, expect, it } from "vitest";
import type { Fila } from "../data";
import { toDecimalString } from "../domain";
import { cambioDe } from "./cambio";
import { type Datos, gastoDelMes, porcentaje } from "./gasto";
import type { Fijo, FijoMonto, Mov, Plan } from "./panel/formulario";

const T = "2026-01-01T00:00:00Z";
const mov = (id: string, monto: string, extra: Partial<Mov> = {}): Mov => ({
  id,
  fecha: "2026-12-10",
  hora: "10:00:00",
  descripcion: id,
  tipo: "gasto",
  monto,
  moneda: "ARS",
  medio_id: "mp",
  pagado_por: null,
  reparto: "mio",
  reparto_con: [],
  es_daily: false,
  mes_impacto: "2026-12",
  estado: "confirmado",
  origen: "manual",
  origen_ref: null,
  nota: null,
  operacion_id: null,
  canal: null,
  created_at: T,
  ...extra,
});
const fijo = (id: string, extra: Partial<Fijo> = {}): Fijo => ({
  id,
  meses: null,
  canal: null,
  tipo: "gasto",
  descripcion: id,
  grupo: "suscripciones",
  moneda: "ARS",
  dia_pago: 9,
  medio_id: "mp",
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
const montoDe = (fijo_id: string, mes: string, monto: string, solo = false): FijoMonto => ({
  id: `${fijo_id}-${mes}`,
  fijo_id,
  mes,
  monto,
  solo_ese_mes: solo,
  created_at: T,
});
const plan = (
  id: string,
  total: string,
  cantidad: number,
  primer_mes: string,
  extra: Partial<Plan> = {},
): Plan => ({
  id,
  descripcion: id,
  fecha_compra: "2026-10-01",
  total,
  moneda: "ARS",
  cantidad,
  primer_mes,
  medio_id: "visa",
  pagado_por: null,
  reparto: "mio",
  reparto_con: [],
  origen: "manual",
  origen_ref: null,
  nota: null,
  canal: null,
  created_at: T,
  ...extra,
});
const factura = (id: string, extra: Partial<Fila<"facturas">>): Fila<"facturas"> => ({
  id,
  cliente_id: "c",
  tipo: "C",
  numero: 1,
  descripcion: null,
  fecha: "2026-12-01",
  fecha_cobro: "2026-12-05",
  monto: "100000",
  moneda: "ARS",
  tipo_cambio: null,
  medio_id: null,
  impuestos: "0",
  razon_social: null,
  cuit: null,
  nota: null,
  origen: "manual",
  origen_ref: null,
  created_at: T,
  ...extra,
});

const datos: Datos = {
  movimientos: [
    mov("coto", "48210", { es_daily: true }),
    mov("fiambreria", "19600", { es_daily: true, reparto: "mitad", reparto_con: ["agos"] }),
    mov("cena", "86400", { medio_id: "visa" }),
    mov("cena de noviembre", "5000", { mes_impacto: "2026-11" }),
    mov("reintegro", "3000", { tipo: "ingreso" }),
  ],
  fijos: [
    fijo("alquiler", { grupo: "alquiler_expensas" }),
    fijo("spotify"),
    fijo("netflix", { pagado_por: "agos", medio_id: null, reparto: "mitad", reparto_con: [] }),
    fijo("sueldo", { tipo: "ingreso", grupo: null }),
    fijo("gym viejo", { hasta: "2026-10" }),
  ],
  montos: [
    montoDe("alquiler", "2026-01", "720000"),
    montoDe("alquiler", "2027-03", "806400"),
    montoDe("spotify", "2026-01", "6900"),
    montoDe("netflix", "2026-01", "15600"),
    montoDe("sueldo", "2026-01", "4850000"),
    montoDe("gym viejo", "2026-01", "40000"),
  ],
  planes: [plan("aire", "1755000", 12, "2026-09"), plan("vuelo", "90000", 3, "2027-01")],
  facturas: [
    factura("f1", { impuestos: "3000" }),
    factura("f2", { tipo: "E", moneda: "USD", monto: "500", tipo_cambio: "1200" }),
    factura("f3", { tipo: "E", moneda: "USD", monto: "300" }),
    factura("f4", { fecha_cobro: null }),
  ],
  cat: {
    personas: [],
    medios: [],
    cierres: [],
  },
};
const t = (m: { amount: bigint; currency: string }) => toDecimalString(m as never);

describe("gasto del mes", () => {
  const d = gastoDelMes(datos, "2026-12", "ARS");

  it("agrupa: Daily primero, la casa, el resto de los fijos, cuotas y únicos", () => {
    expect(d.conceptos.map((c) => [c.tipo, c.desc, c.pre ?? ""])).toEqual([
      ["Fijos", "Daily", ""],
      ["Fijos", "alquiler", ""],
      ["Fijos", "netflix", ""],
      ["Fijos", "spotify", ""],
      ["Cuotas", "aire", "4/12"],
      ["Únicos del mes", "cena", ""],
    ]);
  });

  it("el daily suma tu parte de cada compra", () => {
    expect(t(d.daily)).toBe("58010.00");
    expect(t(d.conceptos[0]?.parte as never)).toBe("-58010.00");
  });

  it("ingresos: sueldo, los sueltos con su nombre y freelance neto de las facturas cobradas en pesos", () => {
    expect(d.ingresos.map((i) => [i.desc, t(i.monto)])).toEqual([
      ["sueldo", "4850000.00"],
      ["reintegro", "3000.00"],
      ["Freelance", "697000.00"],
    ]);
    // gasto: 58010 + 720000 + 7800 + 6900 + 146250 + 86400
    expect(t(d.gasto)).toBe("-1025360.00");
    expect(t(d.resto)).toBe("4524640.00");
  });

  it("separa la casa del resto para la barra", () => {
    expect(t(d.porClase.vivir)).toBe("720000.00");
    expect(t(d.porClase.recurrentes)).toBe("14700.00");
    expect(porcentaje(d.porClase.vivir, d.porClase.vivir)).toBe(100);
    expect(porcentaje({ amount: 1n, currency: "ARS" }, { amount: 3n, currency: "ARS" })).toBe(33);
  });

  it("para adelante: el último aumento, las cuotas que arrancan y nada de daily", () => {
    const m = gastoDelMes(datos, "2027-03", "ARS");
    expect(m.conceptos.find((c) => c.desc === "alquiler")?.parte).toEqual({
      amount: -80640000n,
      currency: "ARS",
    });
    expect(m.conceptos.some((c) => c.desc === "Daily")).toBe(false);
    expect(m.conceptos.find((c) => c.desc === "vuelo")?.pre).toBe("3/3");
    expect(m.ingresos.some((i) => i.desc === "Freelance")).toBe(false);
  });

  it("en dólares: las facturas E que quedaron en dólares", () => {
    const u = gastoDelMes(datos, "2026-12", "USD");
    expect(u.ingresos.map((i) => [i.desc, t(i.monto)])).toEqual([["Freelance", "300.00"]]);
    expect(u.conceptos).toEqual([]);
  });

  describe("con el dólar de cada día", () => {
    const cambio = cambioDe({
      mep: [
        { fecha: "2026-11-01", tasa: "1000" },
        { fecha: "2026-12-10", tasa: "1200" },
      ],
      tarjeta: [{ fecha: "2026-11-01", tasa: "1500" }],
      hoy: "2026-12-22",
    });
    const con: Datos = {
      ...datos,
      movimientos: [...datos.movimientos, mov("hosting", "10", { moneda: "USD" })],
      cambio,
    };

    it("en pesos suma lo que está en dólares, dice cuánto era y abre la fila como se cargó", () => {
      const m = gastoDelMes(con, "2026-12", "ARS");
      const h = m.conceptos.find((c) => c.desc === "hosting");
      expect(t(h?.parte as never)).toBe("-12000.00");
      expect(h?.medio).toBe("Sin medio, US$\u00a010,00");
      expect(h?.abre).toMatchObject({ fila: { monto: "10", moneda: "USD" } });
      expect(t(m.gasto)).toBe("-1037360.00");
      // la E que no se pasó a pesos, al MEP del cobro: 97.000 + 600.000 + 300 × 1000
      expect(t(m.ingresos.find((i) => i.desc === "Freelance")?.monto as never)).toBe("997000.00");
    });

    it("en dólares muestra el mismo mes, con lo que está en pesos convertido", () => {
      const u = gastoDelMes(con, "2026-12", "USD");
      expect(u.conceptos.map((c) => c.desc).sort()).toEqual(
        gastoDelMes(con, "2026-12", "ARS")
          .conceptos.map((c) => c.desc)
          .sort(),
      );
      // el alquiler se paga el 9, todavía a 1000
      expect(t(u.conceptos.find((c) => c.desc === "alquiler")?.parte as never)).toBe("-720.00");
      expect(t(u.conceptos.find((c) => c.desc === "hosting")?.parte as never)).toBe("-10.00");
    });
  });
});
