/**
 * Con qué paga alguien que recién crea su cuenta: lo que marca en «¿Con qué pagás?» y los medios de pago que salen de ahí. Los tipos
 * son los de siempre: el saldo de un banco es `debito`, el de una billetera `saldo`.
 */
import type { Fila } from "../data";
import { brands } from "./ds/Brand";

export interface Opcion {
  /** La marca; «efectivo» no tiene. */
  id: string;
  nombre: string;
  tipo: "efectivo" | "saldo" | "debito";
}

export const EFECTIVO: Opcion = { id: "efectivo", nombre: "Efectivo", tipo: "efectivo" };

const deMarcas = (grupo: string, tipo: Opcion["tipo"]): Opcion[] =>
  brands.filter((b) => b.group === grupo).map((b) => ({ id: b.id, nombre: b.name, tipo }));

/** Bancos y billeteras. MODO no: es la forma de pagar, no de dónde sale la plata. */
export const BANCOS_Y_BILLETERAS: Opcion[] = [
  ...deMarcas("Billeteras", "saldo").filter((b) => b.id !== "modo"),
  ...deMarcas("Bancos", "debito"),
];

/** Los que más se usan van a la vista; el resto sale del buscador. */
export const A_LA_VISTA: Opcion[] = [
  EFECTIVO,
  ...["mercadopago", "galicia", "santander", "bbva", "uala"].flatMap((id) =>
    BANCOS_Y_BILLETERAS.filter((b) => b.id === id),
  ),
];

/** Las redes de una tarjeta de crédito. Apple Pay está con ellas en las marcas, pero no es una tarjeta. */
export const REDES = brands.filter((b) => b.group === "Tarjetas" && b.id !== "applepay");

export interface TarjetaNueva {
  id: string;
  red: string;
  nombre: string;
  banco: string;
  cierre: number;
  vence: number;
}

/** El nombre se arma solo: «Mastercard Santander». */
export function tarjetaNueva(
  t: Pick<TarjetaNueva, "id" | "red" | "cierre" | "vence"> & { banco: string },
): TarjetaNueva | null {
  const red = REDES.find((r) => r.id === t.red);
  const banco = BANCOS_Y_BILLETERAS.find((b) => b.id === t.banco);
  if (!red || !banco) return null;
  return { ...t, banco: banco.nombre, nombre: `${red.name} ${banco.nombre}` };
}

/** Los medios de pago para guardar, en el orden en que se ven. */
export function mediosNuevos(
  marcados: readonly Opcion[],
  tarjetas: readonly TarjetaNueva[],
  nuevaId: () => string,
  ahora = new Date(),
): Fila<"medios_de_pago">[] {
  const base = {
    cierre_ultimo: null,
    borrado_at: null,
    cuenta_id: null,
    created_at: ahora.toISOString(),
  };
  return [
    ...marcados.map((m) => ({
      nombre: m.nombre,
      tipo: m.tipo as string,
      banco: m.tipo === "efectivo" ? null : m.nombre,
      dia_cierre: null,
      dia_vencimiento: null,
    })),
    ...tarjetas.map((t) => ({
      nombre: t.nombre,
      tipo: "credito",
      banco: t.banco,
      dia_cierre: t.cierre,
      dia_vencimiento: t.vence,
    })),
  ].map((m, i) => ({ id: nuevaId(), ...m, ...base, orden: i + 1 }));
}
