import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";
import { QueryClient } from "@tanstack/react-query";
import { persistQueryClient } from "@tanstack/react-query-persist-client";
import { del, get, set } from "idb-keyval";
import { supabase } from "./supabase";

const MINUTO = 60_000;
const DIA = 24 * 60 * MINUTO;

/**
 * Sube cuando cambia la forma de las filas (una columna nueva en `tablas.ts`): la cache guardada con la forma
 * vieja se descarta entera al abrir.
 */
const VERSION = "2";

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

const persister = createAsyncStoragePersister({
  storage: { getItem: get, setItem: set, removeItem: del },
  key: "financitapp-cache",
  throttleTime: 1000,
});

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
      buster: VERSION,
      dehydrateOptions: { shouldDehydrateQuery: (q) => q.state.status === "success" },
    });
    restaurada = Promise.race([
      restore.catch(() => undefined),
      new Promise<void>((r) => setTimeout(r, tope)),
    ]);
  }
  return restaurada;
}

// Al cerrar sesión no queda nada de los datos en el navegador.
supabase.auth.onAuthStateChange((evento) => {
  if (evento === "SIGNED_OUT") {
    queryClient.clear();
    void persister.removeClient();
  }
});
