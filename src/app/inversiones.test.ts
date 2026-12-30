import { describe, expect, it } from "vitest";
import { cantidad } from "../domain";
import {
  type ActivoF,
  baseDeCartera,
  cartera,
  conInteresesJuntos,
  costosDe,
  type Datos,
  evolucion,
  filasDeOps,
  formatoCantidad,
  fotosDe,
  juntasPorActivo,
  type Mercado,
  type Op,
  type PlataformaF,
  puntosDe,
  puntosDelDia,
  serieDeActivo,
  tablaDe,
  tenenciasEn,
} from "./inversiones";

const plat = (id: string, nombre: string, tipo: string, orden: number): PlataformaF => ({
  id,
  nombre,
  tipo,
  orden,
  borrada_at: null,
  created_at: "2026-01-01T00:00:00Z",
});
const activo = (id: string, ticker: string, clase: string, moneda: string): ActivoF => ({
  id,
  ticker,
  nombre: ticker === "META" ? "Meta Platforms" : ticker,
  clase,
  moneda,
  logo_url: null,
  ids_proveedor: {},
  created_at: "2026-01-01T00:00:00Z",
});
let n = 0;
const op = (
  o: Partial<Op> & Pick<Op, "tipo" | "fecha" | "plataforma_id" | "monto" | "moneda">,
): Op => {
  n += 1;
  return {
    id: `op${n}`,
    activo_id: null,
    cantidad: null,
    comision: null,
    plataforma_destino_id: null,
    cantidad_destino: null,
    tipo_cambio: null,
    origen: "manual",
    origen_ref: null,
    nota: null,
    medio_id: null,
    parte_de: null,
    created_at: `2026-01-01T00:00:${String(n).padStart(2, "0")}Z`,
    ...o,
  };
};

const BALANZ = plat("b", "Balanz", "tradicional", 0);
const NEXO = plat("n", "Nexo", "cripto", 1);
const BINANCE = plat("x", "Binance", "cripto", 2);
const META = activo("meta", "META", "cedear", "ARS");
const USDT = activo("usdt", "USDT", "stable", "USD");
const NX = activo("nexo", "NEXO", "cripto", "USD");

const datos: Datos = {
  plataformas: [BALANZ, NEXO, BINANCE],
  activos: [META, USDT, NX],
  operaciones: [
    op({
      tipo: "deposito",
      fecha: "2026-11-02",
      plataforma_id: "b",
      monto: "100000",
      moneda: "ARS",
    }),
    op({
      tipo: "compra",
      fecha: "2026-11-03",
      plataforma_id: "b",
      activo_id: "meta",
      cantidad: "4",
      monto: "80000",
      comision: "400",
      moneda: "ARS",
    }),
    op({
      tipo: "venta",
      fecha: "2026-12-10",
      plataforma_id: "b",
      activo_id: "meta",
      cantidad: "1",
      monto: "25000",
      comision: "100",
      moneda: "ARS",
    }),
    op({
      tipo: "dividendo",
      fecha: "2026-12-11",
      plataforma_id: "b",
      activo_id: "meta",
      monto: "1",
      moneda: "USD",
    }),
    // Nexo: USDT depositado, la mitad pasa a NEXO, y 200 USDT van a Binance (llegan 199)
    op({
      tipo: "deposito",
      fecha: "2026-11-01",
      plataforma_id: "n",
      activo_id: "usdt",
      cantidad: "1000",
      monto: "1000",
      moneda: "USD",
    }),
    op({
      tipo: "venta",
      fecha: "2026-11-05",
      plataforma_id: "n",
      activo_id: "usdt",
      cantidad: "500",
      monto: "500",
      moneda: "USD",
    }),
    op({
      tipo: "compra",
      fecha: "2026-11-05",
      plataforma_id: "n",
      activo_id: "nexo",
      cantidad: "500",
      monto: "500",
      moneda: "USD",
    }),
    op({
      tipo: "interes",
      fecha: "2026-12-01",
      plataforma_id: "n",
      activo_id: "nexo",
      cantidad: "10",
      monto: "10",
      moneda: "USD",
    }),
    op({
      tipo: "transferencia",
      fecha: "2026-12-05",
      plataforma_id: "n",
      plataforma_destino_id: "x",
      activo_id: "usdt",
      cantidad: "200",
      cantidad_destino: "199",
      monto: "200",
      moneda: "USD",
    }),
  ],
};

