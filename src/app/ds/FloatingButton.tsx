import type { ButtonHTMLAttributes } from "react";
import { cx } from "./util";

export interface FloatingButtonProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> {
  /** Qué abre: «Cargar gasto». Se lee siempre; se ve mientras no está achicado. */
  children: string;
  /** Queda solo el «+»: al bajar por una lista. Con el mouse encima o con Tab vuelve el texto. */
  compact?: boolean;
  /** La tecla que hace lo mismo; no se muestra en el teléfono. */
  kbd?: string;
}

/** Botón que flota abajo a la derecha de la hoja, arriba de la barra en el teléfono. Uno solo por pantalla. */
export function FloatingButton({
  children,
  compact,
  kbd,
  className,
  type = "button",
  ...rest
}: FloatingButtonProps) {
  return (
    <button
      type={type}
      aria-label={children}
      aria-keyshortcuts={kbd}
      {...rest}
      className={cx("fa-fab", compact && "is-compact", className)}
    >
      <span className="fa-fab__mas" />
      <span className="fa-fab__texto">
        <span>
          {children}
          {kbd && <kbd className="fa-kbd">{kbd}</kbd>}
        </span>
      </span>
    </button>
  );
}
