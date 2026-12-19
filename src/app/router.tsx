import {
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  redirect,
} from "@tanstack/react-router";
import { sesionActual } from "../data/supabase";
import { Catalogo } from "./pages/Catalogo";
import { Login } from "./pages/Login";
import { Vacia } from "./pages/Vacia";
import { PANTALLAS } from "./shell/nav";
import { Shell } from "./shell/Shell";

const root = createRootRoute({
  component: Outlet,
  notFoundComponent: () => <Vacia titulo="No encontramos esta pantalla" />,
});

const login = createRoute({ getParentRoute: () => root, path: "/login", component: Login });

// Todo lo de adentro pide sesión: sin ella, al login.
const app = createRoute({
  getParentRoute: () => root,
  id: "app",
  component: Shell,
  beforeLoad: async () => {
    if (!(await sesionActual())) throw redirect({ to: "/login" });
  },
});

// Una ruta vacía por ítem del menú (y Configuración). Cada pantalla de datos reemplaza su componente.
const pantallas = PANTALLAS.map((p) =>
  createRoute({
    getParentRoute: () => app,
    path: p.to,
    component: () => <Vacia titulo={p.label} />,
  }),
);

const catalogo = createRoute({ getParentRoute: () => app, path: "/ds", component: Catalogo });

export const router = createRouter({
  routeTree: root.addChildren([login, app.addChildren([...pantallas, catalogo])]),
  defaultPreload: "intent",
});
