import {
  type ComponentProps,
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import { cx, Icon, type IconName } from "../ds";
import { Floating, useOutside } from "../ds/Select";

export interface Opcion {
  label: string;
  icon?: IconName;
  onClick: () => void;
  disabled?: boolean;
  /** En una lista donde se elige una (el año), si es la elegida. */
  elegida?: boolean;
}

const itemsDe = (n: HTMLElement | null) =>
  Array.from(n?.querySelectorAll<HTMLElement>("button:not(:disabled)") ?? []);

/** Un botón que abre opciones debajo: los ajustes de una pantalla y el año de Freelance, en la barra de arriba del teléfono. */
export function MenuDeOpciones({
  opciones,
  etiqueta,
  className,
  boton,
}: {
  opciones: Opcion[];
  etiqueta: string;
  className?: string;
  /** El botón, con lo que lo conecta al menú. */
  boton: (
    p: Pick<ComponentProps<"button">, "aria-haspopup" | "aria-expanded" | "onClick">,
  ) => ReactNode;
}) {
  const [abierto, setAbierto] = useState(false);
  const ancla = useRef<HTMLSpanElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  useOutside(ancla, () => setAbierto(false), abierto, pop);

  function cerrar() {
    setAbierto(false);
    ancla.current?.querySelector("button")?.focus();
  }
  useEffect(() => {
    if (!abierto) return;
    const lista = itemsDe(pop.current);
    (lista.find((n) => n.getAttribute("aria-checked") === "true") ?? lista[0])?.focus({
      preventScroll: true,
    });
  }, [abierto]);

  function onKeyDown(e: KeyboardEvent) {
    if (e.key === "Escape") cerrar();
    else if (e.key === "Tab") setAbierto(false);
    else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const l = itemsDe(pop.current);
      const i = l.indexOf(document.activeElement as HTMLElement);
      l[(i + (e.key === "ArrowDown" ? 1 : -1) + l.length) % l.length]?.focus();
    }
  }

  const lista = opciones.some((o) => o.elegida !== undefined);
  return (
    <span className={className} ref={ancla}>
      {boton({
        "aria-haspopup": "menu",
        "aria-expanded": abierto,
        onClick: () => setAbierto((a) => !a),
      })}
      {abierto && (
        <Floating anchor={ancla} popRef={pop} align={lista ? "left" : "right"}>
          <div
            className={cx("fa-pop tope-menu", lista && "es-lista")}
            role="menu"
            aria-label={etiqueta}
            tabIndex={-1}
            onKeyDown={onKeyDown}
          >
            {opciones.map((o) => (
              <button
                key={o.label}
                type="button"
                {...(o.elegida === undefined
                  ? { role: "menuitem" }
                  : { role: "menuitemradio", "aria-checked": o.elegida })}
                disabled={o.disabled}
                className={o.elegida ? "fa-option is-sel" : "fa-option"}
                onClick={() => {
                  cerrar();
                  o.onClick();
                }}
              >
                {o.icon && <Icon name={o.icon} size={18} />}
                {o.label}
              </button>
            ))}
          </div>
        </Floating>
      )}
    </span>
  );
}
