import type { CSSProperties, ReactNode } from "react";
import { cx } from "./util";

export interface PanelProps {
  title?: ReactNode;
  subtitle?: ReactNode;
  action?: ReactNode;
  /** Sin borde ni padding. */
  flush?: boolean;
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
}

/** Bloque con borde, para formularios y paneles laterales. Las pantallas van sin tarjetas: secciones con h2. */
export function Panel(p: PanelProps) {
  return (
    <section className={cx("fa-panel", p.flush && "is-flush", p.className)} style={p.style}>
      {(p.title || p.action) && (
        <header className="fa-panel__head">
          <div>
            <h3 className="fa-panel__title">{p.title}</h3>
            {p.subtitle && <p className="fa-panel__sub">{p.subtitle}</p>}
          </div>
          {p.action}
        </header>
      )}
      <div className="fa-panel__body">{p.children}</div>
    </section>
  );
}
