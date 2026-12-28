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
import { precargarAdmin } from "../data/admin";
import { cookieDentro } from "../data/dentro";
import { sesionActual } from "../data/supabase";
import "./estilos";
import { PAGINAS } from "./pages/paginas";
import { seguirDespues, tomarPendiente } from "./seguir";
import { PANTALLAS } from "./shell/nav";
import { Shell } from "./shell/Shell";

// Lo que todavía no existe y lo que no se encontró: rara vez se ven, bajan aparte.
const Vacia = lazyRouteComponent(() => import("./pages/Vacia"), "Vacia");
const NoEncontrada = lazyRouteComponent(() => import("./pages/Vacia"), "NoEncontrada");

const root = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  component: Outlet,
  notFoundComponent: () => <NoEncontrada />,
});

const Landing = lazyRouteComponent(() => import("./pages/Landing"), "Landing");

// La dirección que tenía la landing antes de estar en la entrada.
const bienvenida = createRoute({
  getParentRoute: () => root,
  path: "/bienvenida",
  beforeLoad: () => {
    throw redirect({ to: "/" });
  },
});

const login = createRoute({
  getParentRoute: () => root,
  path: "/login",
  component: lazyRouteComponent(() => import("./pages/Login"), "Login"),
});

// Crear la cuenta con una invitación: el primer paso, sin sesión, y los otros dos, ya con la suya.
const invitacion = createRoute({
  getParentRoute: () => root,
  path: "/invitacion/$token",
  component: lazyRouteComponent(() => import("./pages/CrearCuenta"), "CrearCuenta"),
});
const empezar = createRoute({
  getParentRoute: () => root,
  path: "/empezar",
  beforeLoad: async () => {
    if (!(await sesionActual())) throw redirect({ to: "/" });
  },
  component: lazyRouteComponent(() => import("./pages/CrearCuenta"), "Empezar"),
});

// Todo lo de adentro pide sesión: sin ella, a la entrada, que ahí muestra la landing (y de ahí, «Entrar» lleva al login).
// La cookie le avisa al Worker qué dar en `/` la próxima vez.
const app = createRoute({
  getParentRoute: () => root,
  id: "app",
  component: Entrada,
  beforeLoad: async ({ location }) => {
    const dentro = !!(await sesionActual());
    // biome-ignore lint/suspicious/noDocumentCookie: Cookie Store no está en todos los navegadores
    document.cookie = cookieDentro(dentro);
    if (!dentro && location.pathname !== "/") {
      seguirDespues(location.pathname, location.hash);
      throw redirect({ to: "/" });
    }
    // recién entró, y venía de tocar una notificación
    const pendiente = dentro && location.pathname === "/" ? tomarPendiente() : null;
    if (pendiente) throw redirect({ ...pendiente, replace: true });
    return { dentro };
  },
});

function Entrada() {
  return app.useRouteContext().dentro ? <Shell /> : <Landing />;
}

// Una ruta por ítem del menú (y Configuración): la pantalla de `PAGINAS` o, si todavía no está, una vacía.
// El loader precarga sus datos en la cache sin esperarlos: con el preload por intención corre al pasar el mouse
// por el link, así al tocarlo los datos ya están o están llegando, y la navegación nunca queda trabada.
const pantallas = PANTALLAS.map((p) => {
  const pagina = PAGINAS[p.id];
  return createRoute({
    getParentRoute: () => app,
    path: p.to,
    component: pagina?.component ?? (() => <Vacia titulo={p.label} />),
    loader: ({ context }) => {
      if (context.dentro) pagina?.precargar?.(context.queryClient);
    },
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

// El panel de administración: no está en `PANTALLAS`, así que no cuenta como uso ni aparece en el menú de nadie más.
const admin = createRoute({
  getParentRoute: () => app,
  path: "/admin",
  component: lazyRouteComponent(() => import("./pages/Admin"), "Admin"),
  loader: ({ context }) => {
    if (context.dentro) precargarAdmin(context.queryClient);
  },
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
    bienvenida,
    login,
    invitacion,
    empezar,
    app.addChildren([...pantallas, activo, persona, admin, ...viejas, catalogo, noEncontrada]),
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
