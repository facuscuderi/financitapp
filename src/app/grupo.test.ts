import { describe, expect, it } from "vitest";
import type { DatosDelGrupo, Fila } from "../data";
import { cuentaDelGrupo } from "../data/grupoCuenta";
import { type Money, money, toDecimalString } from "../domain";
import {
  actosDe,
  type GrupoCon,
  gruposCon,
  historialPorMes,
  ladosDe,
  mesViejo,
  quePagaron,
  quienDebe,
  sumanDesde,
  textoDeFalla,
} from "./grupo";

const g: GrupoCon = {
  id: "g",
  desde: "2026-12",
  yo: "yo",
  tuNombre: "Vera",
  otro: "ella",
  persona: "p",
  nombre: "Nico",
};
type Gasto = Fila<"gastos_de_grupo">;
/** Un gasto a medias: por defecto lo pagaste vos y va al Daily. */
const gasto = (id: string, total: string, x: Partial<Gasto> = {}): Gasto => ({
  id,
  grupo_id: "g",
  descripcion: id,
  fecha: "2026-12-14",
  hora: null,
  total,
  moneda: "ARS",
  pagado_por: "yo",
  mes: "2026-12",
  es_daily: true,
  cantidad: 1,
  saldado_hasta: null,
  version: 1,
  borrado_at: null,
  created_at: "2026-12-14T10:00:00Z",
  ...x,
});
const viejo = (id: string, fecha: string, x: Partial<Fila<"historial_de_grupo">>) =>
  ({
    id,
    grupo_id: "g",
    fuente: "splitwise",
    ref: id,
    orden: 0,
    es_pago: false,
    fecha,
    descripcion: id,
    categoria: null,
    total: "1000",
    moneda: "ARS",
    pagado_por: "yo",
    debe: "ella",
    deuda: "500",
    created_at: "",
    ...x,
  }) as Fila<"historial_de_grupo">;
const datos = (
  gastos: Gasto[],
  historial: Fila<"historial_de_grupo">[] = [],
  pagos: Partial<Fila<"pagos_de_grupo">>[] = [],
): DatosDelGrupo => ({
  grupo: { id: "g", desde: "2026-12" },
  gastos,
  partes: gastos.flatMap((x) =>
    ["yo", "ella"].map((m) => ({
      gasto_id: x.id,
      miembro_id: m,
      grupo_id: "g",
      monto: String(Number(x.total) / 2),
      solo: null,
    })),
  ),
  pagos: pagos as Fila<"pagos_de_grupo">[],
  historial,
});
const n = (m: Money) => toDecimalString(m);

describe("quién es quién", () => {
  const tablas = {
    grupos: [{ id: "g", nombre: "Casa", creado_por: "u1", desde: "2026-12", created_at: "" }],
    miembros: [
      { id: "yo", grupo_id: "g", usuario_id: "u1", nombre: "Vera", created_at: "" },
      { id: "ella", grupo_id: "g", usuario_id: "u2", nombre: "Nicolás", created_at: "" },
    ],
    fichas: [{ miembro_id: "ella", persona_id: "p" }],
    personas: [{ id: "p", nombre: "Nico" }],
  };
  it("la otra persona va con el nombre que le pusiste", () => {
    expect(gruposCon(tablas, "u1")).toEqual([g]);
  });
  it("sin sesión, sin ficha o en el grupo de otros, nada", () => {
    expect(gruposCon(tablas, null)).toEqual([]);
    expect(gruposCon(tablas, "u3")).toEqual([]);
    expect(gruposCon({ ...tablas, fichas: [] }, "u1")).toEqual([]);
  });
  it("el saldo en palabras", () => {
    expect(["5", "-5", "0"].map((x) => quienDebe(money(x, "ARS"), "Nico"))).toEqual([
      "Nico te debe",
      "Vos le debés a Nico",
      "Con Nico están a mano",
    ]);
  });
});

describe("un mes del grupo", () => {
  const d = datos(
    [
      gasto("pastas", "100000"),
      gasto("cena", "80000", { pagado_por: "ella", es_daily: false }),
      gasto("heladera", "600000", { es_daily: false, cantidad: 6 }),
      gasto("sillón", "120000", { es_daily: false, cantidad: 3, saldado_hasta: "2026-12" }),
    ],
    [viejo("mudanza", "2026-11-10", {})],
    [
      {
        id: "pago",
        grupo_id: "g",
        de: "ella",
        a: "yo",
        monto: "7000",
        moneda: "ARS",
        fecha: "2026-12-20",
        borrado_at: null,
      },
    ],
  );
  const c = cuentaDelGrupo(d, "yo", "2026-12", "ARS");
  const lados = ladosDe(c, g, "2026-12");

  it("Daily por un lado; lo que venía, los pagos, las cuotas y los únicos por el otro", () => {
    expect(lados.daily.map((f) => [f.tag, f.desc, f.pago, n(f.parte)])).toEqual([
      ["14 dic", "pastas", "Vos", "50000.00"],
    ]);
    expect(lados.delMes.map((f) => [f.tag, f.desc, f.pago, n(f.parte)])).toEqual([
      ["1 dic", "Venía de noviembre", "", "500.00"],
      ["Pago", "Nico te pagó", "Nico", "-7000.00"],
      ["1/6", "heladera", "Vos", "50000.00"],
      ["1/3", "sillón", "Vos", "0.00"],
      ["Único", "cena", "Nico", "-40000.00"],
    ]);
  });
  it("los dos lados suman el saldo, y una cuota saldada dice cuánto hubiera movido", () => {
    expect(c.daily.efecto.amount + lados.sumaDelMes.amount).toBe(c.saldo.amount);
    const sillon = lados.delMes.find((f) => f.desc === "sillón");
    expect(sillon?.saldada && n(sillon.saldada)).toBe("20000.00");
  });
  it("cuánto pagó cada uno, y nada si no pagó nadie", () => {
    const x = quePagaron(c.daily, g);
    expect(x && [n(x.yo), n(x.otro)]).toEqual(["100000.00", "0.00"]);
    expect(quePagaron(cuentaDelGrupo(datos([]), "yo", "2026-12", "ARS").daily, g)).toBeNull();
  });
  it("desde cuándo suman las cuotas, solo si en el mes no hay otra cosa", () => {
    const solo = datos([
      gasto("sillón", "120000", { es_daily: false, cantidad: 3, saldado_hasta: "2026-12" }),
    ]);
    expect(sumanDesde(cuentaDelGrupo(solo, "yo", "2026-12", "ARS").lineas)).toBe("2027-01");
    expect(sumanDesde(c.lineas)).toBeNull();
  });
});

