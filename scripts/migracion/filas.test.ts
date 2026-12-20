import { describe, expect, it } from "vitest";
import type { Carga } from "./armar";
import { filasDeCarga, uuidDe } from "./filas";
import { esDeLaMigracion } from "./supabase";

const OWNER = "00000000-0000-4000-8000-000000000001";

const carga: Carga = {
  personas: [
    {
      ref: "persona:agustina",
      nombre: "Agustina",
      cuenta: "familia",
      dailySumaACuenta: true,
      botonRapido: false,
      orden: 0,
    },
    {
      ref: "persona:agos",
      nombre: "Agos",
      cuenta: "propia",
      dailySumaACuenta: false,
      botonRapido: true,
      orden: 1,
    },
  ],
  fijos: [
    {
      ref: "fijo:spotify:2024-01",
      tipo: "gasto",
      meses: null,
      diaPago: null,
      descripcion: "Spotify",
      grupo: "suscripciones",
      desde: "2024-01",
      hasta: null,
      orden: 0,
      montos: [
        { mes: "2024-01", monto: "100.00" },
        { mes: "2024-05", monto: "150.00" },
      ],
    },
  ],
  planes: [],
  movimientos: [
    {
      ref: "daily:2024-02:cafe-a:0",
      tipo: "gasto",
      descripcion: "Café",
      fecha: "2024-02-01",
      monto: "30.00",
      reparto: "mitad",
      repartoCon: ["persona:agos"],
      esDaily: true,
      mesImpacto: "2024-02",
      nota: null,
    },
  ],
  clientes: [{ ref: "cliente:brand", nombre: "Brand" }],
  facturas: [
    {
      ref: "factura:2024-02:brand:0",
      clienteRef: "cliente:brand",
      numero: 1,
      fecha: "2024-02-10",
      fechaCobro: "2024-02-10",
      tipo: "C",
      monto: "300.00",
      moneda: "ARS",
      impuestos: "9.00",
      tipoCambio: null,
      descripcion: "Diseño web",
      razonSocial: "BRAND SA",
      cuit: "30716335298",
    },
  ],
  pagos: [
    {
      ref: "saldo-inicial:agustina",
      personaRef: "persona:agustina",
      sentido: "me_paso",
      monto: "100.00",
      fecha: "2024-03-01",
      nota: "Saldo al migrar",
    },
  ],
  totales: [],
  diferencias: [],
  avisos: [],
};

describe("uuidDe", () => {
  it("da siempre el mismo UUID para la misma fila", () => {
    const a = uuidDe("movimientos", "gasto:2024-01:cena:0");
    expect(a).toBe(uuidDe("movimientos", "gasto:2024-01:cena:0"));
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(a).not.toBe(uuidDe("planes_de_cuotas", "gasto:2024-01:cena:0"));
  });
});

describe("filasDeCarga", () => {
  it("arma cada tabla con origen sheet, dueño y referencias resueltas", () => {
    const f = filasDeCarga(carga, { owner: OWNER, personas: [] });
    const agos = f.personas.find((p) => p.nombre === "Agos");
    expect(agos).toMatchObject({ owner_id: OWNER, origen: "sheet", boton_rapido: true });
    expect(f.movimientos[0]).toMatchObject({
      origen_ref: "daily:2024-02:cafe-a:0",
      reparto: "mitad",
      reparto_con: [agos?.id],
      estado: "confirmado",
    });
    expect(f.fijo_montos.map((m) => [m.fijo_id, m.mes, m.monto])).toEqual([
      [f.fijos[0]?.id, "2024-01", "100.00"],
      [f.fijos[0]?.id, "2024-05", "150.00"],
    ]);
    expect(f.facturas[0]).toMatchObject({
      cliente_id: f.clientes[0]?.id,
      tipo: "C",
      impuestos: "9.00",
    });
    expect(f.pagos_entre_personas[0]?.persona_id).toBe(f.personas[0]?.id);
  });

  it("usa la persona que ya estaba cargada a mano y respeta su botón rápido", () => {
    const existente = { id: "manual-agos", nombre: "agos", boton_rapido: false, origen: "manual" };
    const otra = { id: "manual-juan", nombre: "Juan", boton_rapido: true, origen: "manual" };
    const f = filasDeCarga(carga, { owner: OWNER, personas: [existente, otra] });
    expect(f.personas.map((p) => p.nombre)).toEqual(["Agustina"]);
    expect(f.movimientos[0]?.reparto_con).toEqual(["manual-agos"]);
    const sinBoton = filasDeCarga(
      { ...carga, personas: carga.personas.filter((p) => p.nombre === "Agos"), pagos: [] },
      { owner: OWNER, personas: [otra] },
    );
    expect(sinBoton.personas[0]?.boton_rapido).toBe(false);
  });
});

describe("esDeLaMigracion", () => {
  it("reconoce los ids de la migración y no los de la app", () => {
    expect(esDeLaMigracion(uuidDe("fijo_montos", "fijo:spotify:2024-01:2024-01"))).toBe(true);
    expect(esDeLaMigracion(crypto.randomUUID())).toBe(false);
  });
});
