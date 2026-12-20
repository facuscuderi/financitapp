import { describe, expect, it } from "vitest";
import type { Op } from "../../src/app/inversiones";
import type { Fila } from "../../src/data/tablas";
import { devengoPendiente, type EntradaDevengo } from "./devengo";

// Datos sintéticos: cantidades redondas para seguir la cuenta a mano.
const NEXO_PLAT = "plat-nexo";
const NEXO = "act-nexo";
const USDT = "act-usdt";
const ACTIVOS = new Map([
  ["NEXO", NEXO],
  ["USDT", USDT],
]);

let n = 0;
function op(
  fecha: string,
  tipo: string,
  activo: string,
  cantidad: string,
  nota: string | null = null,
): Op {
  n += 1;
  return {
    id: `op-${n}`,
    plataforma_id: NEXO_PLAT,
    tipo,
    fecha,
    activo_id: activo,
    cantidad,
    monto: "0",
    moneda: "USD",
    comision: null,
    plataforma_destino_id: null,
    cantidad_destino: null,
    tipo_cambio: null,
    origen: "nexo",
    origen_ref: `ref-${n}`,
    nota,
    medio_id: null,
    parte_de: null,
    created_at: `2026-01-01T00:00:${String(n % 60).padStart(2, "0")}Z`,
  };
}

function plazo(
  desde: string,
  hasta: string,
  cantidad: string,
  tasa: string | null,
  pagaEn: string,
): Fila<"plazos_fijos"> {
  return {
    id: `plazo-${desde}`,
    plataforma_id: NEXO_PLAT,
    activo_id: USDT,
    cantidad,
    desde,
    hasta,
    tasa,
    paga_en_id: pagaEn,
    origen: "nexo",
    origen_ref: null,
    nota: null,
    created_at: "2026-01-01T00:00:00Z",
  };
}

// 1.000 NEXO y 10.000 USDT; el último interés que vino del CSV es del 10/12.
const BASE: Op[] = [
  op("2026-11-01", "deposito", USDT, "10000"),
  op("2026-11-01", "compra", NEXO, "1000"),
  op("2026-12-10", "interes", NEXO, "0.1", "NEXO Interest Earned"),
  op("2026-12-10", "interes", NEXO, "0.2", "2.602740 USDT"),
];

const entrada = (e: Partial<EntradaDevengo> = {}): EntradaDevengo => ({
  hoy: "2026-12-11",
  ops: BASE,
  plataformaId: NEXO_PLAT,
  activos: ACTIVOS,
  plazos: [],
  precioNexo: () => "0.5",
  cierresNexo: [],
  ...e,
});

describe("devengoPendiente", () => {
  it("el día que sigue al último: NEXO sobre NEXO y el USDT libre pasado a NEXO", () => {
    const r = devengoPendiente(entrada());
    expect(r.dias).toEqual(["2026-12-11"]);
    expect(r.avisos).toEqual([]);
    // 1.000,3 NEXO × (1,03^(1/365) − 1) = 0,0810106 NEXO
    // 10.000 USDT × 9,5 % / 365 = USD 2,602740 → a 0,5 = 5,20548 NEXO
    expect(r.intereses).toEqual([
      {
        fecha: "2026-12-11",
        activo_id: NEXO,
        cantidad: "0.08101059",
        monto: "0.04",
        moneda: "USD",
        origen: "nexo",
        origen_ref: "devengo:2026-12-11:NEXO",
        nota: "NEXO Interest Earned",
      },
      {
        fecha: "2026-12-11",
        activo_id: NEXO,
        cantidad: "5.20548",
        monto: "2.6",
        moneda: "USD",
        origen: "nexo",
        origen_ref: "devengo:2026-12-11:USDT",
        nota: "2.602740 USDT",
      },
    ]);
  });

  it("lo bloqueado en un plazo fijo no rinde en el flexible", () => {
    const r = devengoPendiente(
      entrada({ plazos: [plazo("2026-11-04", "2027-02-02", "5000", "0.115", NEXO)] }),
    );
    // 5.000 libres: USD 1,301370 → 2,60274 NEXO
    expect(r.intereses[1]).toMatchObject({ cantidad: "2.60274", nota: "1.301370 USDT" });
  });

  it("completa los días que faltan, cada uno sobre el saldo con los anteriores", () => {
    const r = devengoPendiente(entrada({ hoy: "2026-12-13" }));
    expect(r.dias).toEqual(["2026-12-11", "2026-12-12", "2026-12-13"]);
    expect(r.intereses.map((i) => i.origen_ref)).toEqual([
      "devengo:2026-12-11:NEXO",
      "devengo:2026-12-11:USDT",
      "devengo:2026-12-12:NEXO",
      "devengo:2026-12-12:USDT",
      "devengo:2026-12-13:NEXO",
      "devengo:2026-12-13:USDT",
    ]);
    // el 12 cuenta sobre 1.000,3 + 0,08101059 + 5,20548 NEXO
    expect(r.intereses[2]?.cantidad).toBe("0.08143873");
  });

  it("si el de hoy ya está, no hace nada (el cron puede correr dos veces)", () => {
    const hecho = devengoPendiente(entrada());
    const ops = [
      ...BASE,
      ...hecho.intereses.map((i) => op(i.fecha, "interes", i.activo_id, i.cantidad, i.nota)),
    ];
    const otra = devengoPendiente(entrada({ ops }));
    expect(otra.intereses).toEqual([]);
    expect(otra.dias).toEqual([]);
  });

  it("no completa más de maxDias para atrás", () => {
    const r = devengoPendiente(entrada({ hoy: "2026-12-30", maxDias: 5 }));
    expect(r.dias).toEqual(["2026-12-26", "2026-12-27", "2026-12-28", "2026-12-29", "2026-12-30"]);
  });

  it("sin precio de NEXO para un día, para ahí y avisa", () => {
    const r = devengoPendiente(
      entrada({ hoy: "2026-12-13", precioNexo: (d) => (d === "2026-12-12" ? null : "0.5") }),
    );
    expect(r.dias).toEqual(["2026-12-11"]);
    expect(r.avisos).toEqual(["Sin precio de NEXO para el 2026-12-12: el devengo para ahí"]);
  });

  it("el día que vence un plazo fijo paga todo y lo libera", () => {
    const p = plazo("2026-09-12", "2026-12-11", "5000", "0.115", USDT);
    const r = devengoPendiente(entrada({ plazos: [p] }));
    // el 11 ya no está bloqueado: los 10.000 rinden en el flexible
    expect(r.intereses[1]).toMatchObject({ cantidad: "5.20548" });
    // 5.000 × 11,5 % × 90 / 365 = 141,780822 USDT, en especie
    expect(r.intereses[2]).toEqual({
      fecha: "2026-12-11",
      activo_id: USDT,
      cantidad: "141.780822",
      monto: "141.78",
      moneda: "USD",
      origen: "nexo",
      origen_ref: `devengo:plazo:${p.id}`,
      nota: "USDT Term Deposit Interest in kind",
    });
  });

  it("si el pago del plazo ya vino del CSV, no lo estima", () => {
    const p = plazo("2026-09-12", "2026-12-11", "5000", "0.115", USDT);
    const ops = [
      ...BASE,
      op("2026-12-11", "interes", USDT, "141.5", "USDT Term Deposit Interest in kind"),
    ];
    const r = devengoPendiente(entrada({ ops, plazos: [p] }));
    expect(r.intereses.map((i) => i.origen_ref)).toEqual([
      "devengo:2026-12-11:NEXO",
      "devengo:2026-12-11:USDT",
    ]);
  });
});
