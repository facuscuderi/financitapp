import { describe, expect, it } from "vitest";
import { toDecimalString } from "../domain";
import { loQueSeViene } from "./dashboard";
import type { Catalogo, Fijo, FijoMonto, Medio, Mov, Plan } from "./panel/formulario";

const T = "2026-01-01T00:00:00Z";
const medio = (id: string, extra: Partial<Medio> = {}): Medio => ({
  id,
  nombre: id,
  tipo: "debito",
  banco: null,
  dia_cierre: null,
  dia_vencimiento: null,
  cierre_ultimo: null,
  orden: 0,
  borrado_at: null,
  cuenta_id: null,
  created_at: T,
  ...extra,
});
const cat: Catalogo = {
  personas: [],
  medios: [
    medio("santander"),
    medio("Visa Santander", {
      tipo: "credito",
      banco: "Santander",
      dia_cierre: 24,
      dia_vencimiento: 5,
    }),
  ],
  cierres: [],
};
const fijo = (id: string, extra: Partial<Fijo> = {}): Fijo => ({
  id,
  meses: null,
  canal: null,
  suma_pagos: false,
  tipo: "gasto",
  descripcion: id,
  grupo: "suscripciones",
  moneda: "ARS",
  dia_pago: 10,
  medio_id: "santander",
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
const montoDe = (fijo_id: string, monto: string): FijoMonto => ({
  id: fijo_id,
  fijo_id,
  mes: "2026-01",
  monto,
  solo_ese_mes: false,
  created_at: T,
});
const mov = (id: string, monto: string, extra: Partial<Mov> = {}): Mov => ({
  id,
  fecha: "2026-12-10",
  hora: "10:00:00",
  descripcion: id,
  tipo: "gasto",
  monto,
  moneda: "ARS",
  medio_id: "Visa Santander",
  pagado_por: null,
  reparto: "mio",
  reparto_con: [],
  solo_mio: null,
  es_daily: false,
  mes_impacto: "2027-01",
  estado: "confirmado",
  origen: "manual",
  origen_ref: null,
  nota: null,
  operacion_id: null,
  canal: null,
  created_at: T,
  ...extra,
});
const plan = (id: string, total: string, extra: Partial<Plan> = {}): Plan => ({
  id,
  descripcion: id,
  fecha_compra: "2026-10-01",
  total,
  moneda: "ARS",
  cantidad: 6,
  primer_mes: "2026-11",
  medio_id: "Visa Santander",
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

const ver = (hoy: string, x: Parameters<typeof loQueSeViene>[0]) =>
  loQueSeViene(x, hoy, "ARS").map((p) => [p.fecha, p.que, p.medio, toDecimalString(p.monto)]);

describe("loQueSeViene", () => {
  const fijos = [
    fijo("Alquiler", { grupo: "alquiler_expensas", dia_pago: 10 }),
    fijo("Netflix", { dia_pago: 1, reparto: "mitad", reparto_con: ["agos"] }),
    fijo("Sueldo", { tipo: "ingreso", dia_pago: 1 }),
    fijo("Spotify", { medio_id: "Visa Santander", dia_pago: 3 }),
    fijo("De Yami", { dia_pago: 2, reparto: "otro", reparto_con: ["yami"] }),
  ];
  const montos = [
    montoDe("Alquiler", "720000"),
    montoDe("Netflix", "7800"),
    montoDe("Sueldo", "4000000"),
    montoDe("Spotify", "4000"),
    montoDe("De Yami", "9000"),
  ];

  it("los fijos de los próximos 30 días, con tu parte; lo de otra persona y lo que va a la tarjeta, no", () => {
    expect(ver("2026-12-20", { movimientos: [], fijos, montos, planes: [], cat })).toEqual([
      ["2027-01-01", "Netflix", "santander", "-3900.00"],
      ["2027-01-01", "Sueldo", "santander", "4000000.00"],
      ["2027-01-05", "Vence la Visa Santander", "Santander", "-4000.00"],
      ["2027-01-10", "Alquiler de enero", "santander", "-720000.00"],
    ]);
  });

  it("lo de hoy ya no se viene y lo que pasa de los 30 días tampoco", () => {
    const r = ver("2026-12-10", {
      movimientos: [],
      fijos: fijos.slice(0, 1),
      montos,
      planes: [],
      cat: { ...cat, medios: cat.medios.slice(0, 1) },
    });
    expect(r).toEqual([]);
  });

  it("el vencimiento de la tarjeta suma compras, cuotas y fijos de ese mes, en tu parte", () => {
    // cierra el 24/12 y vence el 5/1: lo de enero
    const r = ver("2026-12-20", {
      movimientos: [
        mov("Cena", "86400"),
        mov("A medias", "10000", { reparto: "mitad", reparto_con: ["agos"] }),
        mov("De febrero", "1000", { mes_impacto: "2027-02" }),
      ],
      fijos,
      montos,
      planes: [plan("Heladera", "600000")],
      cat,
    });
    expect(r).toContainEqual(["2027-01-05", "Vence la Visa Santander", "Santander", "-195400.00"]);
    expect(r.find((p) => p[1] === "Spotify")).toBeUndefined();
  });
});
