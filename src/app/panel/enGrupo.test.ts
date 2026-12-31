import { describe, expect, it } from "vitest";
import type { DatosDelGrupo, Fila } from "../../data";
import { toDecimalString } from "../../domain";
import { cambioDe, type Dolar } from "../cambio";
import type { GastoAbierto } from "../gastoAbierto";
import type { GrupoCon } from "../grupo";
import {
  aDondeVa,
  aMediasEnGrupo,
  calcularEnGrupo,
  destinoDe,
  formDeGasto,
  juntar,
  mesesParaElegir,
  parecidoA,
} from "./enGrupo";
import {
  type Catalogo,
  calcular,
  type Form,
  formDe,
  type Linea,
  type Medio,
  VOS,
} from "./formulario";

const g: GrupoCon = {
  id: "g",
  desde: "2026-12",
  yo: "yo",
  tuNombre: "Vera",
  otro: "el",
  persona: "nico",
  nombre: "Nico",
};
const medio = (id: string, tipo: string): Medio => ({
  id,
  nombre: id,
  tipo,
  banco: null,
  dia_cierre: tipo === "credito" ? 24 : null,
  cierre_ultimo: null,
  dia_vencimiento: tipo === "credito" ? 5 : null,
  orden: 0,
  borrado_at: null,
  cuenta_id: null,
  created_at: "",
});
const cat = {
  personas: [
    { id: "nico", nombre: "Nico" },
    { id: "yami", nombre: "Yami" },
  ],
  medios: [medio("saldo", "debito"), medio("visa", "credito")],
  cierres: [],
} as unknown as Catalogo;
const sinTarjetas = { ...cat, medios: [medio("mp", "saldo")] } as Catalogo;
const vacio: DatosDelGrupo = {
  grupo: { id: "g", desde: "2026-12" },
  gastos: [],
  partes: [],
  pagos: [],
  historial: [],
};
const form = (x: Partial<Form> = {}): Form => ({
  ...formDe({ kind: "nuevo", moneda: "ARS", con: "nico" }, cat),
  nombre: "Pastas",
  monto: 100000,
  fecha: new Date(2026, 11, 20, 21, 30),
  medio: "saldo",
  ...x,
});
const hacer = (
  f: Form,
  o: { cat?: Catalogo; abierto?: GastoAbierto | null; datos?: DatosDelGrupo } = {},
) => {
  const c = calcular(f, o.cat ?? cat, "ARS", undefined, true);
  return calcularEnGrupo({
    id: "x",
    f,
    c,
    cat: o.cat ?? cat,
    g,
    abierto: o.abierto ?? null,
    datos: o.datos ?? vacio,
    enDaily: true,
    hoyF: "2026-12-20",
  });
};
const partes = (r: ReturnType<typeof hacer>) =>
  r.x && Object.fromEntries(r.x.partes.map((p) => [p.miembro, toDecimalString(p.monto)]));
const linea = (r: { resumen: Linea[] }, label: string) => {
  const l = r.resumen.find((x) => x.label === label);
  const v = l?.value;
  return [l?.antes, typeof v === "string" ? v : v && toDecimalString(v)].filter(Boolean).join(" ");
};

describe("un gasto en dólares", () => {
  const cambio = cambioDe({ mep: [{ fecha: "2026-12-18", tasa: "1500" }], hoy: "2026-12-20" });
  const saldo = (vista: "ARS" | "USD", dolar: Dolar | null) => {
    const f = form({ monto: 52, quien: "nico" });
    const c = calcular(f, cat, "USD", undefined, true);
    const r = calcularEnGrupo({
      id: "x",
      f,
      c,
      cat,
      g,
      abierto: null,
      datos: vacio,
      vista,
      cambio: dolar,
      enDaily: true,
      hoyF: "2026-12-20",
    });
    return [r.x?.total.currency, linea(r, "El saldo queda")];
  };
  it("se guarda en dólares y el saldo se dice en la moneda de la pantalla", () => {
    expect(saldo("ARS", cambio)).toEqual(["USD", "Vos le debés -39000.00"]);
    expect(saldo("USD", cambio)).toEqual(["USD", "Vos le debés -26.00"]);
  });
  it("sin el dólar no dice un saldo", () => {
    expect(saldo("ARS", null)).toEqual(["USD", ""]);
  });
});

