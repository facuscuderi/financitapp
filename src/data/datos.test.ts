import { describe, expect, it } from "vitest";
import { splitDecimal } from "../app/ds/format";
import { money } from "../domain";
import { aplicarALista, borrar, crear, editar, inverso, inversos } from "./cambios";
import { cumple, type Filtro, ordenar, paginasDe, todasLasPaginas } from "./lista";
import { dinero, mesDeImpactoDe, miParteDeMovimiento, repartoDe } from "./motor";
import { type Fila, selectDe } from "./tablas";

const mov = (id: string, cambios: Partial<Fila<"movimientos">> = {}): Fila<"movimientos"> => ({
  id,
  tipo: "gasto",
  descripcion: `Gasto ${id}`,
  fecha: "2026-12-14",
  hora: null,
  monto: "11600.00000000",
  moneda: "ARS",
  medio_id: null,
  pagado_por: null,
  reparto: "mio",
  reparto_con: [],
  solo_mio: null,
  es_daily: false,
  mes_impacto: "2026-12",
  estado: "a_confirmar",
  origen: "mail_mp",
  origen_ref: null,
  nota: null,
  operacion_id: null,
  canal: null,
  created_at: "2026-12-14T18:25:00Z",
  ...cambios,
});

const pendientes: Filtro<"movimientos"> = {
  eq: { estado: "a_confirmar" },
  orden: [["fecha", "desc"]],
};

describe("tablas", () => {
  it("lee la plata como texto y no pide owner_id", () => {
    const s = selectDe("movimientos");
    expect(s).toContain("monto::text");
    expect(s).not.toContain("owner_id");
    expect(selectDe("operaciones")).toContain("cantidad::text");
  });
});

describe("las páginas de una lista", () => {
  /** Una tabla de `total` filas que contesta como la API, y cuántos pedidos hubo a la vez. */
  function tabla(total: number) {
    const pedidos: number[] = [];
    let abiertos = 0;
    let aLaVez = 0;
    const pedir = async (desde: number, hasta: number) => {
      pedidos.push(desde);
      abiertos += 1;
      aLaVez = Math.max(aLaVez, abiertos);
      // la primera es la que más tarda: el orden no puede salir de cuál llega antes
      await new Promise((r) => setTimeout(r, desde === 0 ? 10 : 1));
      abiertos -= 1;
      const n = Math.max(0, Math.min(total, hasta + 1) - desde);
      return Array.from({ length: n }, (_, i) => desde + i);
    };
    return { pedir, pedidos, maximo: () => aLaVez };
  }
  const filas = (n: number) => Array.from({ length: n }, (_, i) => i);

  it("pide juntas las que se esperan y las deja en orden", async () => {
    const t = tabla(2311);
    expect(await todasLasPaginas(t.pedir, 3)).toEqual(filas(2311));
    expect(t.pedidos).toEqual([0, 1000, 2000]);
    expect(t.maximo()).toBe(3);
  });

  it("si hay más de las que se esperaban, sigue hasta el final", async () => {
    const t = tabla(3500);
    expect(await todasLasPaginas(t.pedir, 2)).toEqual(filas(3500));
    expect(t.pedidos).toEqual([0, 1000, 2000, 3000]);
  });

  it("si hay menos, o la última viene justa, no falta ni sobra nada", async () => {
    for (const total of [0, 5, 1000, 2000])
      for (const juntas of [1, 2, 3])
        expect(await todasLasPaginas(tabla(total).pedir, juntas)).toEqual(filas(total));
  });

  it("si una falla, falla la lista entera", async () => {
    const pedir = async (desde: number) => {
      if (desde === 1000) throw new Error("sin red");
      return filas(1000);
    };
    await expect(todasLasPaginas(pedir, 3)).rejects.toThrow("sin red");
  });

  it("cuántas juntas: las de la última vez, o las que se esperan", () => {
    expect(paginasDe(undefined, 3)).toBe(3);
    expect(paginasDe(0, 3)).toBe(1);
    expect(paginasDe(999, 3)).toBe(1);
    expect(paginasDe(1000, 1)).toBe(2);
    expect(paginasDe(2311, 1)).toBe(3);
  });
});

describe("lista", () => {
  it("cumple: eq, null, en y rangos", () => {
    expect(cumple(mov("a"), pendientes)).toBe(true);
    expect(cumple(mov("a", { estado: "confirmado" }), pendientes)).toBe(false);
    expect(cumple(mov("a"), { eq: { pagado_por: null } })).toBe(true);
    expect(cumple(mov("a"), { en: { origen: ["mail_modo", "mail_mp"] } })).toBe(true);
    expect(
      cumple(mov("a"), { desde: { mes_impacto: "2026-12" }, hasta: { mes_impacto: "2027-04" } }),
    ).toBe(true);
    expect(cumple(mov("a"), { desde: { mes_impacto: "2027-01" } })).toBe(false);
  });

  it("cumple: distinto de, y null como en la base", () => {
    expect(cumple(mov("a"), { no: { pagado_por: null } })).toBe(false);
    expect(cumple(mov("a", { pagado_por: "agustina" }), { no: { pagado_por: null } })).toBe(true);
    expect(cumple(mov("a"), { no: { reparto: "mitad" } })).toBe(true);
    expect(cumple(mov("a", { reparto: "mitad" }), { no: { reparto: "mitad" } })).toBe(false);
    // `neq` en la base deja afuera los null
    expect(cumple(mov("a"), { no: { hora: "10:00:00" } })).toBe(false);
  });

  it("ordena como la base: por las columnas, la clave al final y nulls al final", () => {
    const filas = [mov("b", { fecha: "2026-12-10" }), mov("c", { hora: "10:00" }), mov("a")];
    const r = ordenar("movimientos", filas, {
      orden: [
        ["fecha", "desc"],
        ["hora", "desc"],
      ],
    });
    expect(r.map((f) => f.id)).toEqual(["c", "a", "b"]);
    expect(ordenar("movimientos", filas, { orden: [["fecha", "desc"]], limite: 1 })).toHaveLength(
      1,
    );
  });
});

