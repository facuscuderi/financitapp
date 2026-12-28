import { useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import {
  aplicar,
  borrarGasto,
  borrarPago,
  type Cambio,
  type ContextoDelGasto,
  esPlan,
  FallaDeGrupo,
  type Fila,
  type GastoAGuardar,
  guardarGasto,
  guardarPago,
  ligarPago,
  lista,
  type MiFila,
  type PagoAGuardar,
  restaurarGasto,
  restaurarPago,
  sacarDelGrupo,
  vuelveAConfirmar,
} from "../data";
import { dinero } from "../data/motor";
import { useToast } from "./ds";
import { nombreMes } from "./formato";
import { deshacerGuardado, type GastoAbierto } from "./gastoAbierto";
import { type GrupoCon, textoDeFalla } from "./grupo";

type Pago = Fila<"pagos_de_grupo">;
type MiPago = Fila<"mis_pagos_de_grupo">;

export interface AlGuardar {
  /** Lo que dice el aviso. Sin esto, «Cargaste X, para vos y para Agos». */
  aviso?: string;
  /** Guardarlo aunque haya uno parecido. */
  repetido?: boolean;
  /** Si la pantalla se ocupa de la falla (`true`), no sale el aviso de error. */
  alFallar?: (f: FallaDeGrupo) => boolean;
}

/** «Cargaste Pizzería Güerrín, para vos y para Agos. Suma en enero». */
export function avisoDeGuardado(x: GastoAGuardar, g: GrupoCon, nuevo: boolean, mesHoy: string) {
  const losDos = [g.yo, g.otro].every((m) => x.partes.some((p) => p.miembro === m));
  const para = losDos ? `, para vos y para ${g.nombre}` : " en el grupo";
  const despues = x.mes > mesHoy ? `. Suma en ${nombreMes(x.mes)}` : "";
  return `${nuevo ? "Cargaste" : "Guardaste"} ${x.descripcion.trim()}${para}${despues}`;
}

/**
 * Lo que se le hace al grupo, desde cualquier pantalla: guarda, avisa y deja deshacer. La pantalla cambia en el acto; si la base lo
 * rechaza, vuelve a como estaba y el aviso dice por qué. Cada función da `true` si quedó guardado.
 */
export function useCambiosDeGrupo() {
  const qc = useQueryClient();
  const { show, dismiss } = useToast();
  return useMemo(() => {
    const comoFalla = (e: unknown) =>
      e instanceof FallaDeGrupo ? e : new FallaDeGrupo("no_se_pudo", String(e));

    async function correr<R>(
      g: GrupoCon,
      pedir: () => Promise<R>,
      o: {
        aviso: string;
        deshacer?: (r: R) => Promise<unknown>;
        alFallar?: AlGuardar["alFallar"];
      },
    ): Promise<boolean> {
      const hecho = pedir().then(
        (r) => ({ ok: true as const, r }),
        (e: unknown) => ({ ok: false as const, falla: comoFalla(e) }),
      );
      const { deshacer } = o;
      const aviso = show({
        icon: "check-circle",
        message: o.aviso,
        action: deshacer && {
          label: "Deshacer",
          onClick: async () => {
            const h = await hecho;
            if (!h.ok) return;
            deshacer(h.r).catch((e: unknown) => {
              const { codigo } = comoFalla(e);
              show({
                icon: "close-circle",
                message:
                  codigo === "no_se_pudo"
                    ? "No se pudo deshacer. Probá de nuevo en un rato."
                    : `No se pudo deshacer. ${textoDeFalla(codigo, g.nombre, g.desde)}`,
              });
            });
          },
        },
      });
      const h = await hecho;
      if (h.ok) return true;
      dismiss(aviso);
      if (!o.alFallar?.(h.falla))
        show({
          icon: "close-circle",
          message: textoDeFalla(h.falla.codigo, g.nombre, g.desde),
          duration: 6000,
        });
      return false;
    }

    return {
      guardar: (
        g: GrupoCon,
        x: GastoAGuardar,
        en: ContextoDelGasto,
        o: AlGuardar & { aviso: string },
      ) =>
        correr(g, () => guardarGasto(qc, x, en, o.repetido), {
          aviso: o.aviso,
          alFallar: o.alFallar,
          deshacer: (version) => deshacerGuardado(qc, x, en, version),
        }),

      borrar: (g: GrupoCon, a: GastoAbierto, alFallar?: AlGuardar["alFallar"]) =>
        correr(g, () => borrarGasto(qc, a.gasto, a.mia), {
          aviso: `Borraste ${a.gasto.descripcion} para los dos.${vuelveAConfirmar(a.mia) ? " El pago volvió a Confirmaciones." : ""}`,
          alFallar,
          deshacer: () => restaurarGasto(qc, a.gasto.id),
        }),

      /** `cambios`: lo que además cambiaste de tu fila, que ya queda solo tuya. */
      sacar: (
        g: GrupoCon,
        a: GastoAbierto,
        o: {
          aviso?: string;
          cambios?: (fila: MiFila) => Cambio[];
          alFallar?: AlGuardar["alFallar"];
        } = {},
      ) =>
        correr(
          g,
          async () => {
            await sacarDelGrupo(qc, a.gasto, a.mia);
            if (!a.mia || !o.cambios) return;
            const [fila] = await qc.fetchQuery({
              ...lista(esPlan(a.mia) ? "planes_de_cuotas" : "movimientos", {
                eq: { id: a.mia.id },
              }),
              staleTime: 0,
            });
            if (fila) await aplicar(qc, o.cambios(fila as MiFila));
          },
          {
            aviso:
              o.aviso ??
              `Sacaste ${a.gasto.descripcion} del grupo. Quedó todo ${a.gasto.pagado_por === g.yo ? "tuyo" : `de ${g.nombre}`}`,
            alFallar: o.alFallar,
            deshacer: () => restaurarGasto(qc, a.gasto.id),
          },
        ),

      /** Lo borrado vuelve para los dos. */
      recuperar: (g: GrupoCon, que: "gasto" | "pago", id: string, nombre: string) =>
        correr(g, () => (que === "gasto" ? restaurarGasto(qc, id) : restaurarPago(qc, id)), {
          aviso: `Volvió ${nombre}`,
        }),

      /** El pago que llegó es uno que ya estaba en el grupo. */
      ligar: (g: GrupoCon, era: MiFila, llego: Fila<"movimientos">) =>
        correr(g, () => ligarPago(qc, era, llego), {
          aviso: `Quedó el que cargó ${g.nombre}, con tu pago`,
        }),

      guardarPago: (g: GrupoCon, x: PagoAGuardar, antes?: Pago, mio?: MiPago) =>
        correr(g, () => guardarPago(qc, x, antes, mio), {
          aviso: antes
            ? "Guardaste el pago"
            : x.a === g.yo
              ? `Anotaste lo que te pasó ${g.nombre}`
              : `Anotaste lo que le pasaste a ${g.nombre}`,
          deshacer: async (version) => {
            const [pago] = await qc.fetchQuery({
              ...lista("pagos_de_grupo", { eq: { id: x.id } }),
              staleTime: 0,
            });
            const [miPago] = await qc.fetchQuery({
              ...lista("mis_pagos_de_grupo", { eq: { pago_id: x.id } }),
              staleTime: 0,
            });
            if (!pago) return;
            if (!antes) return borrarPago(qc, { ...pago, version });
            const era: PagoAGuardar = {
              id: antes.id,
              grupo: antes.grupo_id,
              de: antes.de,
              a: antes.a,
              monto: dinero(antes.monto, antes.moneda),
              fecha: antes.fecha,
              medio: mio?.medio_id ?? null,
              nota: mio?.nota ?? null,
            };
            return guardarPago(qc, era, { ...pago, version }, miPago);
          },
        }),

      borrarPago: (g: GrupoCon, pago: Pago) =>
        correr(g, () => borrarPago(qc, pago), {
          aviso: "Borraste el pago para los dos",
          deshacer: () => restaurarPago(qc, pago.id),
        }),
    };
  }, [qc, show, dismiss]);
}
