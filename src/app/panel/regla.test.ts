import { describe, expect, it } from "vitest";
import type { Cambio, Fila } from "../../data";
import { toDecimalString } from "../../domain";
import {
  alternarFijo,
  borrarRegla,
  cambiosDeEdicion,
  cambiosDeNueva,
  conPago,
  type DatosDeReglas,
  erroresDe,
  type FormRegla,
  fijosParaElegir,
  formDeRegla,
  gruposDeReglas,
  pagosSinRegla,
  queHace,
  resumenDe,
  textoFijos,
} from "./regla";

const HOY = "2026-12-14";
const AHORA = new Date("2026-12-14T20:00:00Z");

const fijo = (id: string, x: Partial<Fila<"fijos">> = {}) =>
  ({
    id,
    descripcion: id,
    tipo: "gasto",
    grupo: "servicios_casa",
    moneda: "ARS",
    pagado_por: null,
    desde: "2026-01",
    hasta: null,
    meses: null,
    ...x,
  }) as Fila<"fijos">;
const monto = (fijo_id: string, mes: string, m: string, solo_ese_mes = false) =>
  ({ id: `${fijo_id}-${mes}`, fijo_id, mes, monto: m, solo_ese_mes }) as Fila<"fijo_montos">;
const regla = (id: string, clave: string, x: Partial<Fila<"mp_reglas">> = {}) =>
  ({
    id,
    clave,
    nombre: null,
    fijo_id: null,
    actualiza_monto: true,
    ignorar: false,
    ...x,
  }) as Fila<"mp_reglas">;
const pago = (id: string, clave: string, x: Partial<Fila<"pagos_mp">> = {}) =>
  ({
    id,
    clave,
    fecha: HOY,
    monto: "40700.00000000",
    moneda: "ARS",
    resultado: "a_confirmar",
    fijo_id: null,
    mes: null,
    created_at: "2026-12-14T12:00:00Z",
    ...x,
  }) as Fila<"pagos_mp">;
const mov = (origen_ref: string, descripcion: string, x: Partial<Fila<"movimientos">> = {}) =>
  ({
    id: `m-${origen_ref}`,
    origen_ref,
    descripcion,
    estado: "a_confirmar",
    ...x,
  }) as Fila<"movimientos">;

const CUENTA = "cuenta:0000000000000000000001";
const datos = (x: Partial<DatosDeReglas> = {}): DatosDeReglas => ({
  reglas: [],
  pagos: [pago("pago:1", "nombre:edenor")],
  movimientos: [mov("pago:1", "Edenor")],
  planes: [],
  fijos: [
    fijo("Edenor"),
    fijo("Alquiler", { grupo: "alquiler_expensas" }),
    fijo("Expensas", { grupo: "alquiler_expensas" }),
  ],
  montos: [
    monto("Edenor", "2026-10", "38400.00000000"),
    monto("Alquiler", "2026-10", "720000.00000000"),
    monto("Expensas", "2026-10", "148000.00000000"),
  ],
  ...x,
});
const form = (x: Partial<FormRegla> = {}): FormRegla => ({ ...formDeRegla(null), ...x });
/** «editar movimientos {descripcion}», sin las filas enteras. */
const corto = (cs: Cambio[]) =>
  cs.map((c) => {
    if (c.tipo !== "editar") {
      const { id: _, created_at: __, ...fila } = c.fila as Record<string, unknown>;
      return [c.tipo, c.tabla, c.tipo === "borrar" ? (c.fila as { id: string }).id : fila];
    }
    const a = c.antes as Record<string, unknown>;
    return [
      c.tipo,
      c.tabla,
      Object.fromEntries(Object.entries(c.despues).filter(([k, v]) => a[k] !== v)),
    ];
  });
const textos = (f: FormRegla, d: DatosDeReglas) =>
  resumenDe(f, pagosSinRegla(d).find((p) => p.id === f.pago) ?? null, d, HOY).map((l) => [
    l.label,
    typeof l.value === "string" ? l.value : toDecimalString(l.value),
  ]);

