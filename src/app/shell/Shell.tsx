import { Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { FloatingButton, ScrollArea, Sidebar, TabBar } from "../ds";
import { FacturaProvider } from "../factura/Lector";
import { OFERTA, tocaOfrecer } from "../oferta";
import { PieDelMenu } from "./Cuenta";
import { pestanaDe, useAnotarCamino, useCamino } from "./camino";
import { achicar, alCambiarLaCarga, cargaActual, SIN_BAJAR } from "./cargar";
import { BARRA, guardarOrden } from "./nav";
import { useMenu } from "./useMenu";
import "./shell.css";

const OfrecerNotificaciones = lazy(() =>
  import("../panel/OfrecerNotificaciones").then((m) => ({ default: m.OfrecerNotificaciones })),
);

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

/** La barra de abajo del teléfono: cuatro pantallas y Más. En las demás queda marcada la pestaña desde la que entraste. */
function Barra() {
  const { pendientes } = useMenu();
  const activa = pestanaDe(useCamino());
  const navigate = useNavigate();
  const path = useRouterState({ select: (s) => s.location.pathname });
  const items = BARRA.map((it) => (it.id === "confirmar" ? { ...it, badge: pendientes } : it));
  return (
    <TabBar
      aria-label="Navegación"
      items={items}
      active={activa}
      // tocar la pestaña de la pantalla abierta vuelve arriba, como en iOS
      onSelect={(it) =>
        it.to === path ? hoja()?.scrollTo({ top: 0, behavior: "smooth" }) : navigate({ to: it.to })
      }
    />
  );
}

/** El botón para cargar: el mismo en toda la app. Qué dice y qué abre lo pone cada pantalla con `useCargar`. */
function BotonParaCargar() {
  const carga = useSyncExternalStore(alCambiarLaCarga, cargaActual);
  const [corto, setCorto] = useState(false);
  const scroll = useRef(SIN_BAJAR);
  useEffect(() => {
    const el = hoja();
    if (!el) return;
    const mover = () => {
      scroll.current = achicar(scroll.current, el.scrollTop, el.scrollHeight - el.clientHeight);
      setCorto(scroll.current.corto);
    };
    el.addEventListener("scroll", mover, { passive: true });
    return () => el.removeEventListener("scroll", mover);
  }, []);
  // con el botón puesto, el aviso con «Deshacer» sube y la hoja deja lugar al final (components.css y shell.css)
  const hay = !!carga;
  useEffect(() => {
    if (!hay) return;
    const { dataset } = document.documentElement;
    dataset.cargar = "";
    return () => {
      delete dataset.cargar;
    };
  }, [hay]);
  if (!carga) return null;
  return (
    <FloatingButton compact={corto} kbd="N" onClick={carga.abrir}>
      {carga.texto}
    </FloatingButton>
  );
}

/**
 * Ofrece las notificaciones al abrir la app. Espera a que la pantalla esté, y en Configuración no sale: ahí ya se ven. Lo demás
 * (si este dispositivo puede y todavía no las tiene) lo mira la oferta, que baja recién si toca.
 */
function OfertaAlAbrir() {
  const [toca, setToca] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => {
      const puede = "PushManager" in window && "Notification" in window;
      if (!puede || Notification.permission === "denied") return;
      if (window.location.pathname === "/configuracion") return;
      setToca(tocaOfrecer(localStorage.getItem(OFERTA), Date.now()));
    }, 1200);
    return () => clearTimeout(t);
  }, []);
  if (!toca) return null;
  return (
    <Suspense>
      <OfrecerNotificaciones />
    </Suspense>
  );
}

/**
 * Shell: menú fijo al alto de la ventana y una hoja de contenido que scrollea sola con ScrollArea.
 * En el teléfono no hay menú: la hoja ocupa toda la pantalla y la barra de abajo flota encima.
 */
export function Shell() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  useAnotarCamino();
  // cada pantalla arranca arriba de todo
  // biome-ignore lint/correctness/useExhaustiveDependencies: corre en cada cambio de ruta
  useEffect(() => {
    hoja()?.scrollTo({ top: 0 });
  }, [path]);

  return (
    <FacturaProvider>
      <div className="app">
        <div className="borde-ios" aria-hidden="true" />
        <aside className="menu" aria-label="Menú">
          <Menu />
        </aside>
        <main className="hoja-marco">
          <BotonParaCargar />
          <ScrollArea className="hoja" fade="bottom">
            <Outlet />
          </ScrollArea>
        </main>
        <Barra />
        <OfertaAlAbrir />
      </div>
    </FacturaProvider>
  );
}
