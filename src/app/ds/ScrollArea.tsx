import {
  type CSSProperties,
  createElement,
  type HTMLAttributes,
  type PointerEvent,
  type ReactNode,
  type Ref,
  type UIEvent,
  useEffect,
  useLayoutEffect,
  useRef,
} from "react";
import { assignRef, cx } from "./util";

export interface ScrollAreaProps {
  children?: ReactNode;
  axis?: "y" | "x" | "both";
  maxHeight?: number | string;
  className?: string;
  style?: CSSProperties;
  as?: string;
  viewportAs?: string;
  viewportClassName?: string;
  viewportStyle?: CSSProperties;
  viewportProps?: HTMLAttributes<HTMLElement> & Record<string, unknown>;
  viewportRef?: Ref<HTMLElement>;
  onScroll?: (e: UIEvent<HTMLElement>) => void;
  /** Bordes que se desvanecen donde queda contenido. `'bottom'`: solo abajo (con encabezados fijos). */
  fade?: boolean | "bottom";
}

interface Drag {
  hz: boolean;
  start: number;
  from: number;
  k: number;
}

/**
 * Contenedor con scroll y barra flotante tipo macOS: sin barra nativa, una fina encima del contenido que aparece
 * al scrollear, se agranda al pasar por encima y se va sola. Se puede agarrar y tocar la pista para saltar.
 */
export function ScrollArea(p: ScrollAreaProps) {
  const axis = p.axis || "y";
  const fade = p.fade === undefined ? true : p.fade;
  const root = useRef<HTMLElement | null>(null);
  const vp = useRef<HTMLElement | null>(null);
  const ty = useRef<HTMLDivElement | null>(null);
  const tx = useRef<HTMLDivElement | null>(null);
  const timer = useRef(0);
  const drag = useRef<Drag | null>(null);
  const ro = useRef<ResizeObserver | null>(null);

  function bar(c: number, sz: number, pos: number, thumb: HTMLDivElement | null, dir: "X" | "Y") {
    if (!thumb?.parentElement) return;
    const track = c - 8;
    if (sz <= c + 1 || track <= 0) {
      thumb.parentElement.style.display = "none";
      return;
    }
    thumb.parentElement.style.display = "";
    const size = Math.max(28, (track * c) / sz);
    const off = (pos / (sz - c)) * (track - size);
    thumb.style[dir === "Y" ? "height" : "width"] = `${size}px`;
    thumb.style.transform = `translate${dir}(${off}px)`;
  }
  function edge(name: string, on: boolean) {
    root.current?.classList.toggle(name, on);
  }
  function measure() {
    const el = vp.current;
    if (!el) return;
    if (axis !== "x") bar(el.clientHeight, el.scrollHeight, el.scrollTop, ty.current, "Y");
    if (axis !== "y") bar(el.clientWidth, el.scrollWidth, el.scrollLeft, tx.current, "X");
    if (axis !== "x") edge("is-scrolled", el.scrollTop > 1);
    if (!fade) return;
    if (axis === "x") {
      edge("has-left", el.scrollLeft > 1);
      edge("has-right", el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
    } else {
      edge("has-top", fade !== "bottom" && el.scrollTop > 1);
      edge("has-bottom", el.scrollTop + el.clientHeight < el.scrollHeight - 1);
    }
  }
  function wake() {
    const r = root.current;
    if (!r) return;
    r.classList.add("is-scrolling");
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => r.classList.remove("is-scrolling"), 900);
  }
  useLayoutEffect(() => {
    measure();
    if (typeof ResizeObserver === "undefined" || !vp.current) return;
    if (!ro.current) {
      ro.current = new ResizeObserver(() => measure());
      ro.current.observe(vp.current);
    }
    for (const c of Array.from(vp.current.children)) ro.current.observe(c);
  });
  useEffect(
    () => () => {
      ro.current?.disconnect();
      window.clearTimeout(timer.current);
    },
    [],
  );

  function down(e: PointerEvent<HTMLDivElement>, dir: "x" | "y") {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const el = vp.current;
    const hz = dir === "x";
    const thumb = (hz ? tx : ty).current;
    if (!el || !thumb) return;
    const c = hz ? el.clientWidth : el.clientHeight;
    const sz = hz ? el.scrollWidth : el.scrollHeight;
    const size = hz ? thumb.offsetWidth : thumb.offsetHeight;
    const track = c - 8;
    if (e.target !== thumb) {
      const rect = e.currentTarget.getBoundingClientRect();
      const at = (hz ? e.clientX - rect.left : e.clientY - rect.top) - size / 2;
      const to = Math.max(0, Math.min(1, at / Math.max(1, track - size))) * (sz - c);
      if (hz) el.scrollLeft = to;
      else el.scrollTop = to;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = {
      hz,
      start: hz ? e.clientX : e.clientY,
      from: hz ? el.scrollLeft : el.scrollTop,
      k: (sz - c) / Math.max(1, track - size),
    };
    root.current?.classList.add("is-grabbing");
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    const el = vp.current;
    if (!d || !el) return;
    const delta = (d.hz ? e.clientX : e.clientY) - d.start;
    if (d.hz) el.scrollLeft = d.from + delta * d.k;
    else el.scrollTop = d.from + delta * d.k;
  }
  function up() {
    drag.current = null;
    root.current?.classList.remove("is-grabbing");
    wake();
  }
  function barEl(dir: "x" | "y", ref: Ref<HTMLDivElement>) {
    return (
      <div
        className={`fa-scroll__bar fa-scroll__bar--${dir}`}
        aria-hidden="true"
        onPointerDown={(e) => down(e, dir)}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
      >
        <div className="fa-scroll__thumb" ref={ref} />
      </div>
    );
  }

  const viewport = createElement(
    p.viewportAs || "div",
    {
      ...p.viewportProps,
      ref: (el: HTMLElement | null) => {
        vp.current = el;
        assignRef(p.viewportRef, el);
      },
      className: cx("fa-scroll__vp", `is-${axis}`, p.viewportClassName),
      style: p.viewportStyle,
      onScroll: (e: UIEvent<HTMLElement>) => {
        measure();
        wake();
        p.onScroll?.(e);
      },
    },
    p.children,
  );
  return createElement(
    p.as || "div",
    {
      ref: (el: HTMLElement | null) => {
        root.current = el;
      },
      className: cx("fa-scroll", fade && "is-fade", p.className),
      style: p.maxHeight ? { ...p.style, maxHeight: p.maxHeight } : p.style,
    },
    viewport,
    axis !== "x" && barEl("y", ty),
    axis !== "y" && barEl("x", tx),
  );
}
