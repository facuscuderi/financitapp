// Foco solo con teclado: <html data-fa-kbd> mientras se navega con Tab o flechas; se va al tocar con el mouse.
// El anillo de foco del CSS cuelga de ese atributo.
const NAV_KEYS = new Set([
  "Tab",
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "Home",
  "End",
  "PageUp",
  "PageDown",
]);

let installed = false;

export function installKeyboardModality(): void {
  if (installed || typeof document === "undefined") return;
  installed = true;
  document.addEventListener(
    "keydown",
    (e) => {
      if (!NAV_KEYS.has(e.key)) return;
      const t = e.target as HTMLElement | null;
      const typing =
        !!t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable);
      if (e.key !== "Tab" && typing) return;
      document.documentElement.setAttribute("data-fa-kbd", "");
    },
    true,
  );
  document.addEventListener(
    "pointerdown",
    () => {
      document.documentElement.removeAttribute("data-fa-kbd");
    },
    true,
  );
}
