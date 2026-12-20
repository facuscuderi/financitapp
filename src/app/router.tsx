import type { QueryClient } from "@tanstack/react-query";
import {
  createRootRouteWithContext,
  createRoute,
  createRouter,
  Outlet,
  redirect,
} from "@tanstack/react-router";
import { queryClient } from "../data";
import { sesionActual } from "../data/supabase";
import { Activo } from "./pages/Activo";
import { Catalogo } from "./pages/Catalogo";
import { Landing } from "./pages/Landing";
import { Login } from "./pages/Login";
import { PAGINAS } from "./pages/paginas";
import { Vacia } from "./pages/Vacia";
import { PANTALLAS } from "./shell/nav";
import { Shell } from "./shell/Shell";

const root = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  component: Outlet,
  notFoundComponent: () => <Vacia titulo="No encontramos esta pantalla" />,
});

// Sin sesión se entra por la landing; con sesión no tiene sentido verla y va directo al dashboard.
const landing = createRoute({
  getParentRoute: () => root,
  path: "/bienvenida",
  component: Landing,
  beforeLoad: async () => {
    if (await sesionActual()) throw redirect({ to: "/" });
  },
});

const login = createRoute({ getParentRoute: () => root, path: "/login", component: Login });

// Todo lo de adentro pide sesión: sin ella, a la landing (y de ahí, «Entrar» lleva al login).
const app = createRoute({
  getParentRoute: () => root,
  id: "app",
  component: Shell,
  beforeLoad: async () => {
    if (!(await sesionActual())) throw redirect({ to: "/bienvenida" });
  },
});

// Una ruta por ítem del menú (y Configuración): la pantalla de `PAGINAS` o, si todavía no está, una vacía.
// El loader precarga sus datos en la cache sin esperarlos: con el preload por intención corre al pasar el mouse
// por el link, así al tocarlo los datos ya están o están llegando, y la navegación nunca queda trabada.
const pantallas = PANTALLAS.map((p) => {
  const pagina = PAGINAS[p.id];
  return createRoute({
    getParentRoute: () => app,
    path: p.to,
    component: pagina?.component ?? (() => <Vacia titulo={p.label} />),
    loader: ({ context }) => pagina?.precargar?.(context.queryClient),
  });
});

// El detalle de un activo (/inversiones/META): pide lo mismo que Inversiones.
const activo = createRoute({
  getParentRoute: () => app,
  path: "/inversiones/$ticker",
  component: Activo,
  loader: ({ context }) => PAGINAS.inversiones?.precargar?.(context.queryClient),
});

const catalogo = createRoute({ getParentRoute: () => app, path: "/ds", component: Catalogo });

export const router = createRouter({
  routeTree: root.addChildren([landing, login, app.addChildren([...pantallas, activo, catalogo])]),
  context: { queryClient },
  defaultPreload: "intent",
  // el router no cachea por su cuenta: cada preload le pregunta a la cache de datos, que decide si pide
  defaultPreloadStaleTime: 0,
});