describe("lo de antes del grupo", () => {
  const d = datos(
    [],
    [
      viejo("mudanza", "2026-09-10", { total: "200000", deuda: "100000" }),
      viejo("super", "2026-11-05", {
        total: "90000",
        deuda: "45000",
        pagado_por: "ella",
        debe: "yo",
      }),
      viejo("pago", "2026-11-20", {
        total: "30000",
        deuda: "30000",
        pagado_por: "ella",
        debe: "yo",
        es_pago: true,
      }),
      viejo("hotel", "2026-11-08", { total: "100", deuda: "50", moneda: "USD" }),
    ],
  );
  it("un renglón por mes, también los que no tuvieron nada, hasta el mes anterior al arranque", () => {
    expect(
      historialPorMes(d, g, "ARS").map((m) => [
        m.mes,
        n(m.yo),
        n(m.otro),
        m.pasaron && n(m.pasaron),
        n(m.saldo),
      ]),
    ).toEqual([
      ["Noviembre", "0.00", "90000.00", "30000.00", "25000.00"],
      ["Octubre", "0.00", "0.00", null, "100000.00"],
      ["Septiembre", "200000.00", "0.00", null, "100000.00"],
    ]);
  });
  it("un mes trae las dos monedas, lo último primero, y el saldo de cada una", () => {
    const m = mesViejo(d, g, "2026-11", "ARS");
    expect(m.filas.map((f) => [f.desc, n(f.parte), f.parte.currency])).toEqual([
      ["Nico te pagó", "-30000.00", "ARS"],
      ["hotel", "50.00", "USD"],
      ["super", "-45000.00", "ARS"],
      ["Venía de octubre", "100000.00", "ARS"],
    ]);
    expect([n(m.saldo), n(m.enOtra)]).toEqual(["25000.00", "50.00"]);
  });
});

describe("la actividad", () => {
  const ahora = new Date(2026, 11, 20, 12, 0);
  const acto = (id: string, que: string, x: object = {}) =>
    ({
      id,
      grupo_id: "g",
      miembro_id: "ella",
      que,
      gasto_id: "pastas",
      pago_id: null,
      antes: null,
      despues: null,
      created_at: new Date(2026, 11, 19, 17, 5).toISOString(),
      ...x,
    }) as unknown as Fila<"actividad_de_grupo">;
  const foto = (x: object = {}) => ({
    descripcion: "Pastas",
    total: "100",
    moneda: "ARS",
    fecha: "2026-12-14",
    ...x,
  });
  const frase = (a: Fila<"actividad_de_grupo">) =>
    actosDe([a], g, ahora)[0]
      ?.frase.map((x) => (typeof x === "string" ? x : n(x)))
      .join("");

  it("dice quién hizo qué", () => {
    expect(frase(acto("1", "creo", { miembro_id: "yo", gasto_id: null }))).toBe("Armaste el grupo");
    expect(frase(acto("1", "cargo", { despues: foto() }))).toBe("Nico cargó Pastas, de 100.00");
    expect(frase(acto("1", "cambio", { antes: foto(), despues: foto({ total: "120" }) }))).toBe(
      "Nico cambió el total de Pastas, de 100.00 a 120.00",
    );
    expect(
      frase(acto("1", "cambio", { antes: foto(), despues: foto({ fecha: "2026-12-15" }) })),
    ).toBe("Nico cambió la fecha de Pastas");
    const pago = { gasto_id: null, pago_id: "x" };
    const plata = { monto: "50", moneda: "ARS", de: "ella" };
    expect(frase(acto("1", "cargo", { ...pago, despues: plata }))).toBe(
      "Nico anotó que te pagó 50.00",
    );
    expect(frase(acto("1", "cargo", { ...pago, miembro_id: "yo", despues: plata }))).toBe(
      "Anotaste que Nico te pagó 50.00",
    );
  });
  it("se recupera solo lo borrado hace menos de 7 días que sigue borrado", () => {
    const borro = acto("1", "borro", { antes: foto() });
    expect(actosDe([borro], g, ahora)[0]?.recuperar).toEqual({
      que: "gasto",
      id: "pastas",
      nombre: "Pastas",
    });
    expect(actosDe([acto("2", "restauro"), borro], g, ahora)[1]?.recuperar).toBeNull();
    expect(actosDe([borro], g, new Date(2026, 11, 27, 12, 0))[0]?.recuperar).toBeNull();
  });
});

it("cada error de la base tiene su texto, y sin nombre se entiende igual", () => {
  expect(textoDeFalla("version", "Nico")).toMatch(/^Nico lo cambió/);
  expect(textoDeFalla("version", "")).toMatch(/^La otra persona lo cambió/);
  expect(textoDeFalla("antes_del_arranque", "Nico", "2026-12")).toContain("diciembre de 2026");
});
