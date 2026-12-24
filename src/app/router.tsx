import type { QueryClient } from "@tanstack/react-query";
import {
  type AnyRoute,
  createRootRouteWithContext,
  createRoute,
  createRouter,
  lazyRouteComponent,
  Outlet,
  redirect,
} from "@tanstack/react-router";
import { queryClient } from "../data";
import { sesionActual } from "../data/supabase";
import "./estilos";
import { PAGINAS } from "./pages/paginas";
import { PANTALLAS } from "./shell/nav";
import { Shell } from "./shell/Shell";

// Lo que todavía no existe y lo que no se encontró: rara vez se ven, bajan aparte.
const Vacia = lazyRouteComponent(() => import("./pages/Vacia"), "Vacia");
const NoEncontrada = lazyRouteComponent(() => import("./pages/Vacia"), "NoEncontrada");

const root = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  component: Outlet,
  notFoundComponent: () => <NoEncontrada />,
});

// Sin sesión se entra por la landing; con sesión no tiene sentido verla y va directo al dashboard.
const landing = createRoute({
  getParentRoute: () => root,
  path: "/bienvenida",
  component: lazyRouteComponent(() => import("./pages/Landing"), "Landing"),
  beforeLoad: async () => {
    if (await sesionActual()) throw redirect({ to: "/" });
  },
});

const login = createRoute({
  getParentRoute: () => root,
  path: "/login",
  component: lazyRouteComponent(() => import("./pages/Login"), "Login"),
});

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
  component: lazyRouteComponent(() => import("./pages/Activo"), "Activo"),
  loader: ({ context }) => PAGINAS.inversiones?.precargar?.(context.queryClient),
});

// La cuenta con cada persona (/compartido/agos): las pestañas salen de las personas, no de `nav.ts`.
const persona = createRoute({
  getParentRoute: () => app,
  path: "/compartido/$persona",
  component: PAGINAS.persona?.component,
  loader: ({ context }) => PAGINAS.persona?.precargar?.(context.queryClient),
});

// Las direcciones de antes, por si quedaron abiertas o guardadas.
const viejas = [
  { path: "/familia", to: "/" },
  { path: "/agos", to: "/" },
  { path: "/a-confirmar", to: "/confirmaciones" },
].map(({ path, to }) =>
  createRoute({
    getParentRoute: () => app,
    path,
    beforeLoad: () => {
      throw redirect({ to });
    },
  }),
);

const catalogo = createRoute({
  getParentRoute: () => app,
  path: "/ds",
  component: lazyRouteComponent(() => import("./pages/Catalogo"), "Catalogo"),
});

// Cualquier otra dirección: dentro del Shell, con el menú a mano.
const noEncontrada = createRoute({
  getParentRoute: () => app,
  path: "$",
  component: NoEncontrada,
});

export const router = createRouter({
  routeTree: root.addChildren([
    landing,
    login,
    app.addChildren([...pantallas, activo, persona, ...viejas, catalogo, noEncontrada]),
  ]),
  context: { queryClient },
  defaultPreload: "intent",
  // el router no cachea por su cuenta: cada preload le pregunta a la cache de datos, que decide si pide
  defaultPreloadStaleTime: 0,
});

/**
 * Empieza a bajar el JS de la pantalla de la URL mientras se restaura la cache, en lugar de esperar a que monte
 * el router: la primera pantalla no paga dos viajes seguidos (el JS de la app y después el suyo).
 */
export function precargarPantallaActual() {
  const rutas: Record<string, AnyRoute> = router.routesById;
  for (const m of router.matchRoutes(window.location.pathname)) {
    const ruta = rutas[m.routeId];
    if (ruta) router.loadRouteChunk(ruta);
  }
}
