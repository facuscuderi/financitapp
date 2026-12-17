import { createRootRoute, createRoute, createRouter } from "@tanstack/react-router";
import { Catalogo } from "./pages/Catalogo";
import { Vacia } from "./pages/Vacia";
import { PANTALLAS } from "./shell/nav";
import { Shell } from "./shell/Shell";

const root = createRootRoute({
  component: Shell,
  notFoundComponent: () => <Vacia titulo="No encontramos esta pantalla" />,
});

// Una ruta vacía por ítem del menú (y Configuración). Cada pantalla de datos reemplaza su componente.
const pantallas = PANTALLAS.map((p) =>
  createRoute({
    getParentRoute: () => root,
    path: p.to,
    component: () => <Vacia titulo={p.label} />,
  }),
);

const catalogo = createRoute({ getParentRoute: () => root, path: "/ds", component: Catalogo });

export const router = createRouter({
  routeTree: root.addChildren([...pantallas, catalogo]),
  defaultPreload: "intent",
});
