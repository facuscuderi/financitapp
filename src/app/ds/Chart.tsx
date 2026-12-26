import { type ReactNode, type RefObject, useId, useLayoutEffect, useRef, useState } from "react";
import type { Money } from "../../domain";
import { Amount } from "./Amount";
import { formatCompact, formatEje } from "./format";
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

/** Eje Y desde cero, con un máximo redondo. `entero`: conteos (personas, veces), con las cuatro marcas en enteros. */
function escalaDesdeCero(vals: number[], T: number, ih: number, entero = false) {
  let max = niceMax(Math.max(0, ...vals));
  const minv = Math.min(0, ...vals);
  const min = minv < 0 ? -niceMax(-minv) : 0;
  if (entero && !min) max = 4 * Math.ceil(niceStep(Math.max(1, ...vals) / 4));
  return { min, max, y: (v: number) => T + ih - ((v - min) / (max - min)) * ih };
}

function Tip(p: {
  x: number;
  y: number;
  W: number;
  H?: number;
  /** `auto`: al costado del punto, del lado que entra. */
  side?: "top" | "auto";
  title: ReactNode;
  children: ReactNode;
}) {
  const side = p.side === "auto" ? (p.x + 210 > p.W ? "left" : "right") : "top";
  const style =
    side === "top"
      ? { left: `${Math.min(Math.max(p.x, 90), p.W - 90)}px`, top: `${p.y}px` }
      : { left: `${p.x}px`, top: `${Math.min(Math.max(p.y, 48), (p.H ?? 9999) - 48)}px` };
  return (
    <div className={`fa-tip fa-tip--${side}`} style={style}>
      <div className="fa-tip__title">{p.title}</div>
      {p.children}
    </div>
  );
}

interface FilaSr {
  k: string;
  value: number;
  money?: Money;
  /** El valor de la serie para comparar, si hay. */
  cmp?: number | null;
}

/**
 * Lo que dice el gráfico, para lectores de pantalla: el dibujo es una imagen con su nombre y esto son los datos.
 * Una serie larga (los días de seis meses) va resumida: el primero, el más bajo, el más alto y el último.
 */
function DatosSr(p: {
  filas: FilaSr[];
  currency?: string | null;
  decimals?: number;
  cmpLabel?: string;
}) {
  let filas = p.filas;
  if (filas.length > 24) {
    const porValor = [...filas].sort((a, b) => a.value - b.value);
    const elegidas = new Set([filas[0], porValor[0], porValor[porValor.length - 1], filas.at(-1)]);
    filas = filas.filter((f) => elegidas.has(f));
  }
  return (
    <ul className="fa-sr">
      {filas.map((f, i) => (
        <li key={`${f.k}${String(i)}`}>
          {f.k}:{" "}
          <Amount
            money={f.money}
            value={f.value}
            currency={p.currency}
            decimals={p.decimals}
            size="sm"
          />
          {f.cmp != null && (
            <>
              {" "}
              ({p.cmpLabel}: <Amount value={f.cmp} currency={p.currency} size="sm" />)
            </>
          )}
        </li>
      ))}
    </ul>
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
  /** 0 para conteos: el eje marca solo enteros y el globo va sin centavos. */
  decimals?: number;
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
    p.decimals === 0,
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
      <DatosSr
        filas={data.map((x) => ({ k: x.title ?? x.label, value: x.value, money: x.money }))}
        currency={p.currency}
        decimals={p.decimals}
      />
      {d && hov != null && (
        <Tip
          x={bx(hov) + bw / 2}
          y={sc.y(Math.max(0, d.value)) - 10}
          W={W}
          title={d.title ?? d.label}
        >
          <Amount
            money={d.money}
            value={d.value}
            currency={p.currency}
            decimals={p.decimals}
            size="sm"
          />
        </Tip>
      )}
    </div>
  );
}

function niceStep(v: number) {
  const p = 10 ** Math.floor(Math.log10(v));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}

/**
 * Eje Y desde cero o ajustado a los datos (`zero: false`), con cuatro o cinco tramos redondos: las marcas son
 * múltiplos del paso (41,20 / 41,25 / 41,30 M, nunca 41,26).
 */
