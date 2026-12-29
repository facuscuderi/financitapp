import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CLAVE_PREFERENCIAS,
  guardarPreferencia,
  type Preferencias,
  preferencias,
  TODO,
} from "../data/avisos";
import { useToast } from "./ds";

interface Cambio {
  cual: keyof Preferencias;
  valor: boolean;
}

/** Qué te avisa: cada perilla vale en el momento, y si no se pudo guardar vuelve a como estaba. */
export function usePreferencias() {
  const qc = useQueryClient();
  const { show } = useToast();
  const lista = useQuery(preferencias());
  const poner = ({ cual, valor }: Cambio) =>
    qc.setQueryData<Preferencias>(CLAVE_PREFERENCIAS, (p) => ({ ...(p ?? TODO), [cual]: valor }));
  const { mutate } = useMutation({
    // de a una y en orden: dos toques seguidos a la misma no se pueden cruzar en el camino
    scope: { id: "preferencias-de-avisos" },
    // sin red falla en el acto, en lugar de quedar esperando como si se hubiera guardado
    networkMode: "always",
    mutationFn: ({ cual, valor }: Cambio) => guardarPreferencia(cual, valor),
    onMutate: async (c) => {
      await qc.cancelQueries({ queryKey: CLAVE_PREFERENCIAS });
      poner(c);
    },
    onError: (_, { cual, valor }) => {
      poner({ cual, valor: !valor });
      show({
        icon: "close-circle",
        message: "No se pudo guardar. Quedó como estaba; probá de nuevo en un rato.",
      });
    },
  });
  return {
    datos: lista.data,
    error: lista.isError && !lista.data,
    reintentar: () => void lista.refetch(),
    cambiar: (cual: keyof Preferencias, valor: boolean) => mutate({ cual, valor }),
  };
}
