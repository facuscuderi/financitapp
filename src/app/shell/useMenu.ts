import { useQuery } from "@tanstack/react-query";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { useMemo } from "react";
import { consultas } from "../../data";
import { apagarAlSalir } from "../../data/avisosAca";
import { supabase } from "../../data/supabase";
import type { NavItem, NavSection } from "../ds";
import { itemsDeCompartido } from "../personas";
import { ordenGuardado, PANTALLAS, SECTIONS } from "./nav";

/** El menú con tus personas, tu orden y el contador, y qué pantalla está abierta. Lo usan el menú, la barra y Más. */
export function useMenu(): { sections: NavSection[]; activo?: string; pendientes?: number } {
  const lista = useQuery(consultas.personas()).data;
  const personas = useMemo<NavItem[]>(() => itemsDeCompartido(lista ?? []), [lista]);
  // el contador de Confirmaciones lee la misma lista que la pantalla: un confirmar lo baja en el acto
  const pendientes = useQuery(consultas.aConfirmar()).data?.length;
  const sections = useMemo(
    () =>
      ordenGuardado(SECTIONS.map((s) => (s.id === "compartido" ? { ...s, items: personas } : s)))
        // sin nadie en Compartido, la sección no aparece
        .filter((s) => s.items.length)
        .map((s) => ({
          ...s,
          items: s.items.map((it) =>
            it.id === "confirmar" ? { ...it, badge: pendientes || undefined } : it,
          ),
        })),
    [personas, pendientes],
  );
  const path = useRouterState({ select: (s) => s.location.pathname });
  // el detalle de una pantalla (/inversiones/META) marca la suya en el menú
  const activo = (
    personas.find((p) => p.to === path) ??
    PANTALLAS.find((p) => p.to === path) ??
    PANTALLAS.find((p) => p.to !== "/" && path.startsWith(`${p.to}/`))
  )?.id;
  return { sections, activo, pendientes };
}

/** Cierra solo este navegador: por defecto Supabase cierra todas tus sesiones (la compu, el celu). */
export function useCerrarSesion() {
  const navigate = useNavigate();
  return async () => {
    // los avisos de esta cuenta dejan de llegar a este navegador
    await apagarAlSalir();
    await supabase.auth.signOut({ scope: "local" });
    navigate({ to: "/", replace: true });
  };
}