describe("cambios", () => {
  it("crear entra si cumple el filtro y en su lugar", () => {
    const filas = [mov("a", { fecha: "2026-12-15" }), mov("b", { fecha: "2026-12-10" })];
    const r = aplicarALista(
      filas,
      pendientes,
      crear("movimientos", mov("c", { fecha: "2026-12-12" })),
    );
    expect(r.map((f) => f.id)).toEqual(["a", "c", "b"]);
    const fuera = aplicarALista(
      filas,
      pendientes,
      crear("movimientos", mov("d", { estado: "confirmado" })),
    );
    expect(fuera).toBe(filas);
  });

  it("editar saca la fila de una lista y la pone en otra", () => {
    const a = mov("a");
    const c = editar("movimientos", a, { estado: "confirmado" });
    expect(aplicarALista([a], pendientes, c)).toEqual([]);
    expect(aplicarALista([], { eq: { estado: "confirmado" } }, c)).toEqual([
      { ...a, estado: "confirmado" },
    ]);
  });

  it("borrar y deshacer vuelven a la misma lista", () => {
    const filas = [mov("a"), mov("b", { fecha: "2026-12-01" })];
    const c = borrar("movimientos", filas[0] as Fila<"movimientos">);
    const sin = aplicarALista(filas, pendientes, c);
    expect(sin.map((f) => f.id)).toEqual(["b"]);
    expect(aplicarALista(sin, pendientes, inverso(c))).toEqual(filas);
  });

  it("los inversos de una tanda van al revés", () => {
    const a = mov("a");
    const tanda = [crear("movimientos", a), editar("movimientos", a, { nota: "x" })];
    expect(inversos(tanda).map((c) => c.tipo)).toEqual(["editar", "borrar"]);
  });
});

describe("motor", () => {
  it("el texto de la base pasa a Money exacto", () => {
    expect(dinero("11600.00000000", "ARS")).toEqual(money("11600", "ARS"));
    expect(dinero("0.00012345", "BTC").amount).toBe(12345n);
    expect(() => dinero("1", "EUR")).toThrow();
  });

  it("el reparto y tu parte salen del motor", () => {
    expect(repartoDe({ reparto: "mitad", reparto_con: ["agos"], pagado_por: null })).toEqual({
      tipo: "mitad",
      con: "agos",
    });
    const m = mov("a", { monto: "20000.00000000", reparto: "mitad", reparto_con: ["agos"] });
    expect(miParteDeMovimiento(m)).toEqual(money("10000", "ARS"));
    const deOtro = mov("b", { reparto: "otro", reparto_con: ["agos"] });
    expect(miParteDeMovimiento(deOtro).amount).toBe(0n);
  });

  it("mes de impacto con el medio de la base y su calendario", () => {
    const visa: Fila<"medios_de_pago"> = {
      id: "visa",
      nombre: "Visa Galicia",
      tipo: "credito",
      banco: "Galicia",
      dia_cierre: 24,
      cierre_ultimo: null,
      dia_vencimiento: 5,
      orden: 0,
      borrado_at: null,
      cuenta_id: null,
      created_at: "",
    };
    // cierra el 24, pero ese día no abren los bancos: el 23 todavía entra en enero
    expect(mesDeImpactoDe("2026-12-23", visa)).toBe("2027-01");
    expect(mesDeImpactoDe("2026-12-24", visa)).toBe("2027-02");
    const cierre = {
      medio_id: "visa",
      mes: "2026-12",
      cierre: "2026-12-26",
      vencimiento: null,
      created_at: "",
    };
    expect(mesDeImpactoDe("2026-12-25", visa, [cierre])).toBe("2027-01");
    expect(mesDeImpactoDe("2026-12-25", undefined, [], "agustina")).toBe("2027-01");
  });
});

describe("formato exacto", () => {
  it("parte un decimal sin pasar por float", () => {
    expect(splitDecimal("-9007199254740993.25", 2)).toEqual({
      neg: true,
      int: "9.007.199.254.740.993",
      dec: "25",
    });
    expect(splitDecimal("-0.00", 2).neg).toBe(false);
    expect(splitDecimal("11600", 2)).toEqual({ neg: false, int: "11.600", dec: "00" });
  });
});