const mercado: Mercado = {
  cierres: [
    { activo_id: "meta", fecha: "2026-11-30", precio: "22000.00", moneda: "ARS" },
    { activo_id: "nexo", fecha: "2026-11-30", precio: "1.10", moneda: "USD" },
    { activo_id: "usdt", fecha: "2026-11-30", precio: "1", moneda: "USD" },
  ],
  vivos: new Map([
    ["meta", { precio: "30000", moneda: "ARS" as const, variacion: 1.5 }],
    ["nexo", { precio: "1.2", moneda: "USD" as const, variacion: null }],
    ["usdt", { precio: "1", moneda: "USD" as const, variacion: null }],
  ]),
  mep: [
    { fecha: "2026-11-01", tasa: "1400.00" },
    { fecha: "2026-12-01", tasa: "1500.00" },
  ],
  mepHoy: "1500",
};

const HOY = "2026-12-14";

describe("con precios en vivo", () => {
  it("el orden sale del cierre de ayer: un precio que se mueve no cambia nada de lugar", () => {
    const con = (precio: string) => {
      const vivos = new Map(mercado.vivos).set("nexo", {
        precio,
        moneda: "USD" as const,
        variacion: null,
      });
      const c = cartera(datos, { ...mercado, vivos }, "cripto", "USD", HOY);
      return [c.plataformas.map((p) => p.nombre), c.filas.map((f) => f.id), c.plataformas[0]?.que];
    };
    // ayer, 510 NEXO (US$ 561) contra 300 USDT en Nexo y 199 en Binance
    expect(con("1.2")).toEqual([
      ["Nexo", "Binance"],
      ["n:nexo", "n:usdt", "x:usdt"],
      "NEXO y USDT",
    ]);
    expect(con("0.1")).toEqual(con("1.2"));
  });
});

describe("tenencias", () => {
  it("suma cantidades y el efectivo de las tradicionales", () => {
    const [t] = tenenciasEn(datos.operaciones, datos.plataformas, [HOY]);
    const b = t?.get("b");
    expect(b?.activos.get("meta")).toBe(cantidad("3"));
    // 100.000 − 80.400 + 24.900 = 44.500 pesos y 1 dólar del dividendo
    expect(b?.efectivo.get("ARS")).toBe(4450000n);
    expect(b?.efectivo.get("USD")).toBe(100n);
    expect(t?.get("n")?.activos.get("usdt")).toBe(cantidad("300"));
    expect(t?.get("n")?.activos.get("nexo")).toBe(cantidad("510"));
    expect(t?.get("x")?.activos.get("usdt")).toBe(cantidad("199"));
    // las cripto no tienen efectivo
    expect(t?.get("n")?.efectivo.size).toBe(0);
  });

  it("toma lo que había al cierre de cada fecha", () => {
    const [nov, dic] = tenenciasEn(datos.operaciones, datos.plataformas, ["2026-11-30", HOY]);
    expect(nov?.get("b")?.activos.get("meta")).toBe(cantidad("4"));
    expect(dic?.get("b")?.activos.get("meta")).toBe(cantidad("3"));
  });
});

