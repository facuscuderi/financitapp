import { useEffect, useRef, useState } from "react";
import { quienTeInvito } from "../../data/supabase";
import { comoQuedaron } from "../avisos";
import { Button, Modal, Notice, Sheet, useToast } from "../ds";
import { ahoraNo, OFERTA, vaLaFranja } from "../oferta";
import { useAvisos } from "../useAvisos";
import { useGrupos } from "../useGrupo";
import { useTelefono } from "../useTelefono";
import { MuestraDeAviso } from "./MuestraDeAviso";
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
      const franja = vaLaFranja({
        invito: quienTeInvito(),
        grupos: grupos.length,
        ruta: window.location.pathname,
      });
      setAbierta(estado === "apagados" && !franja && !document.querySelector("[role=dialog]"));
    } else if (abierta && estado !== "apagados") {
      setAbierta(false);
      const dicho = comoQuedaron(estado, navigator);
      if (dicho) show(dicho);
    }
  }, [estado, listo, abierta, show, grupos.length]);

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
        <MuestraDeAviso
          titulo={`${quien ?? "Sofía"} cargó Helado Cadore`}
          texto="$ 11.800, tu parte es $ 5.900"
        />
        <span className="k">En Configuración elegís qué te avisa y si muestra los montos.</span>
        {avisos.falla === "activar" && (
          <Notice tone="error">No se pudieron activar. Revisá la conexión y probá de nuevo.</Notice>
        )}
      </div>
    ),
  };
  return telefono ? <Sheet {...partes} /> : <Modal {...partes} size="sm" />;
}
