import { describe, expect, it } from "vitest";
import { toDecimalString } from "../../domain";
import {
  type Catalogo,
  calcular,
  cambiosDe,
  cambiosDeBorrar,
  type Fijo,
  type Form,
  formDe,
  guardadoDe,
  type Medio,
  type Mov,
  medioDelDaily,
  type Persona,
  puedeConModo,
  VOS,
} from "./formulario";

const medio = (id: string, tipo: string, extra: Partial<Medio> = {}): Medio => ({
  id,
  nombre: id,
  tipo,
  banco: null,
  dia_cierre: tipo === "credito" ? 25 : null,
  cierre_ultimo: null,
  dia_vencimiento: null,
  orden: 0,
  borrado_at: null,
  cuenta_id: null,
  created_at: "2026-01-01T00:00:00Z",
  ...extra,
});
const persona = (id: string, extra: Partial<Persona> = {}): Persona => ({
  id,
  nombre: id,
  cuenta: "familia",
  daily_suma_a_cuenta: true,
  boton_rapido: false,
  orden: 0,
  borrada_at: null,
  origen: "manual",
  origen_ref: null,
  created_at: "2026-01-01T00:00:00Z",
  ...extra,
});

const cat: Catalogo = {
  personas: [persona("agos", { daily_suma_a_cuenta: false, boton_rapido: true }), persona("yami")],
  medios: [medio("mp", "saldo"), medio("visa", "credito")],
  cierres: [],
};

const base: Form = {
  tipo: "gasto",
  monto: 9800,
  nombre: "Fiambrería",
  fecha: new Date(2026, 11, 14, 13, 10),
  medio: "mp",
  quien: VOS,
  frec: "una",
  cuotas: 3,
  rep: "mio",
  con: [],
  conModo: false,
  nota: "",
};
const valor = (c: ReturnType<typeof calcular>, label: string) => {
  const v = c.resumen.find((l) => l.label === label)?.value;
  return typeof v === "string" || !v ? v : toDecimalString(v);
};