describe("cartera", () => {
  it("valúa con el precio de ahora y el costo FIFO", () => {
    const c = cartera(datos, mercado, "trad", "ARS", HOY);
    const meta = c.filas.find((f) => f.ticker === "META");
    expect(meta?.valor.amount).toBe(9000000n); // 3 × 30.000
    // costo: 80.400 / 4 × 3 = 60.300
    expect(meta?.costo?.amount).toBe(6030000n);
    expect(meta?.resultado?.amount).toBe(2970000n);
    // realizado: 24.900 − 20.100
    expect(c.realizada.amount).toBe(480000n);
    // el dividendo en dólares, al MEP de su día
    expect(c.dividendos.amount).toBe(150000n);
    // pesos 44.500 + dólar 1.500 + META 90.000
    expect(c.total.amount).toBe(13600000n);
    expect(c.filas.filter((f) => f.tipo === "Efectivo").map((f) => f.nombre)).toEqual([
      "Pesos",
      "Dólares",
    ]);
    expect(c.historica.amount).toBe(2970000n + 480000n + 150000n);
  });

  it("arma las columnas como Balanz: V. inicial sin comisiones y menos los dividendos", () => {
    const vivos = new Map(mercado.vivos).set("meta", {
      precio: "30000",
      moneda: "ARS",
      variacion: 3.45,
      previo: "29000",
    });
    const t = cartera(datos, { ...mercado, vivos }, "trad", "ARS", HOY).filas.find(
      (f) => f.ticker === "META",
    )?.tabla;
    // 80.000 sin la comisión de 400, por las 3 de 4 que quedan, menos 1.500 del dividendo
    expect(t?.inicial?.amount).toBe(5850000n);
    expect(t?.rendimiento?.amount).toBe(9000000n - 5850000n);
    expect(t?.pct).toBeCloseTo(53.85, 2);
    // por unidad, con 6 decimales más que la moneda: 58.500 / 3
    expect(t?.ppc?.amount).toBe(1950000n * 10n ** 6n);
    expect(t?.cambio?.amount).toBe(100000n * 10n ** 6n);
    expect(t?.cambioPct).toBeCloseTo(3.45, 2);
  });

  it("sin cierre previo, la variación da el cambio; sin ninguno de los dos, no hay", () => {
    const de = (v: number | null) =>
      cartera(
        datos,
        {
          ...mercado,
          vivos: new Map([["meta", { precio: "30000", moneda: "ARS", variacion: v }]]),
        },
        "trad",
        "ARS",
        HOY,
      ).filas.find((f) => f.ticker === "META")?.tabla;
    expect(de(100)?.cambio?.amount).toBe(1500000n * 10n ** 6n);
    expect(de(null)?.cambio).toBeNull();
  });

  it("en cripto reparte el costo del activo entre plataformas y cuenta lo que no llegó", () => {
    const c = cartera(datos, mercado, "cripto", "USD", HOY);
    const usdt = c.filas.filter((f) => f.ticker === "USDT");
    expect(usdt.map((f) => f.plataforma)).toEqual(["Nexo", "Binance"]);
    expect(usdt.map((f) => f.valor.amount)).toEqual([30000n, 19900n]);
    // 1 USDT se perdió en el pase: venta a cero
    expect(c.realizada.amount).toBe(-100n);
    expect(c.intereses.amount).toBe(1000n);
    expect(c.plataformas.map((p) => [p.nombre, p.que])).toEqual([
      ["Nexo", "NEXO y USDT"],
      ["Binance", "USDT"],
    ]);
  });

  it("en cripto, lo que vale menos de un dólar no es una tenencia", () => {
    const vivos = new Map(mercado.vivos).set("usdt", {
      precio: "0.004",
      moneda: "USD",
      variacion: null,
    });
    const c = cartera(datos, { ...mercado, vivos }, "cripto", "USD", HOY);
    // 300 en Nexo valen US$ 1,20 y quedan; los 199 de Binance, US$ 0,80
    expect(c.filas.filter((f) => f.ticker === "USDT").map((f) => f.plataforma)).toEqual(["Nexo"]);
    expect(c.plataformas.map((p) => p.nombre)).toEqual(["Nexo"]);
  });

  it("compara con el cierre del mes anterior", () => {
    const c = cartera(datos, mercado, "trad", "ARS", HOY);
    // al 30/11: 4 × 22.000 + 19.600 pesos = 107.600
    expect(c.delMes.amount).toBe(13600000n - 10760000n);
  });
});

describe("evolución", () => {
  it("valúa cada punto con el cierre y el MEP de ese día", () => {
    const puntos = [
      { fecha: "2026-11-30", label: "nov", title: "" },
      { fecha: HOY, label: "Hoy", title: "" },
    ];
    const v = evolucion(
      {
        ...datos,
        plataformas: [BALANZ],
        operaciones: datos.operaciones.filter((o) => o.plataforma_id === "b"),
      },
      mercado,
      puntos,
      "ARS",
      HOY,
    );
    expect(v).toEqual([10760000n, 13600000n]);
  });

  it("arma los puntos de cada período", () => {
    expect(puntosDe("24h", HOY, null)).toHaveLength(2);
    expect(puntosDe("7d", HOY, null)).toHaveLength(8);
    expect(puntosDe("1m", HOY, null)).toHaveLength(31);
    expect(puntosDe("1a", HOY, null).map((p) => p.label)).toEqual([
      "ene",
      "feb",
      "mar",
      "abr",
      "may",
      "jun",
      "jul",
      "ago",
      "sep",
      "oct",
      "nov",
      "dic",
    ]);
    const h = puntosDe("historico", HOY, "2025-04-16");
    expect(h[0]?.fecha).toBe("2025-04-30");
    expect(h.at(-1)?.fecha).toBe(HOY);
  });
});

