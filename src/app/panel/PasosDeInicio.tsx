import type { ReactNode } from "react";

/** Un ícono de los de Safari, para encontrarlo en la pantalla: no son los de la app. */
const Safari = ({ children }: { children: ReactNode }) => (
  <svg className="pasos-av__ico" viewBox="0 0 24 24" aria-hidden="true">
    {children}
  </svg>
);

/** Cómo poner Financitapp en el inicio del iPhone (canvas: Avisos.dc.html). `children`: el último paso, ya en la app instalada. */
export function PasosDeInicio({ children }: { children: ReactNode }) {
  return (
    <ol className="pasos-av">
      <li>
        En la barra de la dirección, tocá{" "}
        <Safari>
          <path d="M5 7h14M5 12h14M5 17h9" />
        </Safari>{" "}
        o{" "}
        <Safari>
          <circle cx="5.5" cy="12" r="1.2" fill="currentColor" />
          <circle cx="12" cy="12" r="1.2" fill="currentColor" />
          <circle cx="18.5" cy="12" r="1.2" fill="currentColor" />
        </Safari>{" "}
        y después{" "}
        <Safari>
          <path d="M12 14.5V3.5M8.5 6.5L12 3l3.5 3.5M8 10H6.5A1.5 1.5 0 0 0 5 11.5v8A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5v-8a1.5 1.5 0 0 0-1.5-1.5H16" />
        </Safari>{" "}
        <b>Compartir</b>. Si ya ves Compartir, tocalo directo.
      </li>
      <li>
        Bajá hasta{" "}
        <Safari>
          <rect x="4" y="4" width="16" height="16" rx="4" />
          <path d="M12 8.5v7M8.5 12h7" />
        </Safari>{" "}
        <b>Agregar a inicio</b>.
      </li>
      <li>
        Dejá prendido <b>Abrir como app web</b> y tocá <b>Agregar</b>.
      </li>
      <li>{children}</li>
    </ol>
  );
}
