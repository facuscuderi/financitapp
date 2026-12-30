import { replaceEqualDeep } from "@tanstack/react-query";
import { useEffect, useMemo, useRef } from "react";

/**
 * Lo mismo que `valor`, pero cada parte que quedó igual a la de antes conserva su referencia: un componente con `memo` que
 * recibe una sola de las partes (la tabla de CEDEARs, cuando solo se movió una cripto) no se vuelve a dibujar. Para lo que se
 * rehace entero con cada precio en vivo. Compara objetos y listas simples (filas, `Money`), no `Map` ni clases.
 */
export function useEstable<T>(valor: T): T {
  const antes = useRef(valor);
  const estable = useMemo(() => replaceEqualDeep(antes.current, valor), [valor]);
  useEffect(() => {
    antes.current = estable;
  }, [estable]);
  return estable;
}
