import { describe, expect, it } from "vitest";
import { cuentaAl, type DatosCompartidos, type Fila } from "../data";
import { toDecimalString } from "../domain";
import {
  alDia,
  equiparacion,
  imagenDe,
  lineasDe,
  type Persona,
  saldoDe,
  seriesDesde,
} from "./compartido";

const T = "2026-01-01T00:00:00Z";
const mov = (
  id: string,
  monto: string,
  extra: Partial<Fila<"movimientos">> = {},
): Fila<"movimientos"> => ({
  id,
  fecha: "2026-12-10",
  hora: "10:00:00",
  descripcion: id,
  tipo: "gasto",
  monto,
  moneda: "ARS",
  medio_id: null,
  pagado_por: null,
  reparto: "mio",
  reparto_con: [],
  solo_mio: null,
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
const fijo = (id: string, extra: Partial<Fila<"fijos">> = {}): Fila<"fijos"> => ({
  id,
  tipo: "gasto",
  descripcion: id,
  grupo: "suscripciones",
  moneda: "ARS",
  dia_pago: 7,
  medio_id: null,
  pagado_por: null,
  reparto: "mio",
  reparto_con: [],
  desde: "2026-11",
  hasta: null,
  orden: 0,
  origen: "manual",
  origen_ref: null,
  meses: null,
  canal: null,
  suma_pagos: false,
  created_at: T,
  ...extra,
});
const monto = (fijo_id: string, mes: string, m: string): Fila<"fijo_montos"> => ({
  id: `${fijo_id}-${mes}`,
  fijo_id,
  mes,
  monto: m,
  solo_ese_mes: false,
  created_at: T,
});
const plan = (
  id: string,
  extra: Partial<Fila<"planes_de_cuotas">> = {},
): Fila<"planes_de_cuotas"> => ({
  id,
  descripcion: id,
  fecha_compra: "2026-11-02",
  total: "600000",
  moneda: "ARS",
  cantidad: 6,
  primer_mes: "2026-11",
  medio_id: null,
  pagado_por: null,
  reparto: "mitad",
  reparto_con: ["agos"],
  origen: "manual",
  origen_ref: null,
  nota: null,
  canal: null,
  created_at: T,
  ...extra,
});
const pago = (
  persona_id: string,
  sentido: "me_paso" | "le_pase",
  m: string,
  fecha: string,
): Fila<"pagos_entre_personas"> => ({
  id: `${persona_id}-${fecha}`,
  persona_id,
  sentido,
  monto: m,
  moneda: "ARS",
  fecha,
  medio_id: null,
  nota: null,
  origen: "manual",
  origen_ref: null,
  created_at: T,
});

const vacio: DatosCompartidos = { movimientos: [], fijos: [], montos: [], planes: [], pagos: [] };
const agustina: Persona = { id: "agustina", nombre: "Agustina", daily_suma_a_cuenta: true };
const yami: Persona = { id: "yami", nombre: "Yami", daily_suma_a_cuenta: true };
const agos: Persona = { id: "agos", nombre: "Agos", daily_suma_a_cuenta: false };
const todas = [agustina, yami, agos];
const nombre = (id: string) => todas.find((p) => p.id === id)?.nombre ?? id;
const s = (m: { amount: bigint; currency: string } | null | undefined) =>
  m ? toDecimalString(m as never) : null;

// Familia: Netflix lo paga Agustina y se divide en 3; la cena del cumple la pagaste vos; Yami te pagó 20.000
const familia: DatosCompartidos = {
  ...vacio,
  fijos: [
    fijo("netflix", {
      descripcion: "Netflix",
      pagado_por: "agustina",
      reparto: "varios",
      reparto_con: ["yami"],
    }),
  ],
  montos: [monto("netflix", "2026-11", "23400")],
  movimientos: [
    mov("cena", "186000", {
      descripcion: "Cena por el cumple de papá",
      fecha: "2026-11-15",
      mes_impacto: "2026-11",
      reparto: "varios",
      reparto_con: ["agustina", "yami"],
    }),
  ],
  pagos: [pago("yami", "me_paso", "20000", "2026-11-28")],
};

/** Cada sección de la imagen: título, lo que suma y sus filas. */
const enTexto = (img: ReturnType<typeof imagenDe>) =>
  img.secciones.map((x) => [
    x.titulo,
    s(x.subtotal),
    ...x.filas.map((f) => [f.pre, f.desc, s(f.monto)]),
  ]);

describe("cuenta con la familia", () => {
  const lineas = lineasDe(familia, [agustina, yami], nombre, "2026-12", "ARS");

  it("lista cada gasto y pago con lo que mueve con cada una, el más nuevo arriba", () => {
    expect(
      lineas.map((l) => [l.fecha, l.desc, l.pago, l.reparto, s(l.parte), s(l.efectos.agustina)]),
    ).toEqual([
      ["2026-12-07", "Netflix", "Agustina", "En 3", "-7800.00", "-7800.00"],
      ["2026-11-28", "Yami te pagó", "Yami", "", null, null],
      ["2026-11-15", "Cena por el cumple de papá", "Vos", "En 3", "-62000.00", "62000.00"],
      ["2026-11-07", "Netflix", "Agustina", "En 3", "-7800.00", "-7800.00"],
    ]);
  });

  it("el saldo con cada una cierra con el motor", () => {
    for (const p of [agustina, yami]) {
      expect(s(saldoDe(lineas, [p.id], "ARS"))).toBe(
        s(cuentaAl(p, familia, "2026-12", "ARS").saldo),
      );
    }
    // Agustina: te debe 62.000 de la cena y le debés dos Netflix; Yami: 62.000 menos los 20.000 que te pagó
    expect(s(saldoDe(lineas, ["agustina"], "ARS"))).toBe("46400.00");
    expect(s(saldoDe(lineas, ["yami"], "ARS"))).toBe("42000.00");
    expect(s(saldoDe(lineas, ["agustina", "yami"], "ARS"))).toBe("88400.00");
  });
});

// Agos: el vuelo lo pagás vos en 6 cuotas desde noviembre; el hotel lo paga Agos desde febrero
const vuelo = plan("vuelo", { descripcion: "Vuelo a Bariloche" });
const hotel = plan("hotel", {
  descripcion: "Hotel en Bariloche",
  total: "336000",
  primer_mes: "2027-02",
  fecha_compra: "2027-01-10",
  pagado_por: "agos",
  reparto: "mitad",
  reparto_con: [],
});
const conAgos: DatosCompartidos = {
  ...vacio,
  planes: [vuelo, hotel],
  movimientos: [
    mov("cena", "96000", {
      descripcion: "Cena en Gran Dabbang",
      fecha: "2026-11-22",
      mes_impacto: "2026-11",
      reparto: "mitad",
      reparto_con: ["agos"],
    }),
    mov("coto", "40000", { es_daily: true, reparto: "mitad", reparto_con: ["agos"] }),
    mov("uber", "64620", {
      descripcion: "Uber al aeropuerto",
      fecha: "2026-12-05",
      reparto: "mitad",
      reparto_con: ["agos"],
    }),
  ],
  pagos: [pago("agos", "me_paso", "98000", "2026-11-30")],
};

describe("cuenta con Agos", () => {
  const lineas = lineasDe(conAgos, [agos], nombre, "2028-12", "ARS");

  it("el daily no genera deuda: no aparece", () => {
    expect(lineas.some((l) => l.desc === "coto")).toBe(false);
    expect(
      s(
        saldoDe(
          lineas.filter((l) => l.mes <= "2026-12"),
          ["agos"],
          "ARS",
        ),
      ),
    ).toBe(s(cuentaAl(agos, conAgos, "2026-12", "ARS").saldo));
  });

  it("las cuotas de cada uno, y desde cuándo se equiparan", () => {
    const series = seriesDesde(lineas, "agos", "2026-12", "ARS");
    expect(series.map((x) => [x.desc, x.que, s(x.monto)])).toEqual([
      ["Vuelo a Bariloche", "Pagás vos, 6 cuotas hasta abril", "50000.00"],
      ["Hotel en Bariloche", "Paga Agos, 6 cuotas desde febrero", "-28000.00"],
    ]);
    const e = equiparacion(series, "2026-12", "ARS");
    expect(e && [e.desde, e.hasta, s(e.neto)]).toEqual(["2027-02", "2027-04", "22000.00"]);
  });

  it("la imagen arranca desde la última vez que quedaron a mano", () => {
    const img = imagenDe(lineas, "agos", "2026-12", "ARS");
    expect(enTexto(img)).toEqual([
      [
        "Me debés",
        "82310.00",
        ["2/6", "Vuelo a Bariloche", "50000.00"],
        ["5 dic", "Uber al aeropuerto", "32310.00"],
      ],
    ]);
    expect(s(img.saldo)).toBe("82310.00");
  });

  it("en noviembre, antes del pago, cuenta todo lo del mes y lo que te pagó en negativo", () => {
    const img = imagenDe(
      lineasDe(
        { ...conAgos, pagos: [pago("agos", "me_paso", "60000", "2026-11-30")] },
        [agos],
        nombre,
        "2026-11",
        "ARS",
      ),
      "agos",
      "2026-11",
      "ARS",
    );
    expect(enTexto(img)).toEqual([
      [
        "Me debés",
        "38000.00",
        ["1/6", "Vuelo a Bariloche", "50000.00"],
        ["22 nov", "Cena en Gran Dabbang", "48000.00"],
        ["30 nov", "Me pasaste", "-60000.00"],
      ],
    ]);
  });

  it("si le debés, sus partes van en «Te debo», en positivo", () => {
    const x = { ...vacio, planes: [hotel] };
    const img = imagenDe(lineasDe(x, [agos], nombre, "2027-02", "ARS"), "agos", "2027-02", "ARS");
    expect(enTexto(img).map((x) => x.slice(0, 2))).toEqual([["Te debo", "28000.00"]]);
    expect(img.secciones[0]?.filas.map((f) => s(f.monto))).toEqual(["28000.00"]);
    expect(s(img.saldo)).toBe("-28000.00");
  });

  const cruzado = {
    ...vacio,
    movimientos: [
      mov("nike", "9000", { descripcion: "Nike", fecha: "2026-12-02", pagado_por: "agos" }),
      mov("cena", "50000", {
        descripcion: "Cena",
        fecha: "2026-12-03",
        reparto: "mitad",
        reparto_con: ["agos"],
      }),
    ],
  };

  it("con gastos de los dos lados, «Te debo» va primero y el total es la diferencia", () => {
    const img = imagenDe(
      lineasDe(cruzado, [agos], nombre, "2026-12", "ARS"),
      "agos",
      "2026-12",
      "ARS",
    );
    expect(enTexto(img)).toEqual([
      ["Te debo", "9000.00", ["2 dic", "Nike", "9000.00"]],
      ["Me debés", "25000.00", ["3 dic", "Cena", "25000.00"]],
    ]);
    expect(s(img.saldo)).toBe("16000.00");
  });

  it("si te pagó de más, ese pago va en «Te debo»", () => {
    const x = { ...cruzado, pagos: [pago("agos", "me_paso", "30000", "2026-12-10")] };
    const img = imagenDe(lineasDe(x, [agos], nombre, "2026-12", "ARS"), "agos", "2026-12", "ARS");
    expect(enTexto(img)).toEqual([
      ["Te debo", "39000.00", ["2 dic", "Nike", "9000.00"], ["10 dic", "Me pasaste", "30000.00"]],
      ["Me debés", "25000.00", ["3 dic", "Cena", "25000.00"]],
    ]);
    expect(s(img.saldo)).toBe("-14000.00");
  });

  it("si hoy están a mano, va lo del mes y lo de antes en una fila, así suma cero", () => {
    const x = {
      ...vacio,
      movimientos: [
        mov("cena", "10000", {
          descripcion: "Cena",
          fecha: "2026-11-20",
          mes_impacto: "2026-11",
          reparto: "mitad",
          reparto_con: ["agos"],
        }),
        mov("pizza", "4000", {
          descripcion: "Pizza",
          fecha: "2026-12-03",
          reparto: "mitad",
          reparto_con: ["agos"],
        }),
      ],
      pagos: [pago("agos", "me_paso", "7000", "2026-12-10")],
    };
    const img = imagenDe(lineasDe(x, [agos], nombre, "2026-12", "ARS"), "agos", "2026-12", "ARS");
    expect(enTexto(img)).toEqual([
      [
        "Me debés",
        "0.00",
        ["", "Lo de antes del 3 dic", "5000.00"],
        ["3 dic", "Pizza", "2000.00"],
        ["10 dic", "Me pasaste", "-7000.00"],
      ],
    ]);
    expect(s(img.saldo)).toBe("0.00");
  });

  it("con más filas de las que entran, las viejas van juntas", () => {
    const muchas = Array.from({ length: 11 }, (_, i) =>
      mov(`m${i}`, "2000", {
        descripcion: `Gasto ${i}`,
        fecha: `2026-12-${String(i + 1).padStart(2, "0")}`,
        reparto: "mitad",
        reparto_con: ["agos"],
      }),
    );
    const img = imagenDe(
      lineasDe({ ...vacio, movimientos: muchas }, [agos], nombre, "2026-12", "ARS"),
      "agos",
      "2026-12",
      "ARS",
    );
    const filas = img.secciones[0]?.filas ?? [];
    expect(filas).toHaveLength(7);
    expect([filas[0]?.desc, s(filas[0]?.monto)]).toEqual(["Lo de antes del 6 dic", "5000.00"]);
    expect(s(img.saldo)).toBe("11000.00");
  });

  it("con muchas de los dos lados, cada sección junta las suyas y no pasan de 7 filas", () => {
    const muchas = Array.from({ length: 12 }, (_, i) =>
      mov(`m${i}`, "2000", {
        descripcion: `Gasto ${i}`,
        fecha: `2026-12-${String(i + 1).padStart(2, "0")}`,
        ...(i % 3 === 0 ? { pagado_por: "agos" } : { reparto: "mitad", reparto_con: ["agos"] }),
      }),
    );
    const img = imagenDe(
      lineasDe({ ...vacio, movimientos: muchas }, [agos], nombre, "2026-12", "ARS"),
      "agos",
      "2026-12",
      "ARS",
    );
    expect(img.secciones.flatMap((x) => x.filas)).toHaveLength(7);
    expect(img.secciones.map((x) => [x.titulo, s(x.subtotal), x.filas[0]?.pre])).toEqual([
      ["Te debo", "8000.00", ""],
      ["Me debés", "8000.00", ""],
    ]);
    expect(s(img.saldo)).toBe("0.00");
  });
});

describe("textos", () => {
  it("hasta cuándo cuenta el saldo", () => {
    expect(alDia("2026-12", "2026-12-14")).toBe("Al 14 de diciembre");
    expect(alDia("2026-11", "2026-12-14")).toBe("A fin de noviembre");
  });
});
