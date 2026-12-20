import { describe, expect, it } from "vitest";
import type { Fila } from "../../data";
import { money, toDecimalString } from "../../domain";
import type { Lectura } from "./arca";
import {
  aliasDe,
  asiQueda,
  cambioDeCategoria,
  cambiosDeEdicion,
  cambiosDeNueva,
  casoDe,
  categoriaPara,
  clienteDe,
  enMoneda,
  enPesos,
  mesDeRecategorizar,
  netoEnPesos,
  siguienteNumero,
  tasaIibb,
  textoTasa,
  ultimos12,
  usoDelTope,
  yaCargada,
} from "./factura";

// Datos de muestra, ninguno real.
function factura(o: Partial<Fila<"facturas">>): Fila<"facturas"> {
  return {
    id: "f1",
    cliente_id: "c1",
    tipo: "C",
    numero: 1,
    descripcion: "Diseño",
    fecha: "2026-10-09",
    fecha_cobro: "2026-10-09",
    monto: "1000000.00000000",
    moneda: "ARS",
    tipo_cambio: null,
    medio_id: null,
    impuestos: "32570.00000000",
    razon_social: "PAMPA LABS S.R.L.",
    cuit: "30711111118",
    nota: null,
    origen: "manual",
    origen_ref: null,
    created_at: "2026-10-09T12:00:00.000Z",
    ...o,
  };
}
const cliente = (id: string, nombre: string): Fila<"clientes"> => ({
  id,
  nombre,
  pais: null,
  borrado_at: null,
  origen: "manual",
  origen_ref: null,
  created_at: "2026-01-01T00:00:00.000Z",
});

const facturas = [
  factura({ id: "a", numero: 13 }),
  factura({ id: "b", numero: 12, fecha: "2026-08-10", monto: "604000", impuestos: "19674.70" }),
  factura({
    id: "e",
    tipo: "E",
    numero: 4,
    fecha: "2026-09-22",
    monto: "1400",
    moneda: "USD",
    tipo_cambio: "1460",
    impuestos: "0",
    cliente_id: "c2",
    razon_social: "BRIGHTSIDE STUDIO LLC",
    cuit: "55000002126",
  }),
  factura({ id: "viejo", numero: 2, fecha: "2025-11-20", monto: "500000" }),
];
const clientes = [cliente("c1", "Pampa Labs"), cliente("c2", "Brightside Studio")];
const fac = (i: number) => facturas[i] as Fila<"facturas">;
const cli = (i: number) => clientes[i] as Fila<"clientes">;

describe("montos", () => {
  it("la E va en pesos al dólar del cobro; en dólares solo cuentan las E", () => {
    expect(enPesos(fac(2))).toEqual(money("2044000", "ARS"));
    expect(enMoneda(fac(0), "USD")).toBeNull();
    expect(enMoneda(fac(2), "USD")).toEqual(money("1400", "USD"));
  });

  it("los últimos 12 meses incluyen el mes y los 11 anteriores", () => {
    expect(ultimos12(facturas, "2026-12")).toEqual(money("3648000", "ARS"));
    expect(ultimos12(facturas, "2026-10")).toEqual(money("4148000", "ARS"));
    expect(ultimos12(facturas, "2027-11")).toEqual(money("0", "ARS"));
  });
});

describe("monotributo", () => {
  it("la categoría que alcanza y el uso del tope", () => {
    expect(categoriaPara(money("8000000", "ARS"))).toBe("A");
    expect(categoriaPara(money("12009410.46", "ARS"))).toBe("B");
    expect(categoriaPara(money("200000000", "ARS"))).toBeNull();
    expect(usoDelTope(money("6004705.23", "ARS"), "A")).toBe(50);
  });
});

describe("Ingresos Brutos", () => {
  it("toma la alícuota de la última C que pagó", () => {
    const t = tasaIibb(facturas);
    expect(t).not.toBeNull();
    expect(t && textoTasa(t)).toBe("3,26");
  });
  it("la C paga, la E no; el neto de la E va en pesos", () => {
    const t = tasaIibb(facturas);
    expect(netoEnPesos(money("1120000", "ARS"), "C", null, t)).toEqual(money("1083521.60", "ARS"));
    expect(netoEnPesos(money("1600", "USD"), "E", "1505", t)).toEqual(money("2408000", "ARS"));
  });
});

