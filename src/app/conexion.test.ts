import { expect, test } from "vitest";
import {
  type Aviso,
  type Buzon,
  cablesDe,
  conPago,
  delAviso,
  estadoDe,
  etiquetaDe,
  loQueLlego,
  pasoInicial,
  quePaso,
  recordado,
  recordar,
  ultimoDe,
} from "./conexion";

const AHORA = new Date(2026, 11, 22, 20, 0);
const hace = (min: number) => new Date(AHORA.getTime() - min * 60_000).toISOString();
const buzon = (b: Partial<Buzon> = {}): Buzon => ({
  clave: "9f3ac27be401",
  verificacion_link: null,
  verificacion_codigo: null,
  verificacion_de: null,
  verificacion_at: null,
  ultimo_at: null,
  sin_leer_at: null,
  created_at: hace(600),
  ...b,
});

const aviso = (resultado: string, a: Partial<Aviso> = {}): Aviso => ({
  id: "a1",
  llego_at: hace(1),
  a_mano: true,
  resultado,
  nombre: "Pan y Vino",
  fecha: "2026-12-21",
  monto: resultado === "otro" ? null : "12345.00",
  moneda: "ARS",
  ...a,
});
const nada = { pedido: null, aviso: null };

test("sin dirección o sin ningún aviso, falta conectar", () => {
  expect(estadoDe(null, AHORA)).toBe("sin");
  expect(estadoDe(buzon({ verificacion_at: hace(5) }), AHORA)).toBe("sin");
  expect(estadoDe(buzon({ ultimo_at: hace(5) }), AHORA)).toBe("conectado");
});

test("un aviso sin leer se avisa aunque después entre otro, y a los dos días se va", () => {
  expect(estadoDe(buzon({ sin_leer_at: hace(5) }), AHORA)).toBe("sin_leer");
  expect(estadoDe(buzon({ sin_leer_at: hace(60), ultimo_at: hace(5) }), AHORA)).toBe("sin_leer");
  expect(estadoDe(buzon({ sin_leer_at: hace(3 * 1440), ultimo_at: hace(5) }), AHORA)).toBe(
    "conectado",
  );
  // el último que llegó, aunque sea viejo
  expect(estadoDe(buzon({ sin_leer_at: hace(3 * 1440), ultimo_at: hace(9000) }), AHORA)).toBe(
    "sin_leer",
  );
});

test("abre donde lo dejaste: lo que dice la base y, si confirmaste, lo que recuerda el navegador", () => {
  expect(pasoInicial(null, null)).toBe("banco");
  expect(pasoInicial(buzon(), null)).toBe("conectar");
  expect(pasoInicial(buzon(), "pedido")).toBe("pedido");
  const pedido = buzon({ verificacion_at: hace(5) });
  expect(pasoInicial(pedido, null)).toBe("confirmar");
  expect(pasoInicial(pedido, "pedido")).toBe("confirmar");
  expect(pasoInicial(pedido, "filtrado")).toBe("filtrado");
  expect(pasoInicial(pedido, "probando")).toBe("probando");
});

test("lo recordado vale solo para la misma dirección", () => {
  const b = buzon();
  expect(recordado(b, recordar(b.clave, "probar"))).toBe("probar");
  expect(recordado(buzon({ clave: "000000000000" }), recordar(b.clave, "probar"))).toBeNull();
  expect(recordado(null, recordar(b.clave, "probar"))).toBeNull();
  expect(recordado(b, `${b.clave}:cualquiera`)).toBeNull();
  expect(recordado(b, null)).toBeNull();
});

test("el pedido de Gmail avanza una vez: al volver atrás no empuja de nuevo, uno nuevo sí", () => {
  const b = buzon({ verificacion_at: hace(5) });
  const yaVisto = { ...nada, pedido: b.verificacion_at };
  expect(loQueLlego(b, [], "pedido", nada)).toBe("pedido");
  expect(loQueLlego(b, [], "conectar", nada)).toBe("pedido");
  expect(loQueLlego(b, [], "conectar", yaVisto)).toBeNull();
  expect(loQueLlego(buzon({ verificacion_at: hace(1) }), [], "conectar", yaVisto)).toBe("pedido");
  expect(loQueLlego(b, [], "filtro", nada)).toBeNull();
  expect(loQueLlego(buzon(), [], "pedido", nada)).toBeNull();
});