export function escala(vals: number[], T: number, ih: number, desdeCero: boolean, entero = false) {
  if (desdeCero) {
    const sc = escalaDesdeCero(vals, T, ih, entero);
    return { ...sc, ticks: [0, 1, 2, 3, 4].map((k) => sc.min + ((sc.max - sc.min) * k) / 4) };
  }
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  let step = niceStep((hi - lo || Math.abs(hi) || 1) / 4);
  let min = Math.floor(lo / step) * step;
  let n = Math.round((Math.ceil(hi / step) * step - min) / step);
  // más de cinco tramos: el paso redondo que sigue
  while (n > 5) {
    step = niceStep(step * 1.01);
    min = Math.floor(lo / step) * step;
    n = Math.round((Math.ceil(hi / step) * step - min) / step);
  }
  n = Math.max(n, 4);
  const max = min + step * n;
  const ticks = Array.from({ length: n + 1 }, (_, k) => min + step * k);
  return { min, max, ticks, y: (v: number) => T + ih - ((v - min) / (max - min)) * ih };
}

type Escala = ReturnType<typeof escala>;

/** La escala de antes, si los valores todavía entran y no queda grande; si no, la nueva. */
export function sostener(antes: Escala | null, nueva: Escala, vals: readonly number[]): Escala {
  if (!antes || !vals.every((v) => v >= antes.min && v <= antes.max)) return nueva;
  return nueva.max - nueva.min >= (antes.max - antes.min) / 2 ? antes : nueva;
}

const fx = (v: number) => v.toFixed(1);

/** Curva monótona (Fritsch–Carlson): suave sin inventar picos entre puntos. */
function monotone(pts: [number, number][]) {
  const n = pts.length;
  const p0 = pts[0];
  if (!p0) return "";
  if (n === 1) return `M${fx(p0[0])} ${fx(p0[1])}`;
  const dx: number[] = [];
  const m: number[] = [];
  const t: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const a = pts[i] as [number, number];
    const b = pts[i + 1] as [number, number];
    dx[i] = b[0] - a[0];
    m[i] = (b[1] - a[1]) / (dx[i] || 1);
  }
  t[0] = m[0] ?? 0;
  t[n - 1] = m[n - 2] ?? 0;
  for (let i = 1; i < n - 1; i++) {
    const m0 = m[i - 1] ?? 0;
    const m1 = m[i] ?? 0;
    const d0 = dx[i - 1] ?? 0;
    const d1 = dx[i] ?? 0;
    t[i] = m0 * m1 <= 0 ? 0 : (3 * (d0 + d1)) / ((2 * d1 + d0) / m0 + (d1 + 2 * d0) / m1);
  }
  let d = `M${fx(p0[0])} ${fx(p0[1])}`;
  for (let i = 0; i < n - 1; i++) {
    const a = pts[i] as [number, number];
    const b = pts[i + 1] as [number, number];
    const k = (dx[i] ?? 0) / 3;
    d += `C${fx(a[0] + k)} ${fx(a[1] + (t[i] ?? 0) * k)} ${fx(b[0] - k)} ${fx(b[1] - (t[i + 1] ?? 0) * k)} ${fx(b[0])} ${fx(b[1])}`;
  }
  return d;
}

export interface LineDatum {
  label: string;
  value: number;
  /** El importe exacto para el globo; sin esto, `value`. */
  money?: Money;
  /** Título del globo («dic 2026»). */
  title?: string;
}

export interface LineChartProps {
  data: LineDatum[];
  /** Serie para comparar (tu costo promedio), alineada con `data`; null corta la línea. */
  compare?: (number | null)[];
  seriesLabel?: string;
  compareLabel?: string;
  currency?: string | null;
  /** 0 para conteos, con `zero`: el eje marca solo enteros y el globo va sin centavos. */
  decimals?: number;
  height?: number;
  /** Punto resaltado; por defecto, el último. */
  highlight?: number;
  /** Eje desde cero (por defecto se ajusta a los datos). */
  zero?: boolean;
  /** Cómo se lee la variación en el globo («vs. nov»); sin esto, la etiqueta del punto anterior. */
  vsLabel?: (prev: LineDatum) => string;
  label?: string;
  className?: string;
}

/** Lo que ocupa, más o menos, cada letra de las etiquetas de los ejes. */
const ANCHO_LETRA = 7.2;

/**
 * Evolución en el tiempo: curva suave con un área que se desvanece, el último punto en cobalto y, si hace falta,
 * otra serie punteada para comparar. Al pasar, la línea se recorre y lo que viene después se apaga; el globo va
 * al costado del punto. Las etiquetas del eje se ralean si no entran, siempre con la del punto resaltado.
 */