describe("con precios en vivo", () => {
  it("con la base ya hecha da lo mismo que rehacer todo, aunque cambie el precio", () => {
    const tabla = tablaDe(mercado, HOY);
    const puntos = puntosDe("1m", HOY, null);
    const fotos = fotosDe(datos, puntos);
    for (const precio of ["0.9", "1.37"]) {
      const m: Mercado = {
        ...mercado,
        vivos: new Map([["nexo", { precio, moneda: "USD", variacion: 1 }]]),
      };
      for (const moneda of ["ARS", "USD"] as const) {
        for (const vista of ["total", "trad", "cripto"] as const) {
          const base = baseDeCartera(datos, vista, moneda, HOY, tabla);
          expect(cartera(datos, m, vista, moneda, HOY, tabla, base)).toEqual(
            cartera(datos, m, vista, moneda, HOY),
          );
        }
        expect(evolucion(datos, m, puntos, moneda, HOY, tabla, fotos)).toEqual(
          evolucion(datos, m, puntos, moneda, HOY),
        );
        const costos = costosDe(datos, "nexo", puntos, moneda, tabla);
        expect(serieDeActivo(datos, m, "nexo", puntos, moneda, HOY, tabla, costos)).toEqual(
          serieDeActivo(datos, m, "nexo", puntos, moneda, HOY),
        );
      }
    }
  });

  it("la misma base sirve para el precio que sigue: la cartera no la cambia", () => {
    const tabla = tablaDe(mercado, HOY);
    const base = baseDeCartera(datos, "cripto", "USD", HOY, tabla);
    const con = (precio: string) =>
      cartera(
        datos,
        { ...mercado, vivos: new Map([["nexo", { precio, moneda: "USD", variacion: 1 }]]) },
        "cripto",
        "USD",
        HOY,
        tabla,
        base,
      );
    const primera = con("1");
    expect(con("2").total.amount).toBeGreaterThan(primera.total.amount);
    expect(con("1")).toEqual(primera);
  });
});

describe("las últimas 24 horas", () => {
  const a = (dia: number, h: number, min = 0) => new Date(2026, 11, dia, h, min).getTime();

  it("un punto cada media hora en punto, y ahora", () => {
    const p = puntosDelDia(a(13, 18, 5));
    expect(p).toHaveLength(49);
    expect(p[0]).toMatchObject({ fecha: "2026-12-12", title: "Ayer 18:00", ms: a(12, 18) });
    expect(p.at(-2)?.title).toBe("Hoy 17:30");
    expect(p.at(-1)).toEqual({ fecha: "2026-12-13", label: "Ahora", title: "Ahora" });
  });

  it("hasta que abre la rueda manda el día anterior", () => {
    const p = puntosDelDia(a(13, 18, 5));
    expect(p.find((x) => x.title === "Hoy 10:30")?.rueda).toBe("2026-12-12");
    expect(p.find((x) => x.title === "Hoy 11:00")?.rueda).toBe("2026-12-13");
  });

  it("valora con el precio de esa hora, y ahora con el vivo", () => {
    const una: Datos = {
      plataformas: [NEXO],
      activos: [NX],
      operaciones: [
        op({
          tipo: "deposito",
          fecha: "2026-11-01",
          plataforma_id: "n",
          activo_id: "nexo",
          cantidad: "100",
          monto: "100",
          moneda: "USD",
        }),
      ],
    };
    const m: Mercado = {
      cierres: [],
      mep: [{ fecha: "2026-12-01", tasa: "1000" }],
      mepHoy: null,
      vivos: new Map([["nexo", { precio: "3", moneda: "USD", variacion: null }]]),
      intradia: new Map([
        [
          "nexo",
          {
            moneda: "USD",
            puntos: [
              [a(12, 17, 50), "1"],
              [a(13, 9, 10), "2"],
            ],
          },
        ],
      ]),
    };
    const p = puntosDelDia(a(13, 18, 5));
    const v = evolucion(una, m, p, "USD", "2026-12-13");
    const en = (t: string) => v[p.findIndex((x) => x.title === t)];
    expect(en("Ayer 18:00")).toBe(10000n);
    expect(en("Hoy 9:00")).toBe(10000n);
    expect(en("Hoy 9:30")).toBe(20000n);
    expect(en("Ahora")).toBe(30000n);
  });
});