describe("números y clientes", () => {
  it("cada tipo lleva su numeración", () => {
    expect(siguienteNumero(facturas, "C")).toBe(14);
    expect(siguienteNumero(facturas, "E")).toBe(5);
    expect(siguienteNumero([], "E")).toBe(1);
  });
  it("encuentra la repetida, salvo la que estás editando", () => {
    expect(yaCargada(facturas, "C", 13)?.id).toBe("a");
    expect(yaCargada(facturas, "C", 13, "a")).toBeNull();
  });
  it("el cliente sale del CUIT en una C y de la razón social en una E", () => {
    expect(
      clienteDe({ tipo: "C", cuit: "30711111118", razonSocial: "OTRO NOMBRE" }, facturas, clientes)
        ?.id,
    ).toBe("c1");
    expect(
      clienteDe(
        { tipo: "E", cuit: "55000002126", razonSocial: "Brightside Studio LLC" },
        facturas,
        clientes,
      )?.id,
    ).toBe("c2");
    expect(
      clienteDe(
        { tipo: "C", cuit: "27389124553", razonSocial: "MÁRQUEZ SOFÍA BELÉN" },
        facturas,
        clientes,
      ),
    ).toBeNull();
  });
  it("arma cómo le decís a un cliente nuevo", () => {
    expect(aliasDe("MÁRQUEZ SOFÍA BELÉN", "27389124553")).toBe("Sofía Márquez");
    expect(aliasDe("CALVO COSTA MATIAS GASTON", "20430816560")).toBe("Matias Calvo");
    expect(aliasDe("PEREZ JUAN", "20111111112")).toBe("Juan Perez");
    expect(aliasDe("PAMPA LABS S.R.L.", "30711111118")).toBe("Pampa Labs");
    expect(aliasDe("BRIGHTSIDE STUDIO LLC", "55000002126")).toBe("Brightside Studio");
    expect(aliasDe("ESTUDIO DE DISEÑO SUR S.A.", "30711111118")).toBe("Estudio de Diseño Sur");
  });
});

describe("guardar", () => {
  const base = {
    tipo: "C" as const,
    numero: 14,
    fecha: "2026-12-14",
    cobro: "2026-12-14",
    monto: money("1120000", "ARS"),
    descripcion: " Diseño de la app ",
    cuit: "27389124553",
    razonSocial: "MÁRQUEZ SOFÍA BELÉN",
    dolar: null,
    medio: null,
    nota: "",
    tasa: tasaIibb(facturas),
  };

  it("un cliente nuevo va antes que su factura, en la misma tanda", () => {
    const { cambios, factura: f } = cambiosDeNueva(
      { ...base, cliente: { nuevo: "Sofía Márquez", pais: null } },
      new Date("2026-12-14T15:00:00Z"),
    );
    expect(cambios.map((c) => `${c.tipo} ${c.tabla}`)).toEqual([
      "crear clientes",
      "crear facturas",
    ]);
    const c = cambios[0];
    expect(c?.tipo === "crear" && c.fila).toMatchObject({
      nombre: "Sofía Márquez",
      origen: "manual",
    });
    expect(f).toMatchObject({
      cliente_id: c?.tipo === "crear" ? (c.fila as Fila<"clientes">).id : "",
      monto: "1120000.00",
      impuestos: "36478.40",
      descripcion: "Diseño de la app",
      tipo_cambio: null,
      nota: null,
      fecha_cobro: "2026-12-14",
    });
  });

  it("con un cliente que existe, solo la factura; una E sin Ingresos Brutos y con su dólar", () => {
    const { cambios, factura: f } = cambiosDeNueva({
      ...base,
      tipo: "E",
      numero: 5,
      monto: money("1600", "USD"),
      dolar: "1505",
      cliente: { id: "c2" },
    });
    expect(cambios).toHaveLength(1);
    expect(f).toMatchObject({
      cliente_id: "c2",
      moneda: "USD",
      tipo_cambio: "1505",
      impuestos: "0.00",
    });
  });

  it("el cobro nunca queda antes de la factura", () => {
    const { factura: f } = cambiosDeNueva({ ...base, cobro: "2026-12-01", cliente: { id: "c1" } });
    expect(f.fecha_cobro).toBe("2026-12-14");
  });

  it("al editar, los impuestos siguen la alícuota de esa factura", () => {
    const antes = fac(1);
    const [c] = cambiosDeEdicion(antes, {
      ...base,
      numero: 12,
      fecha: antes.fecha,
      cobro: antes.fecha,
      monto: money("1208000", "ARS"),
      clienteId: "c1",
    });
    expect(c?.tipo === "editar" && (c.despues as Fila<"facturas">).impuestos).toBe("39349.40");
  });
});

