import { describe, expect, it } from "vitest";
import {
  cuentaCon,
  gastoCompartido,
  gastosDeCuotas,
  type PersonaDeCuenta,
  pagoParaSaldar,
  saldos,
} from "./cuentas";
import { planDeCuotas } from "./cuotas";
import { mesDeImpacto } from "./impacto";
import { money, toDecimalString } from "./money";
import { fraccionDe, miParte, parteDe, repartir, YO } from "./reparto";

const s = toDecimalString;
const ars = (v: string | number) => money(v, "ARS");

const AGOS: PersonaDeCuenta = { id: "agos", dailySumaACuenta: false };
const AGUSTINA: PersonaDeCuenta = { id: "agustina", dailySumaACuenta: true };
const YAMI: PersonaDeCuenta = { id: "yami", dailySumaACuenta: true };

describe("repartos", () => {
  const total = ars(20000);

  it("todo mío", () => {
    const partes = repartir(total, YO, { tipo: "mio" });
    expect(s(miParte(partes, total))).toBe("20000.00");
    // si lo pagó otra persona y es todo tuyo, se lo debés entero
    expect(s(miParte(repartir(total, "agustina", { tipo: "mio" }), total))).toBe("20000.00");
  });

  it("mitad: con quien elegís o con quien pagó", () => {
    const partes = repartir(total, YO, { tipo: "mitad", con: "agos" });
    expect(s(miParte(partes, total))).toBe("10000.00");
    expect(s(parteDe(partes, "agos", total))).toBe("10000.00");
    const pagoElla = repartir(total, "agos", { tipo: "mitad" });
    expect(pagoElla.map((p) => p.persona)).toEqual(["agos", YO]);
    expect(() => repartir(total, YO, { tipo: "mitad" })).toThrow(RangeError);
    expect(() => repartir(total, "agos", { tipo: "mitad", con: "yami" })).toThrow(RangeError);
  });

  it("todo de otro: no suma a tu gasto", () => {
    const partes = repartir(total, YO, { tipo: "otro", de: "agos" });
    expect(s(miParte(partes, total))).toBe("0.00");
    expect(s(parteDe(partes, "agos", total))).toBe("20000.00");
    expect(() => repartir(total, "agos", { tipo: "otro", de: "yami" })).toThrow(RangeError);
  });

  it("entre varios: partes iguales y quien pagó se lleva el centavo", () => {
    const regalo = ars(100000);
    const partes = repartir(regalo, "agustina", { tipo: "varios", con: ["yami"] });
    expect(partes.map((p) => [p.persona, s(p.monto)])).toEqual([
      ["agustina", "33333.34"],
      [YO, "33333.33"],
      ["yami", "33333.33"],
    ]);
    // repetidos o vos mismo en `con` no cuentan dos veces
    expect(repartir(regalo, YO, { tipo: "varios", con: ["yami", YO, "yami"] })).toHaveLength(2);
    expect(() => repartir(regalo, YO, { tipo: "varios", con: [] })).toThrow(RangeError);
  });
});

describe("lo que es solo tuyo", () => {
  const total = ars(62000);
  const soloMio = fraccionDe(ars(2000), total);

  it("se aparta antes de dividir y suma a tu parte", () => {
    const partes = repartir(total, YO, { tipo: "mitad", con: "agos", soloMio });
    expect(partes.map((p) => [p.persona, s(p.monto)])).toEqual([
      [YO, "32000.00"],
      ["agos", "30000.00"],
    ]);
  });

  it("también si pagó la otra persona o es entre varios, y siempre suman el total", () => {
    const pagoElla = repartir(total, "agos", { tipo: "mitad", soloMio });
    expect(s(miParte(pagoElla, total))).toBe("32000.00");
    const tres = repartir(ars("100.01"), YO, {
      tipo: "varios",
      con: ["agos", "yami"],
      soloMio: fraccionDe(ars("10.00"), ars("100.01")),
    });
    expect(tres.map((p) => s(p.monto))).toEqual(["40.01", "30.00", "30.00"]);
  });

  it("vale en proporción para el total en otra moneda", () => {
    const usd = money("62", "USD");
    expect(s(miParte(repartir(usd, YO, { tipo: "mitad", con: "agos", soloMio }), usd))).toBe(
      "32.00",
    );
  });

  it("tiene que ser más que cero y menos que el total", () => {
    expect(() => fraccionDe(total, total)).toThrow(RangeError);
    expect(() => fraccionDe(ars(0), total)).toThrow(RangeError);
  });
});

