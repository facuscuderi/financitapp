import type { ReactNode } from "react";
import { Brand } from "./Brand";
import { Icon, type IconName } from "./Icon";
import { Mark } from "./Logo";
import { cx } from "./util";

export interface ConnectionNode {
  label: string;
  /** Una marca, un ícono o, sin ninguno, el anillo de Financitapp. */
  brand?: string;
  icon?: IconName;
}

export interface ConnectionCable {
  /** Las dos fichas separadas, casi juntas o enchufadas. */
  state: "far" | "near" | "joined";
  /** El del paso en curso, en cobalto. */
  active?: boolean;
  /** Una señal corre hasta la ficha y no pasa: todavía falta la otra punta. */
  waiting?: boolean;
  /** Se acaba de enchufar: destella una vez. */
  clicks?: boolean;
}

export interface ConnectionProps {
  /** Qué está conectado con qué, para lectores de pantalla. */
  label: string;
  nodes: readonly [ConnectionNode, ConnectionNode, ConnectionNode];
  cables: readonly [ConnectionCable, ConnectionCable];
  /** Lo que viaja: por el segundo cable (`second`, 760 ms) o de punta a punta (`through`, 2,2 s). */
  travel?: { path: "second" | "through"; content: ReactNode } | null;
  className?: string;
}

function Cable({ c, side }: { c: ConnectionCable; side: "a" | "b" }) {
  // las coordenadas salen del centro de la ficha: el cable se corta solo donde empieza cada punta
  return (
    <svg className={`fa-conn__cable fa-conn__cable--${side}`} aria-hidden="true">
      <svg x="50%" y="26" overflow="visible" aria-hidden="true">
        <g
          className={cx(
            "fa-cable",
            `is-${c.state}`,
            c.active && "is-active",
            c.waiting && "is-waiting",
            c.clicks && "is-clicking",
          )}
        >
          <g className="fa-cable__a">
            <path d="M-120 0H-13" />
            <path className="fa-cable__signal" d="M-62 0H-13" />
            <path d="M0 -3h6M0 3h6" />
            <path className="fa-cable__plug" d="M0 -7H-6A7 7 0 0 0 -6 7H0Z" />
          </g>
          <g className="fa-cable__b">
            <path d="M13 0H120" />
            <path className="fa-cable__plug" d="M0 -7H6A7 7 0 0 1 6 7H0Z" />
          </g>
          <path
            className="fa-cable__click"
            d="M0 -13V-19M-9 -12L-13 -16.5M9 -12L13 -16.5M0 13V19M-9 12L-13 16.5M9 12L13 16.5"
          />
        </g>
      </svg>
    </svg>
  );
}

/** Conectar algo de afuera: tres puntas unidas por dos cables que se enchufan. Nada se mueve si no pasa algo. */
export function Connection({ label, nodes, cables, travel, className }: ConnectionProps) {
  return (
    <div
      className={cx("fa-conn", travel && `fa-conn--${travel.path}`, className)}
      role="img"
      aria-label={label}
    >
      <Cable c={cables[0]} side="a" />
      <Cable c={cables[1]} side="b" />
      {travel && (
        <div className="fa-conn__lane" aria-hidden="true">
          <div className="fa-conn__travel">
            <span className={cx(travel.path === "second" && "is-icon")}>{travel.content}</span>
          </div>
        </div>
      )}
      {nodes.map((n) => (
        <div key={n.label} className="fa-conn__node" aria-hidden="true">
          {n.brand ? (
            <Brand id={n.brand} size={52} decorative />
          ) : (
            <span className="fa-conn__piece">
              {n.icon ? <Icon name={n.icon} size={24} /> : <Mark size={34} decorative />}
            </span>
          )}
          {n.label}
        </div>
      ))}
    </div>
  );
}