describe("si entra al grupo", () => {
  const va = (x: Partial<Form>, mes = "2026-12") => {
    const f = form(x);
    return destinoDe(f, calcular(f, cat, "ARS"), mes, [g]);
  };
  it("con la otra persona, sí; solo tuyo o con alguien de afuera, ni se menciona", () => {
    expect(va({})).toEqual({ g, no: null });
    expect(va({ quien: "nico", con: [] })?.no).toBeNull();
    expect(va({ rep: "mio", con: [] })).toBeNull();
    expect(va({ con: ["yami"] })).toBeNull();
  });
  it("un fijo, alguien más o algo de antes del arranque sigue en tu cuenta, y dice por qué", () => {
    expect(va({ frec: "mensual" })?.no).toMatch(/fijo/);
    expect(va({ rep: "varios", con: ["nico", "yami"] })?.no).toMatch(/no está en el grupo/);
    expect(va({}, "2026-11")?.no).toMatch(/arranca en diciembre/);
    // unas cuotas que arrancaron antes entran por las que quedan
    expect(va({ frec: "cuotas", cuotas: 3 }, "2026-11")?.no).toBeNull();
  });
});

describe("a dónde va", () => {
  const va = (x: Partial<Form>, c: Catalogo = cat) => {
    const f = form(x);
    return aDondeVa(f, calcular(f, c, "ARS", undefined, true), c, undefined, true);
  };
  it("si pagaste vos, lo dice el medio", () => {
    expect(va({})).toMatchObject({ esDaily: true, mes: "2026-12", eligeVa: false });
    expect(va({ medio: "visa" })).toMatchObject({
      esDaily: false,
      mes: "2027-01",
      eligeMes: false,
    });
  });
  it("si pagó la otra persona, o no tenés tarjetas, se elige", () => {
    expect(va({ quien: "nico" })).toMatchObject({ esDaily: true, eligeVa: true, eligeMes: false });
    expect(va({ quien: "nico", vaA: "mes" })).toMatchObject({ mes: "2027-01", eligeMes: true });
    expect(va({ medio: "mp" }, sinTarjetas)).toMatchObject({ esDaily: true, eligeVa: true });
    expect(va({ quien: "nico", frec: "cuotas", cuotas: 3 })).toMatchObject({
      esDaily: false,
      eligeVa: false,
      eligeMes: true,
    });
  });
  it("nunca suma antes de la compra, y los meses para elegir incluyen el que ya tenía", () => {
    expect(va({ quien: "nico", vaA: "mes", mesVa: "2026-11" }).mes).toBe("2026-12");
    expect(mesesParaElegir("2026-11", "2026-12").map((m) => m.value)).toEqual([
      "2026-11",
      "2026-12",
      "2027-01",
      "2027-02",
      "2027-03",
    ]);
  });
});

describe("lo que se guarda y «Así queda»", () => {
  it("a medias: cada parte, a dónde va y cómo queda el saldo", () => {
    const r = hacer(form());
    expect(partes(r)).toEqual({ yo: "50000.00", el: "50000.00" });
    expect(r.x).toMatchObject({ pagadoPor: "yo", esDaily: true, mes: "2026-12", medio: "saldo" });
    expect(linea(r, "Suma en")).toBe("Daily de diciembre, el tuyo y el de Nico");
    expect(linea(r, "El saldo queda")).toBe("Nico te debe 50000.00");
  });
  it("si pagó la otra persona, el medio no va y quedás debiendo", () => {
    const r = hacer(form({ quien: "nico", con: [] }));
    expect(r.x).toMatchObject({ pagadoPor: "el", medio: null, canal: null });
    expect(linea(r, "El saldo queda")).toBe("Vos le debés -50000.00");
  });
  it("«Solo mío» se aparta antes de dividir; si pasa el total, avisa", () => {
    expect(partes(hacer(form({ monto: 62000, soloMio: 2000 })))).toEqual({
      yo: "32000.00",
      el: "30000.00",
    });
    const r = hacer(form({ monto: 1000, soloMio: 2000 }));
    expect([r.x, r.errorDeSolo]).toEqual([null, "Tiene que ser menos que el total"]);
  });
  it("lo de un mes que viene no toca el saldo de hoy", () => {
    const r = hacer(form({ medio: "visa", frec: "cuotas", cuotas: 6, monto: 600000 }));
    expect(linea(r, "Tu parte por mes")).toBe("-50000.00");
    expect(linea(r, "Entra al saldo")).toBe("Desde el 1 de enero, 50000.00");
    expect(linea(r, "El saldo queda")).toBe("");
  });
  it("todo tuyo y pagado por vos queda afuera", () => {
    const r = hacer(form({ rep: "mio", con: [] }));
    expect([r.queda, r.x]).toEqual(["tuyo", null]);
  });
  it("uno por confirmar, a medias con el botón; lo de antes del arranque no entra", () => {
    const m = {
      id: "m",
      tipo: "gasto",
      descripcion: "PASTAS",
      monto: "1001",
      moneda: "ARS",
      fecha: "2026-12-20",
      hora: "21:30:00",
      mes_impacto: "2026-12",
      medio_id: "saldo",
      pagado_por: null,
      reparto: "mio",
      reparto_con: [],
      estado: "a_confirmar",
      es_daily: true,
      nota: null,
      canal: null,
      gasto_id: null,
      mi_parte: null,
      solo_mio: null,
    } as unknown as Fila<"movimientos">;
    const d = aMediasEnGrupo(m, "nico", cat, [g], "x");
    // el centavo que sobra, para quien pagó: las partes suman el total
    expect(d?.x.partes.reduce((s, p) => s + p.monto.amount, 0n)).toBe(d?.x.total.amount);
    const de = { ...m, fecha: "2026-11-20", mes_impacto: "2026-11" };
    expect(aMediasEnGrupo(de, "nico", cat, [g], "x")).toBeNull();
  });
});

