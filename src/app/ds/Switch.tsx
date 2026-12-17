import {
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
  useId,
  useRef,
  useState,
} from "react";
import { Icon } from "./Icon";
import { cx } from "./util";

const SW_TRAVEL = 20;

export interface SwitchProps {
  label?: ReactNode;
  hint?: ReactNode;
  checked?: boolean;
  defaultChecked?: boolean;
  onChange?: (on: boolean) => void;
  disabled?: boolean;
  "aria-label"?: string;
  className?: string;
}

/**
 * Switch con perilla de vidrio, como el de iOS: al apretarla crece como una lente, se puede arrastrar y al soltar
 * va al lado más cercano; el cobalto la sigue.
 */
export function Switch(p: SwitchProps) {
  const [inner, setInner] = useState(!!p.defaultChecked);
  const on = p.checked !== undefined ? p.checked : inner;
  const [press, setPress] = useState(false);
  const [dragX, setDragX] = useState<number | null>(null);
  const drag = useRef<{ sx: number; base: number; x: number; moved: boolean } | null>(null);
  const skipClick = useRef(false);
  const autoId = useId();

  function set(v: boolean) {
    if (p.disabled || v === on) return;
    setInner(v);
    p.onChange?.(v);
  }
  function end(commit: boolean) {
    const d = drag.current;
    drag.current = null;
    setPress(false);
    setDragX(null);
    if (!d) return;
    if (d.moved) {
      skipClick.current = true;
      if (commit) set(d.x > 0.5);
    }
  }

  const sw = (
    <button
      type="button"
      role="switch"
      id={autoId}
      aria-checked={on}
      disabled={p.disabled}
      aria-label={p.label ? undefined : p["aria-label"]}
      className={cx("fa-switch", on && "is-on", press && "is-pressed", dragX != null && "is-drag")}
      style={dragX != null ? ({ "--x": dragX } as CSSProperties) : undefined}
      onClick={() => {
        if (skipClick.current) {
          skipClick.current = false;
          return;
        }
        set(!on);
      }}
      onPointerDown={(e: PointerEvent<HTMLButtonElement>) => {
        if (e.button !== 0 || p.disabled) return;
        drag.current = { sx: e.clientX, base: on ? 1 : 0, x: on ? 1 : 0, moved: false };
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          /* sin captura */
        }
        setPress(true);
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d) return;
        const dx = e.clientX - d.sx;
        if (!d.moved && Math.abs(dx) < 3) return;
        d.moved = true;
        d.x = Math.max(0, Math.min(1, d.base + dx / SW_TRAVEL));
        setDragX(d.x);
      }}
      onPointerUp={() => end(true)}
      onPointerCancel={() => end(false)}
      onLostPointerCapture={() => {
        if (drag.current) end(true);
      }}
    >
      <span className="fa-switch__track" aria-hidden="true">
        <span className="fa-switch__fill" />
      </span>
      <span className="fa-switch__knob" aria-hidden="true" />
    </button>
  );
  if (!p.label) return sw;
  return (
    <div className={cx("fa-switchrow", p.disabled && "is-disabled", p.className)}>
      <label htmlFor={autoId} className="fa-switchrow__text">
        <span className="fa-switchrow__label">{p.label}</span>
        {p.hint && <span className="fa-switchrow__hint">{p.hint}</span>}
      </label>
      {sw}
    </div>
  );
}

const TT_INNER = 62;
const TT_KNOB = 28;
const TT_PRESS = 36;

export interface ThemeToggleProps {
  /** El tema que se ve ahora (ya resuelto si la preferencia es «sistema»). */
  theme: "light" | "dark";
  /** Con el botón, para abrir el tema nuevo en círculo desde ahí. */
  onChange: (theme: "light" | "dark", from: HTMLElement | null) => void;
  "aria-label"?: string;
  className?: string;
}

/** Toggle de tema con perilla de vidrio: se toca o se arrastra; al soltar va al lado más cercano. */
export function ThemeToggle(p: ThemeToggleProps) {
  const cur = p.theme;
  const [drag, setDrag] = useState<{ x0: number; dx: number; moved: boolean } | null>(null);
  const self = useRef<HTMLButtonElement>(null);
  const apply = (next: "light" | "dark") => p.onChange(next, self.current);
  const pressed = !!drag;
  const kw = pressed ? TT_PRESS : TT_KNOB;
  const max = TT_INNER - 2 - kw;
  let t = cur === "dark" ? 1 : 0;
  if (drag?.moved) t = Math.max(0, Math.min(1, t + drag.dx / (TT_INNER - 2 - TT_PRESS)));
  const x = t * max;
  return (
    <button
      ref={self}
      type="button"
      role="switch"
      aria-checked={cur === "dark"}
      aria-label={p["aria-label"] || "Tema oscuro"}
      className={cx(
        "fa-theme",
        pressed && "is-pressed",
        drag?.moved && "is-dragging",
        cur === "dark" && "is-dark",
        p.className,
      )}
      style={{ "--t": t } as CSSProperties}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        setDrag({ x0: e.clientX, dx: 0, moved: false });
      }}
      onPointerMove={(e) => {
        if (!drag) return;
        const dx = e.clientX - drag.x0;
        setDrag({ x0: drag.x0, dx, moved: drag.moved || Math.abs(dx) > 3 });
      }}
      onPointerUp={() => {
        if (!drag) return;
        const next = drag.moved ? (t > 0.5 ? "dark" : "light") : cur === "dark" ? "light" : "dark";
        setDrag(null);
        if (next !== cur) apply(next);
      }}
      onPointerCancel={() => setDrag(null)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          apply(cur === "dark" ? "light" : "dark");
        }
      }}
    >
      <Icon name="sun-2" size={16} className="fa-theme__end fa-theme__sun" />
      <Icon name="moon" size={16} className="fa-theme__end fa-theme__moon" />
      <span
        className="fa-theme__knob"
        style={{ width: `${kw}px`, transform: `translateX(${x}px)` }}
      >
        <Icon name="sun-2" size={16} className="fa-theme__glyph fa-theme__glyph--sun" />
        <Icon name="moon" size={16} className="fa-theme__glyph fa-theme__glyph--moon" />
      </span>
    </button>
  );
}
