import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { consultas } from "../../data";
import { marca, type SelectOption } from "../ds";
import { CON_MODO, pagoOtro } from "../filas";
import type { Catalogo, Medio } from "./formulario";

/** En qué moneda se carga un gasto o un ingreso. */
export const MONEDAS: SelectOption[] = [
  { value: "ARS", label: "Pesos" },
  { value: "USD", label: "Dólares" },
];

export const simbolo = (moneda: string) => (moneda === "ARS" ? "$" : `${moneda} `);

/** El catálogo del panel: personas (la del botón rápido primero), medios y cierres de las tarjetas. */
export function useCatalogo(): Catalogo {
  const personas = useQuery(consultas.personas());
  const medios = useQuery(consultas.medios());
  const cierres = useQuery(consultas.cierres());
  return useMemo(
    () => ({
      personas: [...(personas.data ?? [])].sort(
        (a, b) => Number(b.boton_rapido) - Number(a.boton_rapido),
      ),
      medios: medios.data ?? [],
      cierres: cierres.data ?? [],
    }),
    [personas.data, medios.data, cierres.data],
  );
}

/** El logo de la columna Medio: el del medio, aunque hayas pagado desde MODO; ninguno si pagó otra persona. */
export const marcaDeMedio = (texto: string) =>
  pagoOtro(texto) ? null : marca(texto.replace(CON_MODO, ""));

const TIPO_MEDIO: Record<string, string> = {
  // en la base, el saldo de un banco es `debito`; se lee «Saldo», igual que el de una billetera
  debito: "Saldo",
  saldo: "Saldo",
  credito: "Crédito",
  transferencia: "Transferencia",
  debito_automatico: "Débito automático",
  efectivo: "Efectivo",
};

/** Opción de un medio: logo si lo reconoce por el nombre, y de pista el tipo y el banco que no dice el nombre. */
export function opcionDeMedio(m: Medio): SelectOption {
  const nombre = m.nombre.toLowerCase();
  const tipo = TIPO_MEDIO[m.tipo] ?? "";
  const banco = m.banco && !nombre.includes(m.banco.toLowerCase()) ? m.banco : null;
  const dice = nombre.includes(tipo.toLowerCase());
  const hint = [dice ? null : tipo, banco].filter(Boolean).join(" ") || undefined;
  const brand = marca(m.nombre);
  return {
    value: m.id,
    label: m.nombre,
    hint,
    brand: brand ?? undefined,
    icon: brand
      ? undefined
      : m.tipo === "efectivo"
        ? "hand-money"
        : m.tipo === "debito_automatico"
          ? "refresh"
          : "wallet-2",
  };
}