describe("panel de carga", () => {
  it("débito va al daily del mes; mitad con Agos no suma a su cuenta", () => {
    const c = calcular({ ...base, rep: "mitad" }, cat, "ARS");
    expect(c.va).toBe("Daily de diciembre");
    expect(c.esDaily).toBe(true);
    expect(c.reparto).toEqual({ reparto: "mitad", reparto_con: ["agos"] });
    expect(valor(c, "Tu parte")).toBe("-4900.00");
    expect(valor(c, "agos")).toBe("Es daily, no suma a su cuenta");
  });

  it("crédito va a los únicos del mes que viene y en cuotas da el rango", () => {
    expect(calcular({ ...base, medio: "visa" }, cat, "ARS").va).toBe("Únicos de enero");
    // después del cierre del 25, entra en el resumen de enero, que se paga en febrero
    expect(calcular({ ...base, medio: "visa", fecha: new Date(2026, 11, 26) }, cat, "ARS").va).toBe(
      "Únicos de febrero",
    );
    const c = calcular(
      { ...base, medio: "visa", frec: "cuotas", cuotas: 3, monto: 90000 },
      cat,
      "ARS",
    );
    expect(c.va).toBe("Cuotas, de enero a marzo de 2027");
    expect(valor(c, "Cada cuota")).toBe("-30000.00");
  });

  it("si pagó otra persona, le debés tu parte", () => {
    const c = calcular({ ...base, quien: "yami", rep: "mitad" }, cat, "ARS");
    expect(c.pagadoPor).toBe("yami");
    expect(c.reparto).toEqual({ reparto: "mitad", reparto_con: [] });
    expect(valor(c, "Le debés a yami")).toBe("-4900.00");
  });

  it("valida lo que falta", () => {
    const c = calcular({ ...base, monto: null, nombre: " ", rep: "varios" }, cat, "ARS");
    expect(Object.keys(c.errores).sort()).toEqual(["con", "monto", "nombre"]);
  });

  it("todos los meses crea el fijo con su primer monto", () => {
    const f = { ...base, frec: "mensual" as const };
    const cambios = cambiosDe(f, calcular(f, cat, "ARS"), { kind: "nuevo", moneda: "ARS" });
    expect(cambios.map((x) => `${x.tipo} ${x.tabla}`)).toEqual([
      "crear fijos",
      "crear fijo_montos",
    ]);
    const fijo = cambios[0]?.tipo === "crear" ? (cambios[0].fila as Fijo) : null;
    expect(fijo).toMatchObject({ grupo: "servicios_casa", desde: "2026-12", dia_pago: 14 });
  });

  it("editar un movimiento a cuotas lo cambia de forma en la misma tanda", () => {
    const mov = {
      id: "m1",
      tipo: "gasto",
      descripcion: "Silla",
      fecha: "2026-12-04",
      hora: "16:45:00",
      monto: "252000.00000000",
      moneda: "ARS",
      medio_id: "visa",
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
      created_at: "2026-12-04T19:45:00Z",
    } as Mov;
    const b = { kind: "mov" as const, fila: mov };
    const f = { ...formDe(b, cat), frec: "cuotas" as const, cuotas: 6 };
    expect(f.monto).toBe(252000);
    const cambios = cambiosDe(f, calcular(f, cat, "ARS"), b);
    expect(cambios.map((x) => `${x.tipo} ${x.tabla}`)).toEqual([
      "borrar movimientos",
      "crear planes_de_cuotas",
    ]);
  });

  it("editar una fila de la planilla sin medio no le inventa medio ni la mueve de mes", () => {
    const mov = {
      id: "m2",
      tipo: "gasto",
      descripcion: "Verdulería",
      fecha: "2026-11-30",
      hora: null,
      monto: "8000.00000000",
      moneda: "ARS",
      medio_id: null,
      pagado_por: null,
      reparto: "mio",
      reparto_con: [],
      solo_mio: null,
      es_daily: true,
      mes_impacto: "2026-11",
      estado: "confirmado",
      origen: "sheet",
      origen_ref: null,
      nota: null,
      operacion_id: null,
      canal: null,
      created_at: "2026-11-30T19:45:00Z",
    } as Mov;
    const b = { kind: "mov" as const, fila: mov };
    const f = { ...formDe(b, cat), medio: null, nombre: "Verdulería Don Tito", monto: 9000 };
    const c = calcular(f, cat, "ARS", guardadoDe(b));
    expect(c.errores).toEqual({});
    expect(cambiosDe(f, c, b)[0]).toMatchObject({
      despues: {
        medio_id: null,
        mes_impacto: "2026-11",
        es_daily: true,
        descripcion: "Verdulería Don Tito",
      },
    });
  });

  it("confirmar desde el panel un pago que llegó solo: con saldo va al daily, aunque solo le cambies el nombre", () => {
    const pendiente = {
      id: "m3",
      tipo: "gasto",
      descripcion: "Pago con QR",
      fecha: "2026-12-14",
      hora: "11:29:00",
      monto: "2000.00000000",
      moneda: "ARS",
      medio_id: "mp",
      pagado_por: null,
      reparto: "mio",
      reparto_con: [],
      solo_mio: null,
      // así entra todo lo que llega solo: si es daily se decide al confirmar
      es_daily: false,
      mes_impacto: "2026-12",
      estado: "a_confirmar",
      origen: "mercado_pago",
      origen_ref: "pago:1",
      nota: null,
      operacion_id: null,
      canal: null,
      created_at: "2026-12-14T14:34:00Z",
    } as Mov;
    const confirmar = (fila: Mov) => {
      const b = { kind: "mov" as const, fila };
      const f: Form = { ...formDe(b, cat), nombre: "Verdulería", rep: "mitad", con: ["agos"] };
      const c = calcular(f, cat, "ARS", guardadoDe(b));
      return { va: c.va, cambio: cambiosDe(f, c, b)[0] };
    };
    const { va, cambio } = confirmar(pendiente);
    expect(va).toBe("Daily de diciembre");
    expect(cambio).toMatchObject({
      despues: { es_daily: true, estado: "confirmado", mes_impacto: "2026-12" },
    });
    // con tarjeta sigue yendo a los únicos
    expect(confirmar({ ...pendiente, medio_id: "visa" }).va).not.toContain("Daily");
    // y lo ya confirmado fuera del daily no se mueve por editarle el nombre
    expect(confirmar({ ...pendiente, estado: "confirmado" }).va).toBe("Únicos de diciembre");
  });

  it("MODO es el canal: se guarda con el medio real y no cambia adónde va", () => {
    const nuevo = { kind: "nuevo" as const, moneda: "ARS" as const };
    const fila = (f: Form) => {
      const x = cambiosDe(f, calcular(f, cat, "ARS"), nuevo)[0];
      return x?.tipo === "crear" ? x.fila : null;
    };
    const visa = { ...base, medio: "visa", conModo: true };
    expect(calcular(visa, cat, "ARS").va).toBe(
      calcular({ ...visa, conModo: false }, cat, "ARS").va,
    );
    expect(fila(visa)).toMatchObject({ medio_id: "visa", canal: "modo" });
    expect(fila({ ...visa, frec: "cuotas" })).toMatchObject({ canal: "modo", cantidad: 3 });
    // si pagó otra persona, es un ingreso o es en efectivo, no hay canal
    expect(fila({ ...visa, quien: "yami" })).toMatchObject({ canal: null });
    expect(fila({ ...visa, tipo: "ingreso", medio: "mp" })).toMatchObject({ canal: null });
    // un fijo también lo guarda
    expect(fila({ ...visa, frec: "mensual" })).toMatchObject({ medio_id: "visa", canal: "modo" });
    const conEfectivo = { ...cat, medios: [...cat.medios, medio("efvo", "efectivo")] };
    const ef = { ...visa, medio: "efvo" };
    expect(puedeConModo(calcular(ef, conEfectivo, "ARS"))).toBe(false);
    // el saldo de una billetera tampoco pasa por MODO: aunque quede marcado, no se guarda
    expect(fila({ ...visa, medio: "mp" })).toMatchObject({ medio_id: "mp", canal: null });
  });

  it("efectivo va a los únicos; al daily, solo si lo cargás desde Daily o ya era del daily", () => {
    const conEfectivo = { ...cat, medios: [...cat.medios, medio("efvo", "efectivo")] };
    const f = { ...base, medio: "efvo" };
    expect(calcular(f, conEfectivo, "ARS").va).toBe("Únicos de diciembre");
    expect(calcular(f, conEfectivo, "ARS").esDaily).toBe(false);
    expect(calcular(f, conEfectivo, "ARS", undefined, true).va).toBe("Daily de diciembre");
    // el saldo va al daily desde cualquier pantalla
    expect(calcular(base, conEfectivo, "ARS").esDaily).toBe(true);
  });

  it("desde Daily arranca con el saldo del banco, aunque antes haya tarjetas o una billetera", () => {
    const visa = medio("visa", "credito");
    const mp = medio("mp", "saldo");
    const santander = medio("santander", "debito");
    expect(medioDelDaily([visa, mp, santander])?.id).toBe("santander");
    expect(medioDelDaily([visa, mp])?.id).toBe("mp");
    expect(medioDelDaily([visa])).toBeUndefined();
  });

  it("un gasto se puede cargar en dólares aunque la pantalla esté en pesos", () => {
    const f = { ...base, monto: 12.5, medio: "visa" };
    const c = calcular(f, cat, "USD");
    expect(c.va).toMatch(/^Únicos de [a-z]+$/);
    expect(cambiosDe(f, c, { kind: "nuevo", moneda: "ARS" })[0]).toMatchObject({
      fila: { monto: "12.50", moneda: "USD" },
    });
  });

  it("pasar un fijo a dólares termina el de pesos y arranca otro, con su grupo y sus meses", () => {
    const fijo = {
      id: "f1",
      descripcion: "Dominio",
      tipo: "gasto",
      grupo: "impuestos",
      moneda: "ARS",
      dia_pago: 9,
      medio_id: "visa",
      pagado_por: null,
      reparto: "mio",
      reparto_con: [],
      desde: "2026-03",
      hasta: null,
      meses: [3, 12],
      canal: null,
    } as unknown as Fijo;
    const b = { kind: "fijo" as const, fila: fijo, mes: "2026-12", montos: [] };
    const f = { ...formDe(b, cat), monto: 20 };
    const cambios = cambiosDe(f, calcular(f, cat, "USD"), b);
    expect(cambios).toMatchObject([
      { tipo: "editar", tabla: "fijos", despues: { hasta: "2026-11" } },
      {
        tipo: "crear",
        tabla: "fijos",
        fila: { moneda: "USD", grupo: "impuestos", meses: [3, 12], desde: "2026-12" },
      },
      { tipo: "crear", tabla: "fijo_montos", fila: { monto: "20.00", mes: "2026-12" } },
    ]);
  });

  it("editar un pago con MODO conserva el canal, y se puede sacar", () => {
    const banco = { ...cat, medios: [...cat.medios, medio("santander", "debito")] };
    const f0 = { ...base, medio: "santander", conModo: true };
    const alta = cambiosDe(f0, calcular(f0, banco, "ARS"), { kind: "nuevo", moneda: "ARS" })[0];
    if (alta?.tipo !== "crear") throw new Error("no creó");
    const b = { kind: "mov" as const, fila: alta.fila as Mov };
    const f = formDe(b, cat);
    expect(f.conModo).toBe(true);
    const c = calcular(f, cat, "ARS");
    expect(cambiosDe(f, c, b)[0]).toMatchObject({ despues: { canal: "modo" } });
    expect(cambiosDe({ ...f, conModo: false }, c, b)[0]).toMatchObject({
      despues: { canal: null },
    });
  });

  it("editar uno que suma los pagos lo deja sumando, salvo que ahora lo pague otra persona", () => {
    const fila = {
      id: "f1",
      tipo: "gasto",
      descripcion: "Peaje",
      grupo: "clubes_servicios",
      moneda: "ARS",
      dia_pago: 9,
      medio_id: "visa",
      pagado_por: null,
      reparto: "mio",
      reparto_con: [] as string[],
      suma_pagos: true,
    } as Fijo;
    const b = { kind: "fijo" as const, fila, mes: "2026-12", montos: [] };
    const f: Form = { ...formDe(b, cat), monto: 1000 };
    const guarda = (x: Form) => cambiosDe(x, calcular(x, cat, "ARS"), b)[0];
    expect(guarda(f)).toMatchObject({ despues: { suma_pagos: true } });
    expect(guarda({ ...f, quien: "yami" })).toMatchObject({ despues: { suma_pagos: false } });
  });

  it("borrar un fijo que viene de antes le pone hasta el mes anterior", () => {
    const fijo = {
      id: "f1",
      tipo: "gasto",
      descripcion: "Spotify",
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
      meses: null,
      canal: null,
      suma_pagos: false,
      created_at: "2026-01-01T00:00:00Z",
    } as Fijo;
    const [c] = cambiosDeBorrar({ kind: "fijo", fila: fijo, mes: "2026-12", montos: [] });
    expect(c?.tipo === "editar" && c.despues).toMatchObject({ hasta: "2026-11" });
    const nuevo = { ...fijo, desde: "2026-12" };
    expect(
      cambiosDeBorrar({ kind: "fijo", fila: nuevo, mes: "2026-12", montos: [] }).map((x) => x.tipo),
    ).toEqual(["borrar"]);
  });
});

