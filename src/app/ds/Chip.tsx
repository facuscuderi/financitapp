import { type ReactNode, useState } from "react";
import { Icon, type IconName } from "./Icon";
import { cx } from "./util";

export interface ChipProps {
  label: ReactNode;
  icon?: IconName;
  count?: ReactNode;
  selected?: boolean;
  defaultSelected?: boolean;
  onToggle?: (on: boolean) => void;
  onRemove?: () => void;
  className?: string;
}

/** Chip que se prende y se apaga (o se quita, con `onRemove`). */
export function Chip(p: ChipProps) {
  const [inner, setInner] = useState(!!p.defaultSelected);
  const on = p.selected !== undefined ? p.selected : inner;
  return (
    <span className={cx("fa-chip", on && "is-on", !!p.onRemove && "has-x", p.className)}>
      <button
        type="button"
        className="fa-chip__main"
        aria-pressed={p.onRemove ? undefined : on}
        onClick={() => {
          if (p.onRemove) return;
          setInner(!on);
          p.onToggle?.(!on);
        }}
      >
        {p.icon && <Icon name={p.icon} size={16} />}
        {p.label}
        {p.count != null && <span className="fa-chip__count">{p.count}</span>}
      </button>
      {p.onRemove && (
        <button
          type="button"
          className="fa-chip__x"
          aria-label={`Quitar ${typeof p.label === "string" ? p.label : ""}`}
          onClick={p.onRemove}
        >
          <Icon name="close" size={14} />
        </button>
      )}
    </span>
  );
}