describe("las reglas, una por destinatario", () => {
  it("una cuenta que cobra dos fijos es una sola, y su CBU no aparece", () => {
    const d = datos({
      reglas: [
        regla("r1", CUENTA, { fijo_id: "Alquiler" }),
        regla("r2", CUENTA, { fijo_id: "Expensas" }),
      ],
      pagos: [
        pago("salida:1", CUENTA, { fecha: "2026-12-01", resultado: "fijo" }),
        pago("salida:2", CUENTA, { fecha: "2026-12-10", resultado: "fijo" }),
      ],
    });
    const [g, ...mas] = gruposDeReglas(d);
    expect(mas).toEqual([]);
    expect(g).toMatchObject({
      titulo: "Alquiler y Expensas",
      quien: "Cuenta bancaria",
      tipo: "fijo",
    });
    expect(g?.ultimo?.id).toBe("salida:2");
    expect(`${g?.titulo} ${g?.quien} ${g?.nombre}`).not.toContain("0000");
  });

  it("cada tipo dice qué se hace con el pago", () => {
    const d = datos({
      reglas: [
        regla("1", "nombre:edenor", { fijo_id: "Edenor" }),
        regla("2", "usuario:200", { fijo_id: "Expensas", actualiza_monto: false }),
        regla("3", CUENTA, { nombre: "Clases de inglés" }),
        regla("4", "nombre:arca", { ignorar: true }),
        regla("5", "nombre:gimnasio", { fijo_id: "Gimnasio" }),
      ],
      fijos: [...datos().fijos, fijo("Gimnasio", { hasta: "2026-10" })],
    });
    expect(gruposDeReglas(d).map((g) => [g.titulo, g.quien, queHace(g, HOY)])).toEqual([
      ["Edenor", "Edenor", "Actualiza el importe del fijo"],
      ["Expensas", "Usuario de Mercado Pago", "Va al fijo sin cambiar el importe"],
      ["Clases de inglés", "Cuenta bancaria", "Va a Confirmaciones con este nombre"],
      ["Arca", "Arca", "No se anota"],
      ["Gimnasio", "Gimnasio", "Va a Confirmaciones, el fijo terminó"],
    ]);
  });
});

describe("los pagos sin regla", () => {
  it("uno por destinatario: el que falta confirmar o el último, sin los que ya tienen regla", () => {
    const d = datos({
      reglas: [
        regla("r", "nombre:arca", { ignorar: true }),
        regla("x", "usuario:7", { fijo_id: "Expensas" }),
      ],
      pagos: [
        pago("pago:1", "nombre:edenor", { fecha: "2026-12-12" }),
        pago("pago:2", "nombre:edenor", { fecha: "2026-12-13" }),
        pago("pago:3", "nombre:arca"),
        pago("pago:4", "cuenta:desconocida"),
        pago("pago:5", CUENTA, { fecha: "2026-12-11" }),
        // fue a Expensas por el usuario, aunque la clave que quedó es la del nombre
        pago("pago:6", "nombre:administracion", { resultado: "fijo", fijo_id: "Expensas" }),
        pago("pago:7", "nombre:kiosco lavalle"),
      ],
      movimientos: [
        mov("pago:1", "Edenor"),
        mov("pago:2", "Edenor", { estado: "confirmado" }),
        mov("pago:5", "Plomero (3 cuotas)", { estado: "confirmado" }),
      ],
    });
    expect(pagosSinRegla(d).map((p) => [p.id, p.nombre, !!p.pendiente, p.confirmado])).toEqual([
      ["pago:7", "Kiosco lavalle", false, false],
      ["pago:1", "Edenor", true, false],
      ["pago:5", "Plomero", false, true],
    ]);
  });
});

