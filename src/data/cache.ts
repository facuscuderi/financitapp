import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";
import { QueryClient } from "@tanstack/react-query";
import { type Persister, persistQueryClient } from "@tanstack/react-query-persist-client";
import { del, get, set } from "idb-keyval";
import { CLAVE_ADMIN } from "./admin";
import { supabase, usuarioGuardado } from "./supabase";

const MINUTO = 60_000;
const DIA = 24 * 60 * MINUTO;

/**
 * Sube cuando cambia la forma de las filas (una columna nueva en `tablas.ts`): la cache guardada con la forma
 * vieja se descarta entera al abrir.
 */
const VERSION = "11";

/**
 * Cache de datos de toda la app. Lo que ya se vio abre al instante (de memoria o de IndexedDB) y se revalida
 * atrás: un minuto fresco, después se vuelve a pedir al volver a la pantalla o a la pestaña.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: MINUTO,
      // tiene que durar al menos lo que la persistencia, si no se descarta antes de guardarse
      gcTime: 7 * DIA,
      retry: 2,
    },
  },
});

// La cache guardada lleva de quién es: si en este navegador ahora entra otra persona, no se restaura.
const sello = () => `${VERSION}:${usuarioGuardado() ?? ""}`;

const guardada = createAsyncStoragePersister({
  storage: { getItem: get, setItem: set, removeItem: del },
  key: "financitapp-cache",
  throttleTime: 1000,
});
const persister: Persister = {
  ...guardada,
  // el sello se pone al guardar y no al abrir la app: en el medio pudo entrar otra persona
  persistClient: (c) => guardada.persistClient({ ...c, buster: sello() }),
};

let restaurada: Promise<void> | null = null;

/**
 * Carga la cache guardada y empieza a guardar los cambios. Se espera antes de montar la app (con un tope, por
 * si IndexedDB no responde) para que la primera pantalla ya abra con datos y no pida lo que tenía.
 */
export function restaurarCache(tope = 800): Promise<void> {
  if (!restaurada) {
    const [, restore] = persistQueryClient({
      queryClient,
      persister,
      maxAge: 7 * DIA,
      buster: sello(),
      // lo del panel de administración es de otras personas: no queda en este navegador
      dehydrateOptions: {
        shouldDehydrateQuery: (q) => q.state.status === "success" && q.queryKey[0] !== CLAVE_ADMIN,
      },
    });
    restaurada = Promise.race([
      restore.catch(() => undefined),
      new Promise<void>((r) => setTimeout(r, tope)),
    ]);
  }
  return restaurada;
}

// De quién son los datos de la cache. Al cerrar sesión no queda nada en el navegador. Al entrar con otro usuario (o
// después de haber salido) se tira todo: mientras salías, lo que seguía montado pudo pedir datos sin sesión, y RLS
// contesta listas vacías que quedarían como si fueran tus datos hasta recargar.
let usuario: string | null | undefined = usuarioGuardado() ?? undefined;
supabase.auth.onAuthStateChange((evento, sesion) => {
  const id = sesion?.user.id ?? null;
  if (evento === "SIGNED_OUT") {
    queryClient.clear();
    void persister.removeClient();
  } else if (id && usuario !== undefined && id !== usuario) {
    void queryClient.resetQueries();
  }
  usuario = id;
});