test("el primer pago termina la conexión desde cualquier paso, y una sola vez", () => {
  const b = buzon({ ultimo_at: hace(0) });
  expect(loQueLlego(b, [], "probando", nada)).toBe("aviso");
  expect(loQueLlego(b, [], "confirmar", nada)).toBe("aviso");
  expect(loQueLlego(b, [aviso("otro")], "probando", nada)).toBe("aviso");
  expect(loQueLlego(b, [], "recien", nada)).toBeNull();
});

test("un mail que no es de un pago se dice una vez, y solo mientras probás", () => {
  const otro = [aviso("otro")];
  expect(loQueLlego(buzon(), otro, "probando", nada)).toBe("noes");
  expect(loQueLlego(buzon(), otro, "noes", { ...nada, aviso: "a1" })).toBeNull();
  expect(loQueLlego(buzon(), otro, "filtrado", nada)).toBeNull();
});

test("qué pasó con lo que se leyó, de uno o de varios", () => {
  const nuevo = aviso("a_confirmar");
  const repetido = aviso("repetido");
  expect(quePaso([nuevo])).toBe("Quedó en Confirmaciones.");
  expect(quePaso([repetido])).toBe("Ya lo tenías cargado: no se suma de nuevo.");
  expect(quePaso([nuevo, repetido, nuevo])).toBe(
    "Quedaron 2 en Confirmaciones. Uno ya lo tenías cargado: no se suma de nuevo.",
  );
  expect(quePaso([repetido, repetido])).toBe("2 ya los tenías cargados: no se suman de nuevo.");
  expect(quePaso([aviso("fijo")])).toBe("");
  expect(conPago([nuevo, aviso("otro")])).toEqual([nuevo]);
  expect([nuevo, repetido, aviso("otro")].map(etiquetaDe)).toEqual([
    null,
    "Ya estaba",
    "No es un pago",
  ]);
});

test("los cables se acercan y se enchufan con cada paso", () => {
  const estados = (...a: Parameters<typeof cablesDe>) => cablesDe(...a).map((c) => c.state);
  expect(estados("banco", null)).toEqual(["far", "far"]);
  expect(estados("confirmar", null)).toEqual(["far", "near"]);
  expect(estados("confirmar", "union")).toEqual(["far", "joined"]);
  expect(estados("filtrado", null)).toEqual(["far", "joined"]);
  expect(estados("probar", null)).toEqual(["near", "joined"]);
  expect(estados("probando", "aviso")).toEqual(["joined", "joined"]);
  expect(estados("recien", null)).toEqual(["joined", "joined"]);
  expect(cablesDe("pedido", null)[1].waiting).toBe(true);
  expect(cablesDe("pedido", "pedido")[1].waiting).toBe(false);
  expect(cablesDe("probando", null)[0].waiting).toBe(true);
});

test("cuándo llegó, en palabras", () => {
  const el = (d: number, h: number, m: number) => new Date(2026, 11, d, h, m).toISOString();
  expect(delAviso(el(22, 19, 10), AHORA)).toBe("de hoy a las 19:10");
  expect(delAviso(el(21, 9, 5), AHORA)).toBe("de ayer a las 9:05");
  expect(delAviso(el(20, 9, 5), AHORA)).toBe("del domingo 20");
  expect(delAviso(el(3, 9, 5), AHORA)).toBe("del 3 dic");
  expect(ultimoDe(null, AHORA)).toBe("Sin conectar");
  expect(ultimoDe(buzon(), AHORA)).toBe("Falta terminar");
  expect(ultimoDe(buzon({ ultimo_at: el(22, 17, 2) }), AHORA)).toBe("Hoy 17:02");
  expect(ultimoDe(buzon({ sin_leer_at: el(22, 17, 2) }), AHORA)).toBe("Un aviso sin leer");
});