describe("el formulario", () => {
  it("el fijo que se llama como el pago viene elegido, y se va si cambiás de pago", () => {
    const d = datos({
      pagos: [pago("pago:1", "nombre:edenor"), pago("pago:2", "nombre:kiosco")],
      movimientos: [mov("pago:1", "Edenor"), mov("pago:2", "Kiosco")],
    });
    const f = conPago(form(), "pago:1", d, HOY);
    expect(f.fijos).toEqual(["Edenor"]);
    expect(conPago(f, "pago:2", d, HOY).fijos).toEqual([]);
    // el que elegiste vos queda
    expect(conPago(alternarFijo(f, "Expensas"), "pago:2", d, HOY).fijos).toEqual([
      "Edenor",
      "Expensas",
    ]);
  });

  it("ofrece los fijos de gasto que pagás vos, siguen y están en la moneda del pago", () => {
    const d = datos({
      fijos: [
        fijo("Edenor"),
        fijo("Sueldo", { tipo: "ingreso" }),
        fijo("Netflix", { pagado_por: "agus" }),
        fijo("Viejo", { hasta: "2026-11" }),
        fijo("Dominio", { moneda: "USD" }),
      ],
    });
    const ids = (moneda: string | null, elegidos: string[] = []) =>
      fijosParaElegir(d, moneda, HOY, elegidos).map((x) => x.fijo.id);
    expect(ids("ARS")).toEqual(["Edenor"]);
    expect(ids("USD")).toEqual(["Dominio"]);
    expect(ids("ARS", ["Viejo"])).toEqual(["Edenor", "Viejo"]);
  });

  it("pide lo que falta", () => {
    expect(erroresDe(form(), true)).toEqual({
      pago: "Elegí a quién le pagás",
      fijo: "Elegí a qué fijo va",
    });
    expect(erroresDe(form({ tipo: "nombre", nombre: "  " }), false)).toEqual({
      nombre: "Poné un concepto",
    });
    expect(erroresDe(form({ tipo: "nada" }), false)).toEqual({});
    expect(textoFijos(form(), datos())).toBe("Elegí a qué fijo va");
  });
});

