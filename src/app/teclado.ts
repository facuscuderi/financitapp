/**
 * El teclado del teléfono. En iOS y en Chrome de Android no achica la ventana: la tapa. Mientras está abierto se marca
 * <html data-teclado> con lo que queda a la vista (`--vv-alto`, `--vv-arriba`), y con eso los paneles se acomodan
 * (el pie con «Guardar» queda arriba del teclado) y la barra de abajo se esconde.
 */
const MINIMO = 120; // menos que esto es la barra del navegador, que aparece y se va al scrollear

const esCampo = (e: Element | null): e is HTMLElement =>
  e instanceof HTMLElement && e.matches("input, textarea, [contenteditable]");

export function seguirTeclado() {
  const vv = window.visualViewport;
  if (!vv) return;
  const root = document.documentElement;
  let abierto = false;
  const medir = () => {
    // con zoom de dos dedos también se ve menos: ahí no hay teclado
    const tapa = root.clientHeight - vv.height;
    const ahora = vv.scale < 1.05 && tapa > MINIMO && esCampo(document.activeElement);
    if (ahora) {
      root.style.setProperty("--vv-alto", `${vv.height}px`);
      root.style.setProperty("--vv-arriba", `${vv.offsetTop}px`);
      root.dataset.teclado = "";
      if (!abierto) {
        // el panel se achicó: el campo que estás escribiendo tiene que seguir a la vista
        requestAnimationFrame(() => {
          const campo = document.activeElement;
          if (esCampo(campo) && campo.closest('[role="dialog"]'))
            campo.scrollIntoView({ block: "nearest" });
        });
      }
    } else if (abierto) {
      delete root.dataset.teclado;
      root.style.removeProperty("--vv-alto");
      root.style.removeProperty("--vv-arriba");
      // iOS a veces deja la ventana corrida al cerrarlo
      window.scrollTo(0, 0);
    }
    abierto = ahora;
  };
  vv.addEventListener("resize", medir);
  vv.addEventListener("scroll", medir);
}