describe("criptos juntas", () => {
  it("suma el mismo activo de dos plataformas en una fila", () => {
    const { filas } = cartera(datos, mercado, "cripto", "USD", HOY);
    const usdt = filas.filter((f) => f.ticker === "USDT");
    expect(usdt).toHaveLength(2);
    const juntas = juntasPorActivo(filas);
    expect(juntas.map((f) => f.ticker).sort()).toEqual(["NEXO", "USDT"]);
    const j = juntas.find((f) => f.ticker === "USDT");
    const suma = (de: (f: (typeof filas)[number]) => bigint) =>
      usdt.reduce((s, f) => s + de(f), 0n);
    expect(j?.cantidad).toBe(suma((f) => f.cantidad));
    expect(j?.valor.amount).toBe(suma((f) => f.valor.amount));
    expect(j?.tabla?.inicial?.amount).toBe(suma((f) => f.tabla?.inicial?.amount ?? 0n));
    expect(j?.tabla?.rendimiento?.amount).toBe(suma((f) => f.tabla?.rendimiento?.amount ?? 0n));
  });
});

describe("operaciones", () => {
  it("lista con signo y la moneda de la vista", () => {
    const filas = filasDeOps(datos.operaciones, datos, mercado, "ARS", HOY);
    const compra = filas.find((f) => f.tipo === "Compra" && f.plataforma === "Balanz");
    expect(compra?.monto?.amount).toBe(-8040000n);
    const pase = filas.find((f) => f.tipo === "Transferencia");
    expect(pase?.desc).toBe("USDT a Binance");
    expect(pase?.monto).toBeNull();
    const interes = filas.find((f) => f.tipo === "Interés");
    expect(interes?.cantidad).toBe("10 NEXO");
  });

  it("formatea cantidades sin ceros de más", () => {
    expect(formatoCantidad(cantidad("112216.601953"), 2)).toBe("112.216,6");
    expect(formatoCantidad(cantidad("0.06493"))).toBe("0,06493");
    expect(formatoCantidad(cantidad("15"))).toBe("15");
  });

  it("junta los intereses de cada plataforma por mes", () => {
    const ops = [
      op({
        tipo: "interes",
        fecha: "2026-12-13",
        plataforma_id: "n",
        monto: "1.77",
        moneda: "USD",
        activo_id: "nexo",
        cantidad: "3",
      }),
      op({
        tipo: "interes",
        fecha: "2026-12-13",
        plataforma_id: "n",
        monto: "0.12",
        moneda: "USD",
        activo_id: "usdt",
        cantidad: "0.12",
      }),
      op({
        tipo: "venta",
        fecha: "2026-12-12",
        plataforma_id: "b",
        monto: "100",
        moneda: "ARS",
        activo_id: "meta",
        cantidad: "1",
      }),
      op({
        tipo: "interes",
        fecha: "2026-12-12",
        plataforma_id: "n",
        monto: "1.77",
        moneda: "USD",
        activo_id: "nexo",
        cantidad: "3",
      }),
      op({
        tipo: "interes",
        fecha: "2026-11-30",
        plataforma_id: "n",
        monto: "1.5",
        moneda: "USD",
        activo_id: "nexo",
        cantidad: "3",
      }),
    ];
    const filas = conInteresesJuntos(filasDeOps(ops, datos, mercado, "USD", HOY));
    expect(filas.map((f) => [f.tipo, f.desc, f.cantidad])).toEqual([
      ["Intereses", "Intereses de diciembre", ""],
      ["Venta", "Meta Platforms", "1"],
      ["Interés", "NEXO", "3 NEXO"],
    ]);
    expect(filas[0]?.monto?.amount).toBe(366n);
    expect(filas[0]?.op).toBeNull();
    // con un solo activo, la cantidad es lo que sumó el mes
    const nexo = ops.filter((o) => o.activo_id === "nexo");
    const [dic] = conInteresesJuntos(filasDeOps(nexo, datos, mercado, "USD", HOY));
    expect(dic?.cantidad).toBe("6 NEXO");
  });
});
