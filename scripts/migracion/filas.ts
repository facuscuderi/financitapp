/**
 * De lo armado a las filas de cada tabla, listas para el upsert de PostgREST. Los ids son UUID
 * determinísticos (salen de la tabla y del `ref`), así una segunda carga pisa las mismas filas en
 * vez de duplicarlas, y las referencias entre tablas (persona de un reparto, cliente de una factura,
 * fijo de un monto) se resuelven sin leer la base.
 */
import { createHash } from "node:crypto";
import type { Carga, ConRepartoACargar } from "./armar";
import { normalizar } from "./texto";

/** Las tablas que carga la migración, en el orden en que se insertan (primero las referidas). */
export const TABLAS = [
  "personas",
  "clientes",
  "fijos",
  "fijo_montos",
  "planes_de_cuotas",
  "movimientos",
  "facturas",
  "pagos_entre_personas",
] as const;
export type TablaDeCarga = (typeof TABLAS)[number];

export type Fila = Record<string, unknown> & { id: string };
export type Filas = Record<TablaDeCarga, Fila[]>;

/** Un UUID (formato v5) estable para cada fila migrada. */
export function uuidDe(tabla: string, ref: string): string {
  const h = createHash("sha1").update(`financitapp:sheet:${tabla}:${ref}`).digest();
  h[6] = ((h[6] ?? 0) & 0x0f) | 0x50;
  h[8] = ((h[8] ?? 0) & 0x3f) | 0x80;
  const x = h.subarray(0, 16).toString("hex");
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`;
}

/** Una persona que ya está en la base, cargada a mano o por otra vía. */
export interface PersonaExistente {
  readonly id: string;
  readonly nombre: string;
  readonly boton_rapido: boolean;
  readonly origen: string;
}

export interface Contexto {
  readonly owner: string;
  /** Las personas que ya hay: si una se llama igual, se usa esa en vez de crear otra. */
  readonly personas: readonly PersonaExistente[];
}

export function filasDeCarga(carga: Carga, ctx: Contexto): Filas {
  const { owner } = ctx;
  const sheet = (tabla: TablaDeCarga, ref: string) => ({
    id: uuidDe(tabla, ref),
    owner_id: owner,
    origen: "sheet",
    origen_ref: ref,
  });

  const manuales = ctx.personas.filter((p) => p.origen !== "sheet");
  const idPersona = new Map<string, string>();
  const personas: Fila[] = [];
  for (const p of carga.personas) {
    const ya = manuales.find((m) => normalizar(m.nombre) === normalizar(p.nombre));
    if (ya) {
      idPersona.set(p.ref, ya.id);
      continue;
    }
    const fila = sheet("personas", p.ref);
    idPersona.set(p.ref, fila.id);
    personas.push({
      ...fila,
      nombre: p.nombre,
      cuenta: p.cuenta,
      daily_suma_a_cuenta: p.dailySumaACuenta,
      // Solo una persona puede tener el botón rápido: si ya la eligió a mano, se respeta.
      boton_rapido: p.botonRapido && !manuales.some((m) => m.boton_rapido),
      orden: p.orden,
    });
  }
  const persona = (ref: string): string => {
    const id = idPersona.get(ref);
    if (!id) throw new Error(`Persona sin cargar: ${ref}`);
    return id;
  };

  // Lo que pagó otra persona no lleva medio (la base lo exige); en lo demás, el medio elegido en la app queda.
  const conReparto = (x: ConRepartoACargar) => ({
    pagado_por: x.pagadoPor ? persona(x.pagadoPor) : null,
    ...(x.pagadoPor ? { medio_id: null } : {}),
    reparto: x.reparto ?? "mio",
    reparto_con: (x.repartoCon ?? []).map(persona),
  });

  const clientes: Fila[] = carga.clientes.map((c) => ({
    ...sheet("clientes", c.ref),
    nombre: c.nombre,
  }));

  const fijos: Fila[] = [];
  const fijoMontos: Fila[] = [];
  for (const f of carga.fijos) {
    const fila = sheet("fijos", f.ref);
    fijos.push({
      ...fila,
      tipo: f.tipo,
      descripcion: f.descripcion,
      grupo: f.grupo,
      moneda: "ARS",
      ...conReparto(f),
      desde: f.desde,
      hasta: f.hasta,
      orden: f.orden,
      meses: f.meses === null ? null : [...f.meses],
      dia_pago: f.diaPago,
    });
    for (const m of f.montos) {
      fijoMontos.push({
        id: uuidDe("fijo_montos", `${f.ref}:${m.mes}`),
        owner_id: owner,
        fijo_id: fila.id,
        mes: m.mes,
        monto: m.monto,
        solo_ese_mes: false,
      });
    }
  }

  const planes: Fila[] = carga.planes.map((p) => ({
    ...sheet("planes_de_cuotas", p.ref),
    descripcion: p.descripcion,
    fecha_compra: p.fechaCompra,
    total: p.total,
    moneda: "ARS",
    cantidad: p.cantidad,
    primer_mes: p.primerMes,
    ...conReparto(p),
    ...(p.medioId ? { medio_id: p.medioId } : {}),
    nota: p.nota,
  }));

  const movimientos: Fila[] = carga.movimientos.map((m) => ({
    ...sheet("movimientos", m.ref),
    tipo: m.tipo,
    descripcion: m.descripcion,
    fecha: m.fecha,
    monto: m.monto,
    moneda: "ARS",
    ...conReparto(m),
    es_daily: m.esDaily,
    mes_impacto: m.mesImpacto,
    estado: "confirmado",
    nota: m.nota,
  }));

  const facturas: Fila[] = carga.facturas.map((f) => ({
    ...sheet("facturas", f.ref),
    cliente_id: uuidDe("clientes", f.clienteRef),
    tipo: f.tipo,
    numero: f.numero,
    descripcion: f.descripcion,
    fecha: f.fecha,
    fecha_cobro: f.fechaCobro,
    monto: f.monto,
    moneda: f.moneda,
    tipo_cambio: f.tipoCambio,
    impuestos: f.impuestos,
    razon_social: f.razonSocial,
    cuit: f.cuit,
  }));

  const pagos: Fila[] = carga.pagos.map((p) => ({
    ...sheet("pagos_entre_personas", p.ref),
    persona_id: persona(p.personaRef),
    sentido: p.sentido,
    monto: p.monto,
    moneda: "ARS",
    fecha: p.fecha,
    nota: p.nota,
  }));

  return {
    personas,
    clientes,
    fijos,
    fijo_montos: fijoMontos,
    planes_de_cuotas: planes,
    movimientos,
    facturas,
    pagos_entre_personas: pagos,
  };
}
