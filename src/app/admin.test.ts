import { describe, expect, it } from "vitest";
import type { ResumenAdmin, TareaAdmin, UsuarioAdmin } from "../data/admin";
import {
  cargasPorMes,
  comoEntran,
  conexionesDe,
  enLista,
  filasDelResumen,
  filasDePantallas,
  filasDeTablas,
  filasDeTareas,
  notaDeActivos,
  notaDeTareas,
  paraAtender,
  periodoDeActivos,
} from "./admin";

const AHORA = new Date(2026, 11, 26, 12, 0);
const hace = (minutos: number) => new Date(AHORA.getTime() - minutos * 60_000).toISOString();
const DIA = 24 * 60;

const YO = "yo";
const usuario = (x: Partial<UsuarioAdmin> = {}): UsuarioAdmin => ({
  id: "u",
  nombre: "Camila Torres",
  mail: "camila@ejemplo.test",
  alta: hace(100 * DIA),
  aceptada_at: hace(90 * DIA),
  ultima_at: hace(30),
  ultimo_dispositivo: "compu",
  dias_activos: 5,
  movimientos: 3,
  conexiones: [],
  mail_ultimo_at: null,
  mails_leidos: 0,
  mails_sin_leer: 0,
  mail_sin_leer_at: null,
  ...x,
});
const resumen = (x: Partial<ResumenAdmin> = {}): ResumenAdmin => ({
  usuarios: 12,
  activos_mes: 11,
  activos_mes_anterior: 10,
  activos_7_dias: 8,
  activos_hoy: 5,
  movimientos_30_dias: 430,
  uso_desde: "2026-09-01",
  ...x,
});
const tarea = (nombre: string, x: Partial<TareaAdmin> = {}): TareaAdmin => ({
  nombre,
  ultima_at: hace(5),
  ultima_ok_at: hace(5),
  fallas: [],
  ...x,
});
const TODAS = [
  tarea("precios"),
  tarea("cierre"),
  tarea("mercado_pago"),
  tarea("binance", { ultima_at: null }),
  tarea("nexo"),
  tarea("notificaciones"),
];

describe("resumen", () => {
  it("compara con el mes anterior solo si había registro", () => {
    expect(notaDeActivos(resumen(), AHORA)).toBe("De 12 usuarios. En todo noviembre, 10.");
    expect(notaDeActivos(resumen({ uso_desde: "2026-11-20" }), AHORA)).toBe(
      "De 12 usuarios. En noviembre, desde el 20, 10.",
    );
    expect(notaDeActivos(resumen({ uso_desde: "2026-12-25" }), AHORA)).toBe("De 12 usuarios.");
    expect(notaDeActivos(resumen({ usuarios: 1 }), AHORA)).toBe("Por ahora sos el único usuario.");
  });

  it("las altas del mes, con su nombre si son pocas", () => {
    const altas = [
      usuario({ nombre: "Sofía Molina", alta: hace(10 * DIA) }),
      usuario({ nombre: "Ignacio Luna", alta: hace(3 * DIA) }),
      usuario(),
    ];
    expect(filasDelResumen(resumen(), altas, AHORA)[2]).toEqual({
      titulo: "Altas en diciembre",
      dato: "Sofía e Ignacio",
      n: 2,
    });
  });

  it("junta nombres como se dice", () => {
    expect(enLista([])).toBe("");
    expect(enLista(["Ana"])).toBe("Ana");
    expect(enLista(["Ana", "Hilda"])).toBe("Ana e Hilda");
    expect(enLista(["Ana", "Iara", "Bruno"])).toBe("Ana, Iara y Bruno");
    expect(enLista(["Ana", "Iara"])).toBe("Ana y Iara");
  });

  it("dice desde cuándo hay registro mientras no haya 30 días", () => {
    const dias = (n: number) => Array(n).fill({ dia: "2026-12-25", activos: 1 });
    expect(periodoDeActivos(dias(2), AHORA)).toBe("Desde el 25 de diciembre");
    expect(periodoDeActivos(dias(30), AHORA)).toBe("Últimos 30 días");
  });
});