describe("una regla nueva", () => {
  const f = form({ pago: "pago:1", fijos: ["Edenor"] });
  const guardar = (x: FormRegla, d: DatosDeReglas) => {
    const p = pagosSinRegla(d).find((y) => y.id === x.pago);
    if (!p) throw new Error("sin pago");
    return corto(cambiosDeNueva(x, p, d, AHORA));
  };
  const nueva = {
    clave: "nombre:edenor",
    nombre: null,
    fijo_id: "Edenor",
    actualiza_monto: true,
    ignorar: false,
  };

  it("a un fijo: pone el importe del mes, anota el pago y lo saca de Confirmaciones", () => {
    expect(textos(f, datos())).toEqual([
      ["El pago de hoy", "Sale de Confirmaciones y va a Edenor"],
      ["Edenor en diciembre", "-40700.00"],
      ["Los que vienen", "Actualizan el importe del fijo"],
      ["Otro en el mes, o de importe muy distinto", "Va a Confirmaciones"],
    ]);
    expect(guardar(f, datos())).toEqual([
      ["crear", "mp_reglas", nueva],
      [
        "crear",
        "fijo_montos",
        { fijo_id: "Edenor", mes: "2026-12", monto: "40700.00000000", solo_ese_mes: false },
      ],
      ["editar", "pagos_mp", { resultado: "fijo", fijo_id: "Edenor", mes: "2026-12" }],
      ["borrar", "movimientos", "m-pago:1"],
    ]);
  });

  it("corrige el importe si el fijo ya tenía uno ese mes, y del 25 en adelante va al mes que viene", () => {
    const d = datos({ montos: [monto("Edenor", "2026-12", "39000.00000000")] });
    expect(guardar(f, d)[1]).toEqual(["editar", "fijo_montos", { monto: "40700.00000000" }]);
    const tarde = datos({ pagos: [pago("pago:1", "nombre:edenor", { fecha: "2026-11-28" })] });
    expect(guardar(f, tarde)[1]?.[2]).toMatchObject({ mes: "2026-12" });
    expect(guardar(f, tarde)[2]?.[2]).toMatchObject({ mes: "2026-12" });
  });

  it("sin actualizar, el importe del fijo no se toca", () => {
    const x = { ...f, actualiza: false };
    expect(guardar(x, datos()).map((c) => c[1])).toEqual(["mp_reglas", "pagos_mp", "movimientos"]);
    expect(textos(x, datos()).at(-1)).toEqual([
      "Los que vienen",
      "Van al fijo sin cambiar el importe",
    ]);
  });

  it("un segundo pago del mes no pisa al primero: queda en Confirmaciones", () => {
    const d = datos({
      pagos: [
        pago("pago:1", "nombre:edenor"),
        pago("salida:9", CUENTA, { resultado: "fijo", fijo_id: "Edenor", mes: "2026-12" }),
      ],
    });
    expect(textos(f, d)[0]?.[1]).toBe("Queda en Confirmaciones, ya hay otro de Edenor");
    expect(guardar(f, d)).toEqual([["crear", "mp_reglas", nueva]]);
  });

  describe("a un fijo que suma los pagos del mes", () => {
    const x = { ...f, fijos: ["Peaje"] };
    const cobro = (id: string, fecha: string, m: string) =>
      pago(id, "nombre:ausol", { fecha, monto: m });
    const deEnero = { mes_impacto: "2027-01" };
    const d = datos({
      fijos: [fijo("Peaje", { grupo: "clubes_servicios", suma_pagos: true })],
      montos: [monto("Peaje", "2026-12", "56291.00"), monto("Peaje", "2027-01", "12400.00")],
      pagos: [
        cobro("pago:1", HOY, "8700.00"),
        // ya hay otro que fue a Peaje ese mes: no lo frena
        pago("mail:0", "nombre:aubasa", { resultado: "fijo", fijo_id: "Peaje", mes: "2027-01" }),
      ],
      movimientos: [mov("pago:1", "Ausol", deEnero)],
    });

    it("suma a lo que lleva el mes en que vence la tarjeta", () => {
      expect(textos(x, d)).toEqual([
        ["El pago de hoy", "Sale de Confirmaciones y se suma a Peaje"],
        ["Peaje en enero", "-21100.00"],
        ["Los que vienen", "Se suman al importe del fijo"],
      ]);
      expect(guardar(x, d).slice(1)).toEqual([
        ["editar", "fijo_montos", { monto: "21100.00" }],
        ["editar", "pagos_mp", { resultado: "fijo", fijo_id: "Peaje", mes: "2027-01" }],
        ["borrar", "movimientos", "m-pago:1"],
      ]);
    });

    it("si hay varios esperando los suma todos, cada uno en su mes", () => {
      const varios = {
        ...d,
        pagos: [cobro("pago:3", HOY, "100.50"), cobro("pago:2", "2026-12-13", "2000"), ...d.pagos],
        movimientos: [
          ...d.movimientos,
          mov("pago:2", "Ausol", deEnero),
          mov("pago:3", "Ausol", { mes_impacto: "2027-02" }),
        ],
      };
      const elegido = { ...x, pago: pagosSinRegla(varios)[0]?.id ?? null };
      expect(textos(elegido, varios)).toEqual([
        ["Los 3 pagos que llegaron", "Salen de Confirmaciones y se suman a Peaje"],
        ["Peaje en enero", "-23100.00"],
        ["Peaje en febrero", "-100.50"],
        ["Los que vienen", "Se suman al importe del fijo"],
      ]);
      const cambios = guardar(elegido, varios);
      expect(cambios.filter((c) => c[1] === "fijo_montos")).toEqual([
        ["editar", "fijo_montos", { monto: "23100.00" }],
        [
          "crear",
          "fijo_montos",
          { fijo_id: "Peaje", mes: "2027-02", monto: "100.50", solo_ese_mes: false },
        ],
      ]);
      expect(cambios.filter((c) => c[1] === "pagos_mp")).toHaveLength(3);
      expect(cambios.filter((c) => c[1] === "movimientos")).toHaveLength(3);
    });

    it("sin actualizar el importe, no suma; y la tabla dice lo que hace", () => {
      expect(guardar({ ...x, actualiza: false }, d).map((c) => c[1])).toEqual([
        "mp_reglas",
        "pagos_mp",
        "movimientos",
      ]);
      const [g] = gruposDeReglas({
        ...d,
        reglas: [regla("r", "nombre:ausol", { fijo_id: "Peaje" })],
      });
      expect(g && queHace(g, HOY)).toBe("Suma al importe del fijo");
    });
  });

  it("con dos fijos va al de importe más parecido", () => {
    const d = datos({
      pagos: [pago("pago:1", CUENTA, { monto: "150000.00000000" })],
      movimientos: [mov("pago:1", "Transferencia a otro banco")],
    });
    const x = { ...f, fijos: ["Alquiler", "Expensas"] };
    expect(textos(x, d)).toEqual([
      ["El pago de hoy", "Sale de Confirmaciones y va a Expensas"],
      ["Expensas en diciembre", "-150000.00"],
      ["Los que vienen", "Van al de importe más parecido y lo actualizan"],
      ["Otro en el mes, o de importe muy distinto", "Va a Confirmaciones"],
    ]);
    expect(guardar(x, d).filter((c) => c[1] === "mp_reglas")).toHaveLength(2);
  });

  it("solo el nombre: cambia el que está en Confirmaciones, sin perder las cuotas", () => {
    const d = datos({ movimientos: [mov("pago:1", "Edenor (3 cuotas)")] });
    const x = { ...f, tipo: "nombre" as const, nombre: " Luz " };
    expect(guardar(x, d)).toEqual([
      ["crear", "mp_reglas", { ...nueva, nombre: "Luz", fijo_id: null }],
      ["editar", "movimientos", { descripcion: "Luz (3 cuotas)" }],
    ]);
  });

  it("no se anota: sale de Confirmaciones y queda como ignorado, con su nombre", () => {
    expect(guardar({ ...f, tipo: "nada" }, datos())).toEqual([
      ["crear", "mp_reglas", { ...nueva, nombre: "Edenor", fijo_id: null, ignorar: true }],
      ["editar", "pagos_mp", { resultado: "ignorado" }],
      ["borrar", "movimientos", "m-pago:1"],
    ]);
  });

  it("si ya lo habías confirmado, solo se guarda la regla", () => {
    const d = datos({ movimientos: [mov("pago:1", "Edenor", { estado: "confirmado" })] });
    expect(guardar(f, d)).toEqual([["crear", "mp_reglas", nueva]]);
    expect(textos(f, d)[0]).toEqual(["El pago de hoy", "Queda como lo confirmaste"]);
    expect(textos(f, d)).toHaveLength(3);
    const descartado = datos({ movimientos: [] });
    expect(textos(f, descartado)[0]?.[1]).toBe("Queda como está");
  });
});

