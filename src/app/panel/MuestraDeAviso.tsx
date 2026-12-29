import "./ofrecer.css";

/** Una notificación como la muestra el sistema, con la letra del teléfono. */
export function MuestraDeAviso({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <div
      className="ofn__muestra"
      role="img"
      aria-label={`Ejemplo de notificación: ${titulo}. ${texto}`}
    >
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
          <span>{texto}</span>
        </span>
      </div>
    </div>
  );
}