describe("tareas", () => {
  const estados = (ts: TareaAdmin[]) =>
    Object.fromEntries(filasDeTareas(ts, AHORA).map((f) => [f.id, f.estado]));

  it("al día, con fallas, atrasada o sin datos", () => {
    expect(new Set(Object.values(estados(TODAS)))).toEqual(new Set(["Al día"]));
    expect(notaDeTareas(filasDeTareas(TODAS, AHORA))).toBe("Todas al día");
    const mal = [
      tarea("precios", { fallas: ["dolar: 500"] }),
      // dejó de correr: no llega a anotar que falló
      tarea("mercado_pago", { ultima_at: hace(90), ultima_ok_at: hace(90) }),
      tarea("binance", { ultima_at: null, ultima_ok_at: hace(90) }),
      tarea("cierre", { ultima_at: hace(DIA), ultima_ok_at: hace(DIA) }),
    ];
    expect(estados(mal)).toEqual({
      precios: "Con fallas",
      cierre: "Al día",
      mercado_pago: "Atrasada",
      binance: "Atrasada",
      nexo: "Sin datos",
      notificaciones: "Sin datos",
    });
    expect(notaDeTareas(filasDeTareas(mal, AHORA))).toBe("3 para revisar");
  });

  it("las notificaciones no se atrasan: si nadie carga nada, no sale ninguna", () => {
    const viejas = { ultima_at: hace(60 * DIA), ultima_ok_at: hace(60 * DIA) };
    const otras = TODAS.slice(0, -1);
    const quieta = [...otras, tarea("notificaciones", viejas)];
    expect(estados(quieta).notificaciones).toBe("Al día");
    expect(paraAtender([], filasDeTareas(quieta, AHORA), YO, AHORA)).toEqual([]);
    // tampoco si nunca salió una
    expect(estados(otras).notificaciones).toBe("Sin datos");
    expect(notaDeTareas(filasDeTareas(otras, AHORA))).toBe("Todas al día");
    const mal = filasDeTareas([...otras, tarea("notificaciones", { fallas: ["x"] })], AHORA);
    expect(notaDeTareas(mal)).toBe("Una para revisar");
    expect(paraAtender([], mal, YO, AHORA)[0]?.texto).toBe("La tarea «Notificaciones» tuvo fallas");
  });

  it("sin ninguna buena todavía", () => {
    const [f] = filasDeTareas([tarea("precios", { ultima_ok_at: null, fallas: ["x"] })], AHORA);
    expect(f?.ultima).toBe("Todavía ninguna");
  });
});

describe("para atender", () => {
  const bien = filasDeTareas(TODAS, AHORA);
  const textos = (us: UsuarioAdmin[], ts = bien) =>
    paraAtender(us, ts, YO, AHORA).map((p) => `${p.texto} | ${p.dato}`);

  it("nada si todo anda, y lo tuyo no cuenta", () => {
    expect(
      textos([usuario({ id: YO, aceptada_at: null, ultima_at: hace(40 * DIA) }), usuario()]),
    ).toEqual([]);
  });

  it("un mail sin leer, durante una semana", () => {
    const u = { mails_sin_leer: 1, mail_sin_leer_at: hace(DIA) };
    expect(textos([usuario(u)])).toEqual([
      "No se pudo leer un mail de Santander | Camila Torres, ayer 12:00",
    ]);
    expect(textos([usuario({ ...u, mail_sin_leer_at: hace(8 * DIA) })])).toEqual([]);
  });

  it("las tareas con fallas o atrasadas", () => {
    const ts = filasDeTareas(
      [...TODAS.slice(1), tarea("precios", { ultima_ok_at: null, fallas: ["x"] })],
      AHORA,
    );
    expect(textos([], ts)).toEqual([
      "La tarea «Precios del mercado» tuvo fallas | Todavía no anduvo ninguna vez",
    ]);
  });

  it("quién dejó de entrar; que no te muestre sus datos no es algo para atender", () => {
    expect(
      textos([
        usuario({ id: "a", nombre: "Sofía Molina", aceptada_at: null }),
        usuario({ id: "b", nombre: null, mail: "i@ejemplo.test", aceptada_at: null }),
        usuario({ id: "c", ultima_at: hace(23 * DIA) }),
        usuario({ id: "d", nombre: "Ana", ultima_at: null, alta: hace(20 * DIA) }),
      ]),
    ).toEqual([
      "Camila Torres no entra hace 23 días | Desde el 3 de diciembre",
      "Ana todavía no entró | Se dio de alta el 6 de diciembre",
    ]);
    const muchos = Array.from({ length: 5 }, (_, i) =>
      usuario({ id: `${i}`, ultima_at: hace(20 * DIA) }),
    );
    expect(textos(muchos)).toEqual(["5 usuarios no entran hace más de 14 días | "]);
  });
});

