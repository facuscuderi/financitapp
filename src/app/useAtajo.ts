import { useEffect, useRef } from "react";

/**
 * Atajo de una tecla (la N de «Cargar movimiento»). No corre mientras escribís en un campo ni con un panel o un
 * modal abierto, ni con Cmd, Ctrl o Alt.
 */
export function useAtajo(tecla: string, fn: () => void) {
  const cb = useRef(fn);
  cb.current = fn;
  useEffect(() => {
    function f(e: KeyboardEvent) {
      if (e.key.toLowerCase() !== tecla.toLowerCase()) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t?.closest?.("input, textarea, select, [contenteditable]")) return;
      if (document.querySelector('[role="dialog"]')) return;
      e.preventDefault();
      cb.current();
    }
    document.addEventListener("keydown", f);
    return () => document.removeEventListener("keydown", f);
  }, [tecla]);
}
