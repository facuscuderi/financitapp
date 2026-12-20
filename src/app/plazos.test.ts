import { describe, expect, it } from "vitest";
import { cantidad, tablaDeCambio, toDecimalString } from "../domain";
import type { ActivoF, Op } from "./inversiones";
import {
  calcular,
  cambiosDe,
  formDe,
  mesesDe,
  porcientoATasa,
  tasaAPorciento,
} from "./panel/plazo";
import { dondeEsta, filasDePlazos, type PlazoF } from "./plazos";

const activo = (id: string, ticker: string, clase: string): ActivoF =>
  ({ id, ticker, nombre: ticker, clase, moneda: "USD" }) as ActivoF;
const USDT = activo("a-usdt", "USDT", "stable");
const NEXO = activo("a-nexo", "NEXO", "cripto");
const activos = new Map([USDT, NEXO].map((a) => [a.id, a]));

const plazo = (x: Partial<PlazoF>): PlazoF => ({
  id: "p1",
  plataforma_id: "nexo",
  activo_id: USDT.id,
  cantidad: "5000.000000000000",
  desde: "2026-11-04",
  hasta: "2027-02-02",
  tasa: "0.115000",
  paga_en_id: NEXO.id,
  origen: "nexo",
  origen_ref: null,
  nota: null,
  created_at: "2026-11-04T00:00:00Z",
  ...x,
});

// NEXO a 0,50 dólares todo el período: cada dólar de interés son 2 NEXO
const tabla = tablaDeCambio([
  { fecha: "2000-01-01", de: "USDT", a: "USD", tasa: "1" },
  { fecha: "2026-01-01", de: "NEXO", a: "USD", tasa: "0.5" },
]);
const HOY = "2026-12-19";

describe("la tasa en el panel", () => {
  it("pasa del porcentaje que escribís a la fracción de la base, sin floats", () => {
    expect(porcientoATasa("11,5")).toBe("0.115");
    expect(porcientoATasa("8")).toBe("0.08");
    expect(porcientoATasa("0,25")).toBe("0.0025");
    expect(porcientoATasa("120")).toBe("1.2");
    expect(porcientoATasa("")).toBeNull();
    expect(tasaAPorciento("0.115000")).toBe("11,5");
  });

  it("un plazo importado de 92 días se lee como de 3 meses", () => {
    expect(mesesDe(92)).toBe(3);
    expect(mesesDe(89)).toBe(3);
    expect(mesesDe(360)).toBe(12);
  });
});

describe("los plazos del detalle", () => {
  it("un terminado muestra lo que pagó y la tasa que dio en dólares", () => {
    const p = plazo({ id: "t", desde: "2026-08-04", hasta: "2026-11-04", tasa: null });
    const pago = {
      id: "o1",
      tipo: "interes",
      plataforma_id: "nexo",
      fecha: "2026-11-04",
      activo_id: NEXO.id,
      cantidad: "129.228770750000",
      monto: "96.20000000",
      moneda: "USD",
      nota: "USDT Term Deposit Interest in NEXO",
    } as Op;
    const otro = { ...pago, id: "o2", nota: "Interest Earned" } as Op;
    const [fila] = filasDePlazos([p], [pago, otro], activos, HOY, tabla);
    expect(fila?.grupo).toBe("Terminados");
    expect(fila?.interes).toBe("129,23\u00a0NEXO");
    expect(fila?.usd && toDecimalString(fila.usd)).toBe("96.20");
    // 96,20 × 365 / (5.000 × 92) = 7,63 %
    expect(fila?.tasa).toBe("7,63\u00a0%");
  });

  it("el vigente estima lo que paga al vencer, en NEXO", () => {
    const [fila] = filasDePlazos([plazo({})], [], activos, HOY, tabla);
    expect(fila?.grupo).toBe("Vigente");
    // 5.000 × 11,5 % × 90 / 365 = 141,78 USD → 283,56 NEXO a 0,50
    expect(fila?.interes).toBe("Unos 283,56\u00a0NEXO");
  });

  it("lo libre es lo que tenés menos lo bloqueado hoy", () => {
    const d = dondeEsta(cantidad("11790.83"), [plazo({})], activos, HOY, tabla);
    expect(d.libre).toBe(cantidad("6790.83"));
    expect(d.bloqueado).toBe(cantidad("5000"));
    expect(d.enCurso).toBe(1);
    // 45 días al 11,5 % de 5.000 = 70,89 USD = 141,78 NEXO
    expect(d.devengado && toDecimalString(d.devengado)).toBe("141.78082192");
  });
});

describe("el panel", () => {
  const ctx = { hoyF: HOY, activos, disponible: cantidad("6790.83"), tabla };
  const base = { modo: "nuevo" as const, plazo: null, activoId: USDT.id, plataformaId: "nexo" };

  it("no deja bloquear más de lo libre", () => {
    const f = { ...formDe(base, NEXO.id, HOY), cantidad: "7.000", tasa: "11,5" };
    const x = calcular(f, base, ctx);
    expect(x.errores.cantidad).toBe("Tenés 6.790,83 USDT para bloquear");
    expect(x.dias).toBe(90);
  });

  it("uno nuevo de 3 meses vence a los 90 días y se guarda como manual", () => {
    const f = { ...formDe(base, NEXO.id, HOY), cantidad: "1.000", tasa: "11,5" };
    const x = calcular(f, base, ctx);
    expect(x.errores).toEqual({});
    expect(x.hasta).toBe("2027-03-19");
    const [c] = cambiosDe(f, base, x);
    expect(c?.tipo).toBe("crear");
    if (c?.tipo !== "crear") return;
    expect(c.fila).toMatchObject({
      cantidad: "1000",
      tasa: "0.115",
      desde: HOY,
      hasta: "2027-03-19",
      paga_en_id: NEXO.id,
      origen: "manual",
    });
  });

  it("renovar arranca el día que vence y editar sin tocar las fechas conserva el vencimiento", () => {
    const p = plazo({ desde: "2026-08-04", hasta: "2026-11-04" });
    const ren = formDe({ ...base, modo: "renovar", plazo: p }, NEXO.id, HOY);
    expect(ren.desde).toBe("2026-11-04");
    expect(ren.cantidad).toBe("5.000");
    const ed = { ...base, modo: "editar" as const, plazo: p };
    const x = calcular(formDe(ed, NEXO.id, HOY), ed, ctx);
    expect(x.hasta).toBe("2026-11-04");
  });
});