export function LineChart(p: LineChartProps) {
  const data = p.data;
  const cmp = p.compare ?? null;
  const H = p.height ?? 220;
  const ref = useRef<HTMLDivElement>(null);
  const W = useWidth(ref, 560);
  const uid = `fa${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const R = 12;
  const T = 14;
  const B = 28;
  const ih = H - T - B;
  const base = T + ih;
  const vals = data.map((d) => d.value);
  for (const v of cmp ?? []) if (v != null) vals.push(v);
  // con el último punto en vivo, la escala se queda mientras la línea entre: si no, el eje salta al cruzar una marca
  const historia = `${data
    .slice(0, -1)
    .map((d) => d.value)
    .join()}|${(cmp ?? []).join()}|${p.currency ?? ""}|${ih}|${!!p.zero}`;
  const previa = useRef<{ historia: string; sc: Escala } | null>(null);
  const sc = sostener(
    previa.current?.historia === historia ? previa.current.sc : null,
    escala(vals.length ? vals : [0], T, ih, !!p.zero, p.decimals === 0),
    vals,
  );
  useLayoutEffect(() => {
    previa.current = { historia, sc };
  });
  const ticks = sc.ticks;
  const ejeY = formatEje(ticks, p.currency);
  // el margen del eje sale del importe más largo: «US$ 25.400» no entra en los 56 de siempre
  const L = Math.max(56, Math.ceil(Math.max(0, ...ejeY.map((e) => e.length)) * ANCHO_LETRA) + 12);
  const iw = Math.max(10, W - L - R);
  const step = iw / Math.max(1, data.length - 1);
  const x = (i: number) => (data.length < 2 ? L + iw / 2 : L + i * step);
  const hi = p.highlight ?? data.length - 1;
  const [hov, setHov] = useState<number | null>(null);
  const line = monotone(data.map((d, i) => [x(i), sc.y(d.value)]));
  const area = data.length ? `${line}L${fx(x(data.length - 1))} ${base}L${fx(x(0))} ${base}Z` : "";
  // los null del comparativo cortan la línea (no valen 0): cada tramo con datos se dibuja aparte
  let cmpLine: string | null = null;
  if (cmp) {
    const runs: [number, number][][] = [[]];
    cmp.forEach((v, i) => {
      const run = runs[runs.length - 1] as [number, number][];
      if (v == null) {
        if (run.length) runs.push([]);
      } else run.push([x(i), sc.y(v)]);
    });
    cmpLine =
      runs
        .filter((r) => r.length > 1)
        .map(monotone)
        .join("") || null;
  }
  const show = hov;
  const cut = show != null ? x(show) : null;
  const d = show != null ? data[show] : undefined;
  const prev = show != null && show > 0 ? data[show - 1] : undefined;
  const pct = d && prev?.value ? ((d.value - prev.value) / Math.abs(prev.value)) * 100 : null;
  // etiquetas del eje: cada `salto` puntos, de atrás para adelante desde la resaltada, sin pisarla
  const salto = Math.max(1, Math.ceil(44 / Math.max(1, step)));
  // la última va alineada a la derecha y ocupa más hacia adentro («Ahora» pisaba a «14:30»)
  const pisa = (i: number) =>
    hi === data.length - 1 &&
    (hi - i) * step <
      ((data[hi]?.label.length ?? 0) + (data[i]?.label.length ?? 0) / 2) * ANCHO_LETRA + 6;
  const conEtiqueta = (i: number) =>
    salto === 1 || i === hi || ((hi - i) % salto === 0 && Math.abs(i - hi) >= salto && !pisa(i));
  const hilo = data[hi];
  return (
    <div className={cx("fa-chart", "fa-linechart", p.className)}>
      {cmp && (
        <div className="fa-chart__legend">
          <span className="fa-chart__key">{p.seriesLabel ?? "Este año"}</span>
          <span className="fa-chart__key is-cmp">{p.compareLabel ?? "Año anterior"}</span>
        </div>
      )}
      <div
        className="fa-chart__plot"
        ref={ref}
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          if (!data.length) return;
          setHov(
            Math.max(0, Math.min(data.length - 1, Math.round((e.clientX - r.left - L) / step))),
          );
        }}
        onPointerLeave={() => setHov(null)}
      >
        <svg width={W} height={H} role="img" aria-label={p.label ?? "Gráfico de línea"}>
          <defs>
            <linearGradient id={`${uid}g`} x1={0} y1={0} x2={0} y2={1}>
              <stop offset="0%" className="fa-chart__stop-a" />
              <stop offset="100%" className="fa-chart__stop-b" />
            </linearGradient>
            <clipPath id={`${uid}c`}>
              <rect x={0} y={0} width={cut ?? W} height={H} />
            </clipPath>
          </defs>
          {ticks.map((t, k) => (
            <g key={t}>
              <line
                x1={L}
                x2={W - R}
                y1={sc.y(t)}
                y2={sc.y(t)}
                className={cx("fa-chart__grid", k === 0 && "is-base")}
              />
              <text x={L - 12} y={sc.y(t) + 4} textAnchor="end" className="fa-chart__ylab">
                {ejeY[k]}
              </text>
            </g>
          ))}
          {data.map((dd, i) =>
            conEtiqueta(i) ? (
              <text
                // biome-ignore lint/suspicious/noArrayIndexKey: un punto por posición, las etiquetas se repiten (días)
                key={i}
                x={x(i)}
                y={H - 8}
                textAnchor={
                  data.length > 1 && i === 0
                    ? "start"
                    : i === data.length - 1 && data.length > 1
                      ? "end"
                      : "middle"
                }
                className={cx("fa-chart__xlab", i === hi && "is-hi", i === show && "is-hov")}
              >
                {dd.label}
              </text>
            ) : null,
          )}
          {cmpLine && <path d={cmpLine} className="fa-chart__cmp" />}
          <path
            d={area}
            fill={`url(#${uid}g)`}
            className="fa-chart__area"
            clipPath={`url(#${uid}c)`}
          />
          {cut != null && <path d={line} className="fa-chart__line is-after" />}
          <path d={line} className="fa-chart__line" clipPath={`url(#${uid}c)`} />
          {show != null && (
            <line x1={x(show)} x2={x(show)} y1={T} y2={base} className="fa-chart__guide" />
          )}
          {hilo && show !== hi && (
            <g className={show != null ? "is-dim" : undefined}>
              <circle cx={x(hi)} cy={sc.y(hilo.value)} r={9} className="fa-chart__halo" />
              <circle cx={x(hi)} cy={sc.y(hilo.value)} r={4.5} className="fa-chart__dot is-hi" />
            </g>
          )}
          {d && show != null && (
            <g>
              <circle
                cx={x(show)}
                cy={sc.y(d.value)}
                r={10}
                className={cx("fa-chart__halo", show !== hi && "is-hov")}
              />
              <circle
                cx={x(show)}
                cy={sc.y(d.value)}
                r={4.5}
                className={cx("fa-chart__dot", show === hi && "is-hi")}
              />
            </g>
          )}
        </svg>
        <DatosSr
          filas={data.map((pt, i) => ({
            k: pt.title ?? pt.label,
            value: pt.value,
            money: pt.money,
            cmp: cmp?.[i],
          }))}
          currency={p.currency}
          decimals={p.decimals}
          cmpLabel={p.compareLabel ?? "Año anterior"}
        />
        {d && show != null && (
          <Tip x={x(show)} y={sc.y(d.value)} W={W} H={H} side="auto" title={d.title ?? d.label}>
            <div className="fa-tip__value">
              <Amount
                money={d.money}
                value={d.value}
                currency={p.currency}
                decimals={p.decimals}
                size="sm"
              />
            </div>
            {(pct != null || (cmp && cmp[show] != null)) && (
              <div className="fa-tip__rows">
                {pct != null && prev && (
                  <div className="fa-tip__row">
                    <span>
                      {p.vsLabel
                        ? p.vsLabel(prev)
                        : `vs. ${
                            String(prev.title ?? prev.label)
                              .toLowerCase()
                              .split(" ")[0]
                          }`}
                    </span>
                    <Amount
                      value={pct}
                      currency={null}
                      unit="%"
                      decimals={1}
                      sign="always"
                      tone="auto"
                      size="sm"
                    />
                  </div>
                )}
                {cmp && cmp[show] != null && (
                  <div className="fa-tip__row">
                    <span>{p.compareLabel ?? "Año anterior"}</span>
                    <span className="fa-tip__num">
                      {formatCompact(cmp[show] as number, p.currency)}
                    </span>
                  </div>
                )}
              </div>
            )}
          </Tip>
        )}
      </div>
    </div>
  );
}
