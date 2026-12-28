import { useEffect, useRef, useState } from "react";
import { deApple } from "../avisos";
import { Button, Modal, Notice, Sheet, useToast } from "../ds";
import { ahoraNo, OFERTA } from "../oferta";
import { useAvisos } from "../useAvisos";
import { useGrupos } from "../useGrupo";
import { useTelefono } from "../useTelefono";
import "./ofrecer.css";

/**
 * Al abrir la app, si en este dispositivo todavía no te llegan: qué son y «Activar notificaciones» (canvas: AvisosOfrecer.dc.html). En
 * el teléfono sube desde abajo. El permiso se pide recién al tocar el botón: el iPhone no deja de otra forma, y con un «No
 * permitir» la app no puede volver a preguntar.
 */
export function OfrecerNotificaciones() {
  const avisos = useAvisos();
  const telefono = useTelefono();
  const { show } = useToast();
  const [abierta, setAbierta] = useState(false);
  const resuelta = useRef(false);
  // con nombre solo si ya hay un grupo: a quien no tiene cuenta no le va a llegar nada suyo
  const { grupos, listo } = useGrupos();
  const quien = grupos[0]?.nombre;
  const { estado } = avisos;

  useEffect(() => {
    // con el título ya decidido: que no cambie a la vista
    if (!estado || !listo) return;
    if (!resuelta.current) {
      // una sola vez por apertura de la app, y nunca encima de algo que ya estés haciendo
      resuelta.current = true;
      setAbierta(estado === "apagados" && !document.querySelector("[role=dialog]"));
    } else if (abierta && estado !== "apagados") {
      setAbierta(false);
      if (estado === "activos")
        show({
          icon: "check-circle",
          message: `Listo, te llegan a este ${deApple(navigator) ?? "dispositivo"}`,
        });
      else if (estado === "bloqueados")
        show({
          icon: "close-circle",
          message: "Quedaron bloqueadas. En Configuración está cómo permitirlas.",
        });
    }
  }, [estado, listo, abierta, show]);

  function cerrar() {
    // mientras se activan no se cierra: el primer registro puede tardar
    if (avisos.ocupado) return;
    localStorage.setItem(OFERTA, ahoraNo(localStorage.getItem(OFERTA), Date.now()));
    setAbierta(false);
  }

  const tam = telefono ? "lg" : "md";
  const partes = {
    open: abierta,
    onClose: cerrar,
    title: quien ? `Enterate cuando ${quien} cargue algo` : "Enterate de lo que comparten",
    footer: (
      <div className="ofn__pie">
        <Button variant="ghost" size={tam} onClick={cerrar} disabled={avisos.ocupado}>
          Ahora no
        </Button>
        <Button
          variant="primary"
          size={tam}
          icon="bell"
          onClick={avisos.activar}
          disabled={avisos.ocupado}
        >
          {avisos.ocupado ? "Activando…" : "Activar notificaciones"}
        </Button>
      </div>
    ),
    children: (
      <div className="ofn">
        <p className="ofn__txt">
          Activá las notificaciones para saber cuándo{" "}
          {quien ? "carga un gasto de los dos" : "alguien carga un gasto que comparten"}, cuándo
          cambia tu parte y cuándo te pasa plata.
        </p>
        <Muestra titulo={`${quien ?? "Sofía"} cargó Helado Cadore`} />
        <span className="k">Empiezan a llegar pronto. Si las activás ahora, ya queda listo.</span>
        {avisos.falla === "activar" && (
          <Notice tone="error">No se pudieron activar. Revisá la conexión y probá de nuevo.</Notice>
        )}
      </div>
    ),
  };
  return telefono ? <Sheet {...partes} /> : <Modal {...partes} size="sm" />;
}

/** Una notificación como la muestra el sistema, con la letra del teléfono. */
function Muestra({ titulo }: { titulo: string }) {
  return (
    <div className="ofn__muestra" role="img" aria-label={`Ejemplo de notificación: ${titulo}`}>
      <div className="ofn__una">
        <svg className="ofn__app" viewBox="0 0 48 48" aria-hidden="true">
          <rect width="48" height="48" rx="11" fill="#121110" />
          <g fill="none" stroke="#FFFFFF" strokeWidth="6">
            <path d="M26.60 9.23A15 15 0 0 1 35.49 14.36" />
            <path d="M38.10 18.87A15 15 0 0 1 38.10 29.13" />
            <path d="M35.49 33.64A15 15 0 0 1 26.60 38.77" />
            <path d="M21.40 38.77A15 15 0 0 1 12.51 33.64" />
            <path d="M9.90 29.13A15 15 0 0 1 9.90 18.87" strokeOpacity="0.35" />
            <path d="M12.51 14.36A15 15 0 0 1 21.40 9.23" strokeOpacity="0.35" />
          </g>
        </svg>
        <span className="ofn__datos">
          <span className="ofn__cab">
            <span className="ofn__tit">{titulo}</span>
            <span className="ofn__hora">ahora</span>
          </span>
          <span>$ 11.800, tu parte es $ 5.900</span>
        </span>
      </div>
    </div>
  );
}
