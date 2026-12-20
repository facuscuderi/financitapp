import { type ReactNode, type RefObject, useLayoutEffect, useRef, useState } from "react";
import type { Money } from "../../domain";
import { Amount } from "./Amount";
import { formatCompact } from "./format";
import { cx } from "./util";

/** Ancho real del gráfico: el SVG se dibuja a ese ancho, sin escalar el texto. */
function useWidth(ref: RefObject<HTMLElement | null>, fallback: number) {
  const [w, setW] = useState(fallback);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setW(el.clientWidth || fallback);
    if (!window.ResizeObserver) return;
    const ro = new ResizeObserver((es) =>
      setW(Math.round(es[0]?.contentRect.width ?? 0) || fallback),
    );
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref, fallback]);
  return w;
}

function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}

/** Eje Y desde cero, con un máximo redondo. */
function escalaDesdeCero(vals: number[], T: number, ih: number) {
  const max = niceMax(Math.max(0, ...vals));
  const minv = Math.min(0, ...vals);
  const min = minv < 0 ? -niceMax(-minv) : 0;
  return { min, max, y: (v: number) => T + ih - ((v - min) / (max - min)) * ih };
}

function Tip(p: { x: number; y: number; W: number; title: ReactNode; children: ReactNode }) {
  const style = { left: `${Math.min(Math.max(p.x, 90), p.W - 90)}px`, top: `${p.y}px` };
  return (
    <div className="fa-tip fa-tip--top" style={style}>
      <div className="fa-tip__title">{p.title}</div>
      {p.children}
    </div>
  );
}

function barPath(x: number, y: number, w: number, base: number, radio: number) {
  const alto = base - y;
  if (alto <= 0) return "";
  const r = Math.min(radio, w / 2, alto);
  return `M${x} ${base}V${y + r}Q${x} ${y} ${x + r} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + r}V${base}Z`;
}

export interface BarDatum {
  label: string;
  /** Alto de la barra. */
  value: number;
  /** El importe exacto para el globo; sin esto, `value`. */
  money?: Money;
  /** Título del globo («dic 2026, hasta hoy»). */
  title?: string;
}

export interface BarChartProps {
  data: BarDatum[];
  height?: number;
  /** Barra resaltada; por defecto, la última. */
  highlight?: number;
  barWidth?: number;
  currency?: string | null;
  label?: string;
  className?: string;
}

/** Barras por mes: la resaltada en el color de dato, el resto apagadas; globo con el importe al pasar. */
export function BarChart(p: BarChartProps) {
  const data = p.data;
  const H = p.height ?? 220;
  const ref = useRef<HTMLDivElement>(null);
  const W = useWidth(ref, 560);
  const L = 64;
  const R = 8;
  const T = 12;
  const B = 28;
  const iw = Math.max(10, W - L - R);
  const ih = H - T - B;
  const sc = escalaDesdeCero(
    data.map((d) => d.value),
    T,
    ih,
  );
  const base = sc.y(0);
  const slot = iw / Math.max(1, data.length);
  const bw = Math.min(p.barWidth ?? 28, slot * 0.62);
  const hi = p.highlight ?? data.length - 1;
  const [hov, setHov] = useState<number | null>(null);
  const ticks = [0, 1, 2, 3, 4].map((k) => sc.min + ((sc.max - sc.min) * k) / 4);
  const bx = (i: number) => L + i * slot + (slot - bw) / 2;
  // si la etiqueta no entra en su lugar: los meses van con la inicial («E F M A…») y los números (días) salteados,
  // siempre con el resaltado y sin pisarlo
  const angosto = slot < 30;
  const numerico = data.every((x) => /^\d+$/.test(x.label));
  const salto = angosto && numerico ? Math.ceil(30 / slot) : 1;
  const etiqueta = (x: BarDatum, i: number) => {
    if (!angosto) return x.label;
    if (!numerico) return x.label.charAt(0).toUpperCase();
    return i === hi || (i % salto === 0 && Math.abs(i - hi) >= salto) ? x.label : "";
  };
  const d = hov != null ? data[hov] : undefined;
  return (
    <div
      className={cx("fa-chart", p.className)}
      ref={ref}
      onPointerMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        const i = Math.floor((e.clientX - r.left - L) / slot);
        setHov(i >= 0 && i < data.length ? i : null);
      }}
      onPointerLeave={() => setHov(null)}
    >
      <svg width={W} height={H} role="img" aria-label={p.label ?? "Gráfico de barras"}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={sc.y(t)} y2={sc.y(t)} className="fa-chart__grid" />
            <text x={L - 10} y={sc.y(t) + 4} textAnchor="end" className="fa-chart__ylab">
              {formatCompact(t, p.currency)}
            </text>
          </g>
        ))}
        {data.map((x, i) => (
          <g key={x.label + String(i)}>
            <path
              d={barPath(bx(i), sc.y(Math.max(0, x.value)), bw, base, 3)}
              className={cx("fa-chart__bar", i === hi && "is-hi", i === hov && "is-hov")}
            />
            <text
              x={bx(i) + bw / 2}
              y={H - 8}
              textAnchor="middle"
              className={cx("fa-chart__xlab", i === hi && "is-hi")}
            >
              {etiqueta(x, i)}
            </text>
          </g>
        ))}
      </svg>
      {d && hov != null && (
        <Tip
          x={bx(hov) + bw / 2}
          y={sc.y(Math.max(0, d.value)) - 10}
          W={W}
          title={d.title ?? d.label}
        >
          <Amount money={d.money} value={d.value} currency={p.currency} size="sm" />
        </Tip>
      )}
    </div>
  );
}
