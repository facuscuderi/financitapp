import { useQuery } from "@tanstack/react-query";
import { Outlet, useRouterState } from "@tanstack/react-router";
import { Dialog } from "radix-ui";
import { useEffect, useMemo, useState } from "react";
import { consultas } from "../../data";
import { Button, Logo, type NavItem, ScrollArea, Sidebar } from "../ds";
import { FacturaProvider } from "../factura/Lector";
import { itemsDeCompartido } from "../personas";
import { PieDelMenu } from "./Cuenta";
import { guardarOrden, ordenGuardado, PANTALLAS, SECTIONS } from "./nav";
import "./shell.css";

function useActivo(personas: NavItem[]) {
  const path = useRouterState({ select: (s) => s.location.pathname });
  // el detalle de una pantalla (/inversiones/META) marca la suya en el menú
  return (
    personas.find((p) => p.to === path) ??
    PANTALLAS.find((p) => p.to === path) ??
    PANTALLAS.find((p) => p.to !== "/" && path.startsWith(`${p.to}/`))
  )?.id;
}

function Menu({ onNavigate }: { onNavigate?: () => void }) {
  const lista = useQuery(consultas.personas()).data;
  const personas = useMemo(() => itemsDeCompartido(lista ?? []), [lista]);
  const activo = useActivo(personas);
  // el contador de A confirmar lee la misma lista que la pantalla: un confirmar lo baja en el acto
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
  return (
    <>
      <div className="menu__nav">
        <Sidebar
          sections={sections}
          active={activo}
          onSelect={() => onNavigate?.()}
          onReorder={(items, id) => guardarOrden(id, items)}
        />
      </div>
      <PieDelMenu onNavigate={onNavigate} />
    </>
  );
}

/**
 * Shell: menú fijo al alto de la ventana y una hoja de contenido que scrollea sola con ScrollArea.
 * En el teléfono el menú va en un cajón que se abre desde la barra de arriba.
 */
export function Shell() {
  const [cajon, setCajon] = useState(false);
  const path = useRouterState({ select: (s) => s.location.pathname });
  // cada pantalla arranca arriba de todo
  // biome-ignore lint/correctness/useExhaustiveDependencies: corre en cada cambio de ruta
  useEffect(() => {
    document.querySelector(".hoja > .fa-scroll__vp")?.scrollTo({ top: 0 });
    setCajon(false);
  }, [path]);

  return (
    <FacturaProvider>
      <div className="app">
        <aside className="menu" aria-label="Menú">
          <Menu />
        </aside>

        <header className="barra">
          <Logo size={16} />
          <Dialog.Root open={cajon} onOpenChange={setCajon}>
            <Dialog.Trigger asChild>
              <Button variant="ghost" iconOnly icon="hamburger-menu" aria-label="Abrir el menú" />
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Overlay className="cajon__fondo" />
              <Dialog.Content className="cajon" aria-describedby={undefined}>
                <Dialog.Title className="fa-sr">Menú</Dialog.Title>
                <Menu onNavigate={() => setCajon(false)} />
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
        </header>

        <main className="hoja-marco">
          <ScrollArea className="hoja" fade="bottom">
            <Outlet />
          </ScrollArea>
        </main>
      </div>
    </FacturaProvider>
  );
}