describe("uso", () => {
  it("las pantallas con su nombre del menú y cuánto es del teléfono", () => {
    const r = filasDePantallas([
      { pantalla: "mes", personas: 2, veces: 3, telefono: 1 },
      { pantalla: "persona", personas: 1, veces: 1, telefono: 1 },
    ]);
    expect(r.filas.map((f) => [f.pantalla, f.telefono])).toEqual([
      ["Gasto del mes", "33 %"],
      ["Compartido", "100 %"],
    ]);
    expect([r.total, r.telefono]).toEqual([4, 2]);
  });

  const carga = (mes: string, origen: string, cargados: number, en_30_dias = cargados) => ({
    mes,
    origen,
    cargados,
    en_30_dias,
  });

  it("cómo entran: lo que no llega solo es a mano", () => {
    const xs = comoEntran([
      carga("2026-12", "manual", 5),
      carga("2026-12", "inversiones", 1),
      carga("2026-12", "mail_santander", 3),
      carga("2026-11", "mercado_pago", 9, 1),
    ]);
    expect(xs.map((x) => [x.nombre, x.n, x.pct])).toEqual([
      ["A mano", 6, "60 %"],
      ["Por mail del banco", 3, "30 %"],
      ["Mercado Pago", 1, "10 %"],
      ["Apple Pay", 0, "0 %"],
    ]);
    expect(comoEntran([])[0]?.pct).toBe("0 %");
  });

  it("por mes, con los vacíos en cero", () => {
    const xs = cargasPorMes([carga("2026-10", "manual", 4), carga("2026-12", "manual", 2)], AHORA);
    expect(xs.map((x) => [x.label, x.value])).toEqual([
      ["oct", 4],
      ["nov", 0],
      ["dic", 2],
    ]);
    expect(xs[2]?.title).toBe("dic 2026, hasta hoy");
    expect(cargasPorMes([], AHORA)).toHaveLength(1);
  });
});

it("la base: las que más ocupan, las demás juntas y lo que queda del plan", () => {
  const MB = 1024 * 1024;
  const r = filasDeTablas([
    { tabla: null, filas: null, bytes: 25 * MB },
    ...Array.from({ length: 8 }, (_, i) => ({ tabla: `t_${i}`, filas: 10, bytes: (i + 1) * MB })),
  ]);
  expect(r.filas.map((f) => [f.tabla, f.filas, f.mb])).toEqual([
    ["T 7", 10, 8],
    ["T 6", 10, 7],
    ["T 5", 10, 6],
    ["T 4", 10, 5],
    ["T 3", 10, 4],
    ["T 2", 10, 3],
    ["Las demás", 20, 3],
  ]);
  expect([r.texto, r.pct]).toEqual(["25,0 MB de 500 MB del plan gratis", 5]);
});

it("las conexiones con su nombre", () => {
  expect(conexionesDe(usuario({ conexiones: ["mercado_pago", "santander"] }))).toBe(
    "Mercado Pago, Santander",
  );
  expect(conexionesDe(usuario())).toBe("Ninguna");
});