const guardado = (total = "100000"): GastoAbierto => ({
  gasto: {
    id: "x",
    grupo_id: "g",
    descripcion: "Pastas",
    fecha: "2026-12-20",
    hora: "21:30:00",
    total,
    moneda: "ARS",
    pagado_por: "yo",
    mes: "2026-12",
    es_daily: true,
    cantidad: 1,
    saldado_hasta: null,
    version: 1,
    borrado_at: null,
    created_at: "",
  },
  partes: [
    { gasto_id: "x", miembro_id: "yo", grupo_id: "g", monto: "48000", solo: null },
    { gasto_id: "x", miembro_id: "el", grupo_id: "g", monto: "52000", solo: "4000" },
  ],
  cargo: null,
});

describe("uno que ya está", () => {
  it("se abre entero, y lo que apartó la otra persona sigue al guardarlo", () => {
    const f = formDeGasto(guardado(), g);
    expect(f).toMatchObject({
      monto: 100000,
      quien: VOS,
      rep: "mitad",
      con: ["nico"],
      vaA: "daily",
    });
    const r = hacer({ ...f, medio: "saldo", monto: 120000 }, { abierto: guardado() });
    expect(partes(r)).toEqual({ yo: "58000.00", el: "62000.00" });
    expect(linea(r, "Solo de Nico")).toBe("4000.00");
  });
  it("busca uno parecido: mismo total y moneda, hasta un día de diferencia", () => {
    const r = hacer(form({ fecha: new Date(2026, 11, 21, 9, 0) }));
    if (!r.x) throw new Error("tenía que guardarse");
    const { gasto } = guardado();
    const x = { ...r.x, id: "otro" };
    expect(parecidoA(x, [gasto])?.id).toBe("x");
    expect(parecidoA(r.x, [gasto])).toBeUndefined();
    expect(parecidoA(x, [{ ...gasto, fecha: "2026-12-19" }])).toBeUndefined();
    expect(parecidoA(x, [{ ...gasto, borrado_at: "2026-12-20" }])).toBeUndefined();
    expect(parecidoA(x, [{ ...gasto, moneda: "USD" }])).toBeUndefined();
  });
  it("si los dos lo cambian, se juntan; donde chocan va lo de la otra persona y se avisa", () => {
    const era = formDeGasto(guardado(), g);
    const suyo = { ...era, monto: 130000 };
    const sinChoque = juntar(era, { ...era, nombre: "Pastas y vino" }, suyo);
    expect(sinChoque).toMatchObject({
      form: { nombre: "Pastas y vino", monto: 130000 },
      chocan: [],
    });
    const choque = juntar(era, { ...era, monto: 110000 }, suyo);
    expect(choque).toMatchObject({
      form: { monto: 130000 },
      chocan: ["el total"],
      total: { era: 100000, suyo: 130000, mio: 110000 },
    });
  });
});
