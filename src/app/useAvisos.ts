import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  activar,
  apagar,
  CLAVE_DISPOSITIVOS,
  cortar,
  type Dispositivo,
  estanCaidos,
  FallaDeAvisos,
  probar,
  puedeRecibir,
  revisar,
  sacar,
} from "../data/avisos";
import { conArticulo, type EstadoDeAvisos, estadoDeAvisos } from "./avisos";
import { useToast } from "./ds";

/** Lo que salió mal con el último toque. */
export type FallaAca = "activar" | "siguen-bloqueados" | null;

export interface AvisosAca {
  /** null: todavía se está mirando. */
  estado: EstadoDeAvisos | null;
  /** El id de este dispositivo, si acá te llegan. */
  id: string | null;
  ocupado: boolean;
  /** Mandando la de prueba: recién activado puede tardar. */
  mandando: boolean;
  falla: FallaAca;
  activar: () => void;
  apagar: () => void;
  probar: () => void;
  sacar: (d: Dispositivo) => void;
}

const instalada = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  (navigator as { standalone?: boolean }).standalone === true;

/** Los avisos en este navegador: cómo están y qué se puede hacer. */
export function useAvisos(): AvisosAca {
  const qc = useQueryClient();
  const { show } = useToast();
  const [aca, setAca] = useState<{ id: string | null; caidos: boolean } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [mandando, setMandando] = useState(false);
  const [falla, setFalla] = useState<FallaAca>(null);

  const vuelta = useRef({ pedida: 0, mostrada: 0 });
  const mirar = useCallback(async () => {
    const esta = ++vuelta.current.pedida;
    // el que ya está activo no necesita saber si el Worker los tiene apagados
    const id = await revisar().catch(() => null);
    const caidos = !id && puedeRecibir() && (await estanCaidos());
    // una vieja que contestó tarde no pisa a una más nueva
    if (esta < vuelta.current.mostrada) return;
    vuelta.current.mostrada = esta;
    setAca({ id, caidos });
    void qc.invalidateQueries({ queryKey: CLAVE_DISPOSITIVOS });
  }, [qc]);

  useEffect(() => {
    void mirar();
    // el permiso se cambia afuera: al volver a la app, se mira de nuevo
    const alVolver = () => document.visibilityState === "visible" && void mirar();
    document.addEventListener("visibilitychange", alVolver);
    return () => document.removeEventListener("visibilitychange", alVolver);
  }, [mirar]);

  /** Uno por vez: mientras corre, los botones esperan. */
  async function hacer(fn: () => Promise<void>) {
    if (ocupado) return;
    setOcupado(true);
    setFalla(null);
    try {
      await fn();
    } finally {
      setOcupado(false);
    }
  }
  const noSePudo = (message: string) => show({ icon: "close-circle", message });

  const puede = puedeRecibir();
  return {
    estado:
      aca &&
      estadoDeAvisos({
        navegador: navigator,
        puede,
        instalada: instalada(),
        permiso: puede ? Notification.permission : "default",
        activo: !!aca.id,
        caidos: aca.caidos,
      }),
    id: aca?.id ?? null,
    ocupado,
    mandando,
    falla,
    activar: () =>
      void hacer(async () => {
        const bloqueados = Notification.permission === "denied";
        const salio = await activar().catch((e: Error) => {
          console.warn("avisos: no se activaron", e.name, e.message);
          return "fallo" as const;
        });
        if (salio === "fallo") setFalla("activar");
        else if (salio === "sin-permiso" && bloqueados) setFalla("siguen-bloqueados");
        await mirar();
      }),
    apagar: () =>
      void hacer(async () => {
        await apagar();
        await mirar();
      }),
    probar: () =>
      void hacer(async () => {
        if (!aca?.id) return;
        setMandando(true);
        try {
          await probar(aca.id);
          show({ icon: "check-circle", message: "Te mandamos una a este dispositivo" });
          void qc.invalidateQueries({ queryKey: CLAVE_DISPOSITIVOS });
        } catch (e) {
          const codigo = e instanceof FallaDeAvisos ? e.codigo : "";
          if (codigo === "vencido" || codigo === "no_esta") {
            await cortar();
            await mirar();
            noSePudo("Este dispositivo había dejado de recibirlas. Activalas de nuevo.");
          } else
            noSePudo(
              codigo === "sin_red"
                ? "No se pudo mandar. Revisá la conexión y probá de nuevo."
                : "No se pudo mandar. Probá de nuevo en un rato.",
            );
        } finally {
          setMandando(false);
        }
      }),
    sacar: (d) =>
      void hacer(async () => {
        try {
          await sacar(d.id);
          show({ icon: "check-circle", message: `Sacaste ${conArticulo(d.nombre)}` });
        } catch {
          noSePudo(`No se pudo sacar ${conArticulo(d.nombre)}. Probá de nuevo en un rato.`);
        }
        await qc.invalidateQueries({ queryKey: CLAVE_DISPOSITIVOS });
      }),
  };
}
