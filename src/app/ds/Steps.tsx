import type { ReactNode } from "react";
import { cx } from "./util";

export interface Step {
  id: string;
  title: ReactNode;
  /** El título una vez hecho («Email sumado»). */
  doneTitle?: ReactNode;
  children?: ReactNode;
}

export interface StepsProps {
  items: Step[];
  /** El paso abierto, desde 0. Los anteriores van tildados; con `items.length`, todos. */
  current: number;
  /** El paso abierto espera algo de afuera: su marca gira. */
  waiting?: boolean;
  className?: string;
}

/** Un trámite de varios pasos: el activo se abre, el hecho se tilda y se pliega, y la línea baja hasta el que sigue. */
export function Steps({ items, current, waiting, className }: StepsProps) {
  return (
    <ol className={cx("fa-steps", className)}>
      {items.map((it, i) => {
        const done = i < current;
        const active = i === current;
        return (
          <li
            key={it.id}
            className={cx(
              "fa-step",
              done && "is-done",
              active && "is-active",
              active && waiting && "is-waiting",
            )}
            aria-current={active ? "step" : undefined}
          >
            <svg
              className="fa-step__mark"
              viewBox="0 0 20 20"
              width="20"
              height="20"
              aria-hidden="true"
            >
              <circle className="fa-step__ring" cx="10" cy="10" r="9" />
              <circle className="fa-step__arc" cx="10" cy="10" r="9" />
              <circle className="fa-step__dot" cx="10" cy="10" r="4" />
              <path className="fa-step__tick" d="M6.25 10.25L9 13L13.75 7.5" />
            </svg>
            <div className="fa-step__col">
              <h3 className="fa-step__title">
                {done ? (it.doneTitle ?? it.title) : it.title}
                {done && <span className="fa-sr"> (listo)</span>}
              </h3>
              <div className="fa-step__fold">
                <div className="fa-step__clip">
                  <div className="fa-step__body">{it.children}</div>
                </div>
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
