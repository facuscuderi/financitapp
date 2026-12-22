import { describe, expect, it } from "vitest";
import { type Catalogo, type Persona, VOS } from "./formulario";
import { alternar, esDe, leyenda, pagadoPor, type Quien } from "./quien";

const p = (id: string) => ({ id, nombre: id }) as Persona;
const cat: Catalogo = { personas: [p("agus"), p("mama"), p("papa")], medios: [], cierres: [] };
const mio: Quien = { quien: VOS, rep: "mio", con: [] };
const tocar = (q: Quien, ...ids: string[]) => ids.reduce((s, id) => alternar(s, id, cat).q, q);

describe("quién pagó y de quién es", () => {
  it("si pagaste vos, tocar personas arma el reparto", () => {
    expect(esDe(mio, cat)).toEqual([VOS]);
    expect(tocar(mio, "agus")).toEqual({ quien: VOS, rep: "mitad", con: ["agus"] });
    expect(tocar(mio, "agus", VOS)).toEqual({ quien: VOS, rep: "otro", con: ["agus"] });
    expect(tocar(mio, "agus", "mama")).toEqual({
      quien: VOS,
      rep: "varios",
      con: ["agus", "mama"],
    });
    expect(tocar(mio, "agus", "mama", "mama")).toEqual(tocar(mio, "agus"));
    expect(tocar(mio, "agus", "agus")).toEqual(mio);
  });

  it("nunca queda sin nadie, y «todo de otro» es de una sola persona", () => {
    expect(tocar(mio, VOS)).toEqual(mio);
    expect(tocar(mio, "agus", VOS, "agus")).toEqual(mio);
    // sumar a otra a algo que era todo de Agus te vuelve a incluir
    expect(tocar(mio, "agus", VOS, "mama")).toEqual({
      quien: VOS,
      rep: "varios",
      con: ["agus", "mama"],
    });
    const tres = tocar(mio, "agus", "mama");
    expect(alternar(tres, VOS, cat)).toEqual({
      q: tres,
      nota: "Entre varios, tu parte va siempre",
    });
    const mitad = tocar(mio, "agus");
    expect(alternar(mitad, VOS, cat, true)).toEqual({
      q: mitad,
      nota: "En un fijo, tu parte va siempre",
    });
  });

  it("si pagó otra persona, tu parte va siempre y dividir la incluye", () => {
    const deAgus = pagadoPor(mio, "agus", cat);
    expect(deAgus).toEqual({ quien: "agus", rep: "mio", con: [] });
    expect(alternar(deAgus, VOS, cat).q).toEqual(deAgus);
    expect(tocar(deAgus, "agus")).toEqual({ quien: "agus", rep: "mitad", con: [] });
    expect(tocar(deAgus, "mama")).toEqual({ quien: "agus", rep: "varios", con: ["mama"] });
    expect(tocar(deAgus, "mama", "mama")).toEqual({ quien: "agus", rep: "mitad", con: [] });
    expect(tocar(deAgus, "mama", "agus")).toEqual(deAgus);
    expect(alternar(tocar(deAgus, "agus"), VOS, cat).nota).toBe(
      "Lo pagó agus: tu parte va siempre",
    );
  });

  it("cambiar quién pagó respeta el reparto", () => {
    const mitad = tocar(mio, "mama");
    expect(pagadoPor(mitad, "mama", cat)).toEqual({ quien: "mama", rep: "mitad", con: [] });
    expect(pagadoPor(mitad, "agus", cat)).toEqual({ quien: "agus", rep: "mitad", con: [] });
    // de vuelta a vos, la mitad sigue siendo con mamá y no con la primera de la lista
    expect(pagadoPor(pagadoPor(mitad, "mama", cat), VOS, cat)).toEqual(mitad);
    expect(pagadoPor(tocar(mio, "agus", VOS), "agus", cat).rep).toBe("mio");
    const tres = tocar(mio, "agus", "mama");
    expect(pagadoPor(tres, "agus", cat)).toEqual({ quien: "agus", rep: "varios", con: ["mama"] });
    expect(esDe(pagadoPor(tres, "papa", cat), cat)).toHaveLength(4);
  });

  it("la leyenda dice cómo queda", () => {
    expect(leyenda(mio, cat)).toBe("Todo tuyo");
    expect(leyenda(tocar(mio, "agus"), cat)).toBe("Mitad y mitad con agus");
    expect(leyenda(tocar(mio, "agus", VOS), cat)).toBe("Todo de agus, te lo debe");
    expect(leyenda(tocar(mio, "agus", "mama"), cat)).toBe("Entre 3, en partes iguales");
    expect(leyenda(pagadoPor(mio, "agus", cat), cat)).toBe("Todo tuyo, se lo debés a agus");
  });
});
