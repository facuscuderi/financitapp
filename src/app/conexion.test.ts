import { expect, test } from "vitest";
import type { Fila } from "../data/tablas";
import {
  type Buzon,
  cablesDe,
  delAviso,
  estadoDe,
  loQueLlego,
  movimientoDelAviso,
  pasoInicial,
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
  expect(pasoInicial(pedido, "filtro")).toBe("filtro");
  expect(pasoInicial(pedido, "aviso")).toBe("aviso");
});

test("lo recordado vale solo para la misma dirección", () => {
  const b = buzon();
  expect(recordado(b, recordar(b.clave, "aviso"))).toBe("aviso");
  expect(recordado(buzon({ clave: "000000000000" }), recordar(b.clave, "aviso"))).toBeNull();
  expect(recordado(null, recordar(b.clave, "aviso"))).toBeNull();
  expect(recordado(b, `${b.clave}:cualquiera`)).toBeNull();
  expect(recordado(b, null)).toBeNull();
});

test("el pedido de Gmail avanza una vez: al volver atrás no empuja de nuevo, uno nuevo sí", () => {
  const b = buzon({ verificacion_at: hace(5) });
  expect(loQueLlego(b, "pedido", null)).toBe("pedido");
  expect(loQueLlego(b, "conectar", null)).toBe("pedido");
  expect(loQueLlego(b, "conectar", b.verificacion_at)).toBeNull();
  expect(loQueLlego(buzon({ verificacion_at: hace(1) }), "conectar", b.verificacion_at)).toBe(
    "pedido",
  );
  expect(loQueLlego(b, "filtro", null)).toBeNull();
  expect(loQueLlego(buzon(), "pedido", null)).toBeNull();
});

test("el primer aviso termina la conexión desde cualquier paso, y una sola vez", () => {
  const b = buzon({ ultimo_at: hace(0) });
  expect(loQueLlego(b, "aviso", null)).toBe("aviso");
  expect(loQueLlego(b, "confirmar", null)).toBe("aviso");
  expect(loQueLlego(b, "recien", null)).toBeNull();
});

test("los cables se acercan y se enchufan con cada paso", () => {
  const estados = (...a: Parameters<typeof cablesDe>) => cablesDe(...a).map((c) => c.state);
  expect(estados("banco", null)).toEqual(["far", "far"]);
  expect(estados("confirmar", null)).toEqual(["far", "near"]);
  expect(estados("confirmar", "union")).toEqual(["far", "joined"]);
  expect(estados("aviso", null)).toEqual(["near", "joined"]);
  expect(estados("aviso", "aviso")).toEqual(["joined", "joined"]);
  expect(estados("recien", null)).toEqual(["joined", "joined"]);
  expect(cablesDe("pedido", null)[1].waiting).toBe(true);
  expect(cablesDe("pedido", "pedido")[1].waiting).toBe(false);
});

test("el primer aviso muestra su movimiento, si dejó uno", () => {
  const mov = (m: Partial<Fila<"movimientos">>) => m as Fila<"movimientos">;
  const suyo = mov({ origen: "mail_santander", created_at: hace(0.1) });
  expect(
    movimientoDelAviso([mov({ origen: "mercado_pago", created_at: hace(0) }), suyo], hace(0)),
  ).toBe(suyo);
  expect(
    movimientoDelAviso([mov({ origen: "mail_santander", created_at: hace(300) })], hace(0)),
  ).toBeNull();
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
