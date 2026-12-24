import { Link } from "@tanstack/react-router";
import {
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Icon, type IconName } from "./Icon";
import { cx, reducedMotion } from "./util";

export interface TabItem {
  value: string;
  label: string;
  count?: ReactNode;
  /** Siempre: aparece solo en la tab activa. */
  icon: IconName;
  /** Con `to`, la tab es un link a otra pantalla (Mes / 5 meses). */
  to?: string;
}

export interface TabsProps {
  items: TabItem[];
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  variant?: "line" | "segmented";
  "aria-label"?: string;
  className?: string;
}

/** La tab activa suma su ícono a la izquierda y el indicador se estira y desliza al ancho nuevo. */
export function Tabs(p: TabsProps) {
  const items = p.items;
  const [inner, setInner] = useState(p.defaultValue ?? items[0]?.value);
  const value = p.value !== undefined ? p.value : inner;
  const refs = useRef<Record<string, HTMLElement | null>>({});
  const indRef = useRef<HTMLSpanElement>(null);
  const pos = useRef<{ x: number; w: number } | null>(null);
  const raf = useRef(0);

  function target() {
    const el = value ? refs.current[value] : null;
    return el ? { x: el.offsetLeft, w: el.offsetWidth } : null;
  }
  function paint(s: { x: number; w: number } | null) {
    const n = indRef.current;
    if (!n || !s) return;
    n.style.width = `${s.w}px`;
    n.style.transform = `translateX(${s.x}px)`;
  }
  function follow(animate: boolean) {
    cancelAnimationFrame(raf.current);
    const from = pos.current;
    const t0 = performance.now();
    const D = 300;
    // en el teléfono una fila larga se desliza: la elegida queda al medio, sin mover la hoja
    const fila = indRef.current?.parentElement;
    const desde = fila?.scrollLeft ?? 0;
    function step(now: number) {
      const to = target();
      if (!to) return;
      const k = !animate || !from || reducedMotion() ? 1 : Math.min(1, (now - t0) / D);
      const e = 1 - (1 - k) ** 3;
      const s =
        from && k < 1 ? { x: from.x + (to.x - from.x) * e, w: from.w + (to.w - from.w) * e } : to;
      pos.current = s;
      paint(s);
      if (fila && fila.scrollWidth > fila.clientWidth) {
        const hasta = to.x - (fila.clientWidth - to.w) / 2;
        fila.scrollLeft = desde + (hasta - desde) * (k < 1 ? e : 1);
      }
      if (now - t0 < D) raf.current = requestAnimationFrame(step);
    }
    step(t0);
  }
  // biome-ignore lint/correctness/useExhaustiveDependencies: sigue a la tab elegida
  useLayoutEffect(() => {
    follow(true);
    return () => cancelAnimationFrame(raf.current);
  }, [value, items.length]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: se acomoda al cargar la fuente y al cambiar el ancho
  useEffect(() => {
    document.fonts?.ready.then(() => follow(false));
    const f = () => follow(false);
    window.addEventListener("resize", f);
    return () => window.removeEventListener("resize", f);
  }, []);

  function choose(v: string) {
    setInner(v);
    p.onChange?.(v);
  }
  function onKey(e: KeyboardEvent, i: number) {
    const n = items.length;
    const j = e.key === "ArrowRight" ? (i + 1) % n : e.key === "ArrowLeft" ? (i - 1 + n) % n : -1;
    const next = items[j];
    if (j < 0 || !next) return;
    e.preventDefault();
    choose(next.value);
    refs.current[next.value]?.focus();
  }

  return (
    <div
      role="tablist"
      aria-label={p["aria-label"]}
      className={cx("fa-tabs", `fa-tabs--${p.variant || "line"}`, p.className)}
    >
      <span className="fa-tabs__ind" aria-hidden="true" ref={indRef} />
      {items.map((it, i) => {
        const on = it.value === value;
        const props = {
          ref: (el: HTMLElement | null) => {
            refs.current[it.value] = el;
          },
          role: "tab",
          "aria-selected": on,
          tabIndex: on ? 0 : -1,
          className: cx("fa-tab", on && "is-on", it.icon && "has-icon"),
          onClick: () => choose(it.value),
          onKeyDown: (e: KeyboardEvent) => onKey(e, i),
        };
        const body = (
          <>
            {it.icon && (
              <span className="fa-tab__icon" aria-hidden="true">
                <Icon name={it.icon} size={16} />
              </span>
            )}
            <span className="fa-tab__label" data-label={it.label}>
              {it.label}
            </span>
            {it.count != null && <span className="fa-tab__count">{it.count}</span>}
          </>
        );
        return it.to ? (
          <Link key={it.value} to={it.to} {...props}>
            {body}
          </Link>
        ) : (
          <button key={it.value} type="button" {...props}>
            {body}
          </button>
        );
      })}
    </div>
  );
}