describe("editar una regla", () => {
  const d = datos({
    reglas: [
      regla("r1", CUENTA, { fijo_id: "Alquiler" }),
      regla("r2", CUENTA, { fijo_id: "Expensas", actualiza_monto: false }),
    ],
  });
  const [g] = gruposDeReglas(d);
  if (!g) throw new Error("sin regla");
  const f = formDeRegla(g);

  it("sin tocar nada no cambia nada, tampoco si cada fijo hace lo suyo", () => {
    expect(cambiosDeEdicion(f, g)).toEqual([]);
  });

  it("la casilla vale para todos sus fijos", () => {
    expect(corto(cambiosDeEdicion({ ...f, actualiza: false }, g))).toEqual([
      ["editar", "mp_reglas", { actualiza_monto: false }],
    ]);
  });

  it("cambiar un fijo por otro agrega antes de borrar", () => {
    const x = alternarFijo(alternarFijo(f, "Expensas"), "Edenor");
    expect(corto(cambiosDeEdicion(x, g, AHORA))).toEqual([
      [
        "crear",
        "mp_reglas",
        { clave: CUENTA, nombre: null, fijo_id: "Edenor", actualiza_monto: true, ignorar: false },
      ],
      ["borrar", "mp_reglas", "r2"],
    ]);
  });

  it("pasar a «No se anota» deja una sola fila con el nombre que se leía", () => {
    expect(corto(cambiosDeEdicion({ ...f, tipo: "nada" }, g, AHORA))).toEqual([
      [
        "crear",
        "mp_reglas",
        {
          clave: CUENTA,
          nombre: "Alquiler y Expensas",
          fijo_id: null,
          actualiza_monto: true,
          ignorar: true,
        },
      ],
      ["borrar", "mp_reglas", "r1"],
      ["borrar", "mp_reglas", "r2"],
    ]);
  });

  it("entre nombre y «No se anota» es la misma fila", () => {
    const [n] = gruposDeReglas(datos({ reglas: [regla("r", CUENTA, { nombre: "Inglés" })] }));
    if (!n) throw new Error("sin regla");
    expect(corto(cambiosDeEdicion({ ...formDeRegla(n), tipo: "nada" }, n))).toEqual([
      ["editar", "mp_reglas", { ignorar: true }],
    ]);
  });

  it("borrar se lleva todas sus filas", () => {
    expect(corto(borrarRegla(g))).toEqual([
      ["borrar", "mp_reglas", "r1"],
      ["borrar", "mp_reglas", "r2"],
    ]);
  });
});
