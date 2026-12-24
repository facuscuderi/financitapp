import type { ReactNode } from "react";

/**
 * Un valor que cambia en vivo, con el lugar ya guardado para el más largo que puede tocar (`molde`, invisible): así
 * la columna no se estira ni corre a las demás con cada precio.
 */
export function Molde({
  molde,
  importe,
  children,
}: {
  molde: ReactNode;
  /** Con el peso de los importes de una tabla. */
  importe?: boolean;
  children: ReactNode;
}) {
  return (
    <span className={importe ? "inv-molde is-importe" : "inv-molde"}>
      <span className="inv-molde__lugar" aria-hidden="true">
        {molde}
      </span>
      {children}
    </span>
  );
}
