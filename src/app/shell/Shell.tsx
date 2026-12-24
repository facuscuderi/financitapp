import { Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect } from "react";
import { ScrollArea, Sidebar, TabBar } from "../ds";
import { FacturaProvider } from "../factura/Lector";
import { PieDelMenu } from "./Cuenta";
import { BARRA, guardarOrden } from "./nav";
import { useMenu } from "./useMenu";
import "./shell.css";

const hoja = () => document.querySelector(".hoja > .fa-scroll__vp");

function Menu() {
  const { sections, activo } = useMenu();
  return (
    <>
      <div className="menu__nav">
        <Sidebar
          sections={sections}
          active={activo}
          onReorder={(items, id) => guardarOrden(id, items)}
        />
      </div>
      <PieDelMenu />
    </>
  );
}

/** La barra de abajo del teléfono: cuatro pantallas y Más, que queda marcada en todas las que se abren desde ahí. */
function Barra() {
  const { activo, pendientes } = useMenu();
  const navigate = useNavigate();
  const path = useRouterState({ select: (s) => s.location.pathname });
  const items = BARRA.map((it) => (it.id === "confirmar" ? { ...it, badge: pendientes } : it));
  const enBarra = BARRA.some((i) => i.id === activo);
  return (
    <TabBar
      aria-label="Navegación"
      items={items}
      active={enBarra ? activo : "mas"}
      // tocar la pestaña de la pantalla abierta vuelve arriba, como en iOS
      onSelect={(it) =>
        it.to === path ? hoja()?.scrollTo({ top: 0, behavior: "smooth" }) : navigate({ to: it.to })
      }
    />
  );
}

/**
 * Shell: menú fijo al alto de la ventana y una hoja de contenido que scrollea sola con ScrollArea.
 * En el teléfono no hay menú: la hoja ocupa toda la pantalla y la barra de abajo flota encima.
 */
export function Shell() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  // cada pantalla arranca arriba de todo
  // biome-ignore lint/correctness/useExhaustiveDependencies: corre en cada cambio de ruta
  useEffect(() => {
    hoja()?.scrollTo({ top: 0 });
  }, [path]);

  return (
    <FacturaProvider>
      <div className="app">
        <aside className="menu" aria-label="Menú">
          <Menu />
        </aside>
        <main className="hoja-marco">
          <ScrollArea className="hoja" fade="bottom">
            <Outlet />
          </ScrollArea>
        </main>
        <Barra />
      </div>
    </FacturaProvider>
  );
}