describe("asiQueda", () => {
  it("una C: Ingresos Brutos, el mes del cobro, el año y el tope", () => {
    const l = asiQueda({
      tipo: "C",
      monto: money("1120000", "ARS"),
      dolar: null,
      fecha: "2026-12-14",
      cobro: "2026-12-14",
      hoy: "2026-12-14",
      medio: null,
      otras: facturas,
      tasa: tasaIibb(facturas),
      categoria: "A",
    });
    expect(
      l.map((x) => [x.label, typeof x.value === "string" ? x.value : toDecimalString(x.value)]),
    ).toEqual([
      ["Cobrás", "1120000.00"],
      ["Ingresos Brutos, 3,26 %", "-36478.40"],
      ["Va a", "Ingresos de diciembre, cobrada hoy"],
      ["Facturado en 2026", "4768000.00"],
      ["Tope de la categoría A", "Usás el 40 %"],
    ]);
  });
  it("una E: en pesos al dólar del cobro y sin Ingresos Brutos", () => {
    const l = asiQueda({
      tipo: "E",
      monto: money("1600", "USD"),
      dolar: "1505",
      fecha: "2026-12-14",
      cobro: "2027-01-05",
      hoy: "2026-12-14",
      medio: "Santander",
      otras: [],
      tasa: null,
      categoria: null,
    });
    expect(
      l.map((x) => (typeof x.value === "string" ? x.value : toDecimalString(x.value))),
    ).toEqual([
      "1600.00",
      "2408000.00",
      "No paga, es exportación",
      "Ingresos de enero 2027, en Santander",
      "2408000.00",
      "Usás el 20 %",
    ]);
  });
});

describe("casoDe", () => {
  const ok = leerFacturaDe("ok", "coincide", "C");
  it("se guarda sola solo si todo cierra", () => {
    expect(casoDe(ok, cli(0), null)).toBe("directo");
    expect(casoDe({ ...ok, qr: "sin" }, cli(0), null)).toBe("confirmar");
    expect(casoDe(ok, null, null)).toBe("nueva");
    expect(casoDe(leerFacturaDe("ok", "coincide", "E"), cli(1), null)).toBe("e");
    expect(casoDe(ok, cli(0), fac(0))).toBe("repetida");
    expect(casoDe(leerFacturaDe("falta", "sin", "C"), null, null)).toBe("falta");
    expect(casoDe(leerFacturaDe("no-arca", "sin", null), null, null)).toBe("no-arca");
  });
});

function leerFacturaDe(
  estado: Lectura["estado"],
  qr: Lectura["qr"],
  tipo: "C" | "E" | null,
): Lectura {
  return {
    estado,
    qr,
    faltan: [],
    imagen: false,
    otroComprobante: null,
    emisor: null,
    f: {
      tipo,
      puntoDeVenta: 1,
      numero: 14,
      fecha: "2026-12-14",
      cuit: null,
      razonSocial: null,
      pais: null,
      descripcion: null,
      monto: null,
      moneda: null,
      dolarArca: null,
    },
  };
}

describe("recategorización", () => {
  it("es en febrero o en agosto", () => {
    expect(mesDeRecategorizar(12)).toBe("febrero");
    expect(mesDeRecategorizar(1)).toBe("febrero");
    expect(mesDeRecategorizar(2)).toBe("agosto");
    expect(mesDeRecategorizar(7)).toBe("agosto");
    expect(mesDeRecategorizar(8)).toBe("febrero");
  });
  it("dice si bajás, subís o seguís", () => {
    expect(cambioDeCategoria(money("7390250", "ARS"), "B")).toEqual({ cambio: "baja", a: "A" });
    expect(cambioDeCategoria(money("15000000", "ARS"), "B")).toEqual({ cambio: "queda", a: "B" });
    expect(cambioDeCategoria(money("20000000", "ARS"), "B")).toEqual({ cambio: "sube", a: "C" });
    expect(cambioDeCategoria(money("200000000", "ARS"), "K")).toEqual({ cambio: "sube", a: null });
  });
});