describe("cuentas compartidas", () => {
  it("el regalo de mamá: Agustina paga 3 cuotas y le debés 11.111,11 por mes", () => {
    const primera = mesDeImpacto("2026-10-28", { tipo: "otra_persona" });
    const plan = planDeCuotas({ total: ars(100000), cantidad: 3, primera });
    const gastos = gastosDeCuotas(plan, "agustina", { tipo: "varios", con: ["yami"] });

    expect(gastos.map((g) => g.mes)).toEqual(["2026-11", "2026-12", "2027-01"]);
    for (const g of gastos) expect(s(miParte(g.partes, g.total))).toBe("11111.11");

    const cuenta = cuentaCon(AGUSTINA, { gastos, pagos: [] }, { moneda: "ARS", hasta: "2026-12" });
    expect(cuenta.lineas.map((l) => s(l.saldo))).toEqual(["-11111.11", "-22222.22"]);
    expect(s(cuenta.saldo)).toBe("-22222.22");
    // lo que Yami le debe a Agustina no es tu cuenta
    expect(s(cuentaCon(YAMI, { gastos, pagos: [] }, { moneda: "ARS" }).saldo)).toBe("0.00");
  });

  it("Netflix que paga Agustina y cambia de monto: suma cada mes y un pago lo baja", () => {
    const netflix = (mes: string, total: number) =>
      gastoCompartido({ mes, pagadoPor: "agustina", total: ars(total), reparto: { tipo: "mio" } });
    const gastos = [netflix("2026-11", 8990), netflix("2026-12", 10490)];
    // pagaste algo para ella: te lo debe y se descuenta
    gastos.push(
      gastoCompartido({
        mes: "2026-12",
        pagadoPor: YO,
        total: ars(6000),
        reparto: { tipo: "otro", de: "agustina" },
      }),
    );
    const pagos = [{ fecha: "2026-12-02", de: YO, a: "agustina", monto: ars(8990) }];
    const cuenta = cuentaCon(AGUSTINA, { gastos, pagos }, { moneda: "ARS" });
    expect(cuenta.lineas.map((l) => s(l.efecto))).toEqual([
      "-8990.00",
      "-10490.00",
      "6000.00",
      "8990.00",
    ]);
    expect(s(cuenta.saldo)).toBe("-4490.00");
    const saldar = pagoParaSaldar(cuenta);
    expect(saldar?.de).toBe(YO);
    expect(saldar?.a).toBe("agustina");
    expect(saldar && s(saldar.monto)).toBe("4490.00");
  });

  it("el daily de Agos no genera deuda, pero tu parte sí cuenta en tu gasto", () => {
    const fiambreria = gastoCompartido({
      mes: "2026-12",
      pagadoPor: YO,
      total: ars(20000),
      reparto: { tipo: "mitad", con: "agos" },
      esDaily: true,
    });
    expect(s(miParte(fiambreria.partes, fiambreria.total))).toBe("10000.00");
    const cuenta = cuentaCon(AGOS, { gastos: [fiambreria], pagos: [] }, { moneda: "ARS" });
    expect(cuenta.lineas).toHaveLength(0);
    expect(s(cuenta.saldo)).toBe("0.00");
    expect(pagoParaSaldar(cuenta)).toBeNull();
    // con alguien que sí suma el daily, genera deuda
    const conAgustina = {
      ...fiambreria,
      partes: repartir(ars(20000), YO, { tipo: "mitad", con: "agustina" }),
    };
    expect(
      s(cuentaCon(AGUSTINA, { gastos: [conAgustina], pagos: [] }, { moneda: "ARS" }).saldo),
    ).toBe("10000.00");
  });

  it("vuelo y hotel en cuotas con Agos se equiparan", () => {
    const visa = { tipo: "credito", cierre: 24 } as const;
    const vuelo = planDeCuotas({
      total: ars(710400),
      cantidad: 6,
      primera: mesDeImpacto("2026-10-03", visa),
    });
    const hotel = planDeCuotas({ total: ars(600000), cantidad: 6, primera: "2026-11" });
    const gastos = [
      ...gastosDeCuotas(vuelo, YO, { tipo: "mitad", con: "agos" }),
      ...gastosDeCuotas(hotel, "agos", { tipo: "mitad" }),
    ];
    const pagos = [{ fecha: "2026-12-10", de: "agos", a: YO, monto: ars(9200) }];
    const dic = cuentaCon(AGOS, { gastos, pagos }, { moneda: "ARS", hasta: "2026-12" });
    // por mes: te debe 59.200 del vuelo, le debés 50.000 del hotel → 9.200; dos meses y un pago
    expect(s(dic.saldo)).toBe("9200.00");
    const todo = saldos([AGOS, AGUSTINA], { gastos, pagos }, { moneda: "ARS" });
    expect(s(todo.get("agos") ?? ars(0))).toBe("46000.00");
    expect(s(todo.get("agustina") ?? ars(0))).toBe("0.00");
  });

  it("te pasó plata: baja lo que te debe", () => {
    const g = gastoCompartido({
      mes: "2026-12",
      pagadoPor: YO,
      total: ars(30000),
      reparto: { tipo: "varios", con: ["agustina", "yami"] },
    });
    const pagos = [{ fecha: "2026-12-15", de: "yami", a: YO, monto: ars(4000) }];
    expect(s(cuentaCon(YAMI, { gastos: [g], pagos }, { moneda: "ARS" }).saldo)).toBe("6000.00");
  });

  it("no mezcla monedas", () => {
    const g = gastoCompartido({
      mes: "2026-12",
      pagadoPor: YO,
      total: money(10, "USD"),
      reparto: { tipo: "otro", de: "yami" },
    });
    expect(() => cuentaCon(YAMI, { gastos: [g], pagos: [] }, { moneda: "ARS" })).toThrow(TypeError);
  });
});