describe("solo mío", () => {
  const pastas: Form = { ...base, monto: 62000, rep: "mitad", con: ["yami"], soloMio: 2000 };

  it("de 62.000 con 2.000 míos se dividen 60.000", () => {
    const c = calcular(pastas, cat, "ARS");
    expect(c.errores).toEqual({});
    expect(valor(c, "Tu parte")).toBe("-32000.00");
    expect(valor(c, "A dividir")).toBe("60000.00");
    expect(valor(c, "yami te debe")).toBe("30000.00");
    expect(cambiosDe(pastas, c, { kind: "nuevo", moneda: "ARS" })[0]).toMatchObject({
      fila: { monto: "62000.00", solo_mio: "2000.00", reparto: "mitad" },
    });
  });

  it("no cuenta si no se divide, si es de otra persona, en cuotas o vacío", () => {
    for (const x of [
      { rep: "mio" },
      { rep: "otro" },
      { frec: "cuotas" },
      { tipo: "ingreso" },
      { soloMio: null },
      { soloMio: 0 },
    ] as Partial<Form>[])
      expect(calcular({ ...pastas, ...x }, cat, "ARS")).toMatchObject({
        soloMio: null,
        errores: {},
      });
  });

  it("al editar vuelve a aparecer, y si pasa a ser todo mío se borra", () => {
    const fila = {
      tipo: "gasto",
      descripcion: "Pastas",
      fecha: "2026-12-14",
      monto: "62000.00000000",
      moneda: "ARS",
      medio_id: "mp",
      reparto: "mitad",
      reparto_con: ["yami"],
      solo_mio: "2000.00000000",
    } as Mov;
    const f = formDe({ kind: "mov", fila }, cat);
    expect(f.soloMio).toBe(2000);
    const mio: Form = { ...f, rep: "mio", con: [] };
    expect(cambiosDe(mio, calcular(mio, cat, "ARS"), { kind: "mov", fila })[0]).toMatchObject({
      despues: { reparto: "mio", solo_mio: null },
    });
  });

  it("no puede llegar al total", () => {
    const c = calcular({ ...pastas, soloMio: 62000 }, cat, "ARS");
    expect(c.errores.soloMio).toBe("Tiene que ser menos que el total");
    expect(valor(c, "Tu parte")).toBe("-31000.00");
  });
});
