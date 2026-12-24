import { type ReactNode, useLayoutEffect, useMemo, useRef, useState } from "react";
import { add, type Money } from "../../domain";
import { Amount, type Tone } from "./Amount";
import { type BrandRef, brandOf } from "./Brand";
import { Icon, type IconName } from "./Icon";
import { ScrollArea } from "./ScrollArea";
import { cx, reducedMotion } from "./util";

// biome-ignore lint/suspicious/noExplicitAny: las filas son registros libres de cada pantalla
type Row = Record<string, any>;

/** Un importe exacto del motor en una celda. */
function esMoney(v: unknown): v is Money {
  return typeof v === "object" && v !== null && typeof (v as Money).amount === "bigint";
}

/** Número o `Money` en un `Amount`. */
const importe = (v: number | Money) => (esMoney(v) ? { money: v } : { value: v });

export interface TableColumn<R extends Row = Row> {
  key: string;
  label: ReactNode;
  width?: number | string;
  align?: "left" | "right" | "center";
  /** Importe: el valor de la fila es un `number` o un `Money` del motor. */
  amount?: boolean;
  currency?: string | null;
  tone?: Tone;
  sign?: "auto" | "always";
  /** Columna en gris (Medio). */
  muted?: boolean;
  sortable?: boolean;
  render?: (value: unknown, row: R) => ReactNode;
  /** Muestra el valor como etiqueta; todas las de la columna toman el ancho de la más larga. */
  tag?: boolean;
  /** Celda principal: nombre, con logo o ícono y una etiqueta antes (la cuota). */
  lead?: {
    sub?: (row: R) => ReactNode;
    icon?: (row: R) => IconName | null | undefined;
    /** Logo de 18 px; le gana al ícono. */
    brand?: (row: R) => BrandRef | null | undefined;
    pre?: (row: R) => ReactNode;
  };
  /** Logo de 18 px antes del texto (columnas Medio, Plataforma). */
  brand?: (row: R) => BrandRef | null | undefined;
  /** Fondo suave en toda la columna (el mes en curso). */
  highlight?: boolean;
  /** Fija la columna a la izquierda al scrollear de costado. */
  sticky?: boolean;
  /** `false`: en el teléfono la columna se resigna (queda lo que se lee primero: nombre y monto). */
  mobile?: boolean;
}

export interface TableProps<R extends Row = Row> {
  columns: TableColumn<R>[];
  rows: (R & { id?: string | number; strong?: boolean; tone?: Tone })[];
  defaultSort?: { key: string; dir: "asc" | "desc" };
  footer?: Record<string, ReactNode | number | Money>;
  onRowClick?: (row: R) => void;
  /** Con `onRowClick`, qué filas se pueden tocar. Sin esto, todas. */
  rowClickable?: (row: R) => boolean;
  caption?: string;
  /** Filas que entran sin salto: las demás se corren con suavidad. Necesitan `id`. */
  animateRows?: boolean;
  /** Con alto máximo el encabezado queda fijo y el cuerpo scrollea. */
  maxHeight?: number | string;
  groupBy?: (row: R) => string;
  /** Logo de 20 px en el título del grupo. */
  groupBrand?: (key: string) => BrandRef | null | undefined;
  /** Claves de importe que se suman en el título de cada grupo. */
  groupTotal?: string | string[];
  /** Tono del subtotal de cada grupo (`down` en los grupos de gasto). */
  groupTone?: (group: string) => Tone;
  dense?: boolean;
  /**
   * Con valores que cambian solos (precios en vivo): el orden que se eligió queda como estaba al tocar la columna, y
   * se rehace recién al tocar otra o si entran o salen filas. Necesitan `id`.
   */
  holdOrder?: boolean;
  className?: string;
}

/** Tabla a ancho completo: filas de 40 px en una línea, grupos con subtotal, divisores finos y hover en pastilla. */
export function Table<R extends Row = Row>(p: TableProps<R>) {
  const cols = p.columns;
  const [sort, setSort] = useState(p.defaultSort || null);
  const tbl = useRef<HTMLTableElement>(null);
  const posRef = useRef<Record<string, number> | null>(null);
  const ordenRef = useRef<{ sort: typeof sort; ids: string[] } | null>(null);

  // animateRows: FLIP de las filas que se corren; la nueva aparece
  useLayoutEffect(() => {
    const el = tbl.current;
    if (!p.animateRows || !el) {
      posRef.current = null;
      return;
    }
    const quieto = reducedMotion();
    const prev = posRef.current;
    const now: Record<string, number> = {};
    for (const tr of Array.from(el.querySelectorAll<HTMLTableRowElement>("tr[data-key]"))) {
      const k = tr.getAttribute("data-key") || "";
      now[k] = tr.offsetTop;
      if (!prev || quieto || !tr.animate) continue;
      const before = prev[k];
      if (before == null) {
        tr.animate([{ opacity: 0 }, { opacity: 1 }], {
          duration: 420,
          delay: 140,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)",
          fill: "backwards",
        });
      } else if (before !== now[k]) {
        tr.animate(
          [{ transform: `translateY(${before - (now[k] ?? 0)}px)` }, { transform: "none" }],
          {
            duration: 480,
            easing: "cubic-bezier(0.65, 0, 0.35, 1)",
          },
        );
      }
    }
    posRef.current = now;
  });

  // etiquetas de una misma columna, todas del ancho de la más larga: sin escalonado
  useLayoutEffect(() => {
    const el = tbl.current;
    if (!el) return;
    function ajustar() {
      if (!el) return;
      for (const c of cols) {
        if (!c.tag) continue;
        const tags = Array.from(
          el.querySelectorAll<HTMLElement>(`td[data-tag="${c.key}"] > .fa-tag`),
        );
        for (const t of tags) t.style.width = "";
        const max = tags.reduce(
          (m, t) => Math.max(m, Math.ceil(t.getBoundingClientRect().width)),
          0,
        );
        // en mobile la columna está oculta y mide 0: ahí no se fija, así vuelve bien al agrandar la ventana
        if (max) for (const t of tags) t.style.width = `${max}px`;
      }
    }
    ajustar();
    let live = true;
    document.fonts?.ready.then(() => {
      if (live) ajustar();
    });
    return () => {
      live = false;
    };
  });

  const rows = useMemo(() => {
    const r = p.rows.slice();
    const antes = ordenRef.current;
    if (p.holdOrder && sort && antes?.sort === sort && antes.ids.length === r.length) {
      const lugar = new Map(antes.ids.map((id, i) => [id, i]));
      if (r.every((x) => lugar.has(String(x.id))))
        return r.sort(
          (a, b) => (lugar.get(String(a.id)) as number) - (lugar.get(String(b.id)) as number),
        );
    }
    if (sort)
      r.sort((a, b) => {
        const x = a[sort.key];
        const y = b[sort.key];
        const c =
          typeof x === "number" && typeof y === "number"
            ? x - y
            : esMoney(x) && esMoney(y)
              ? Number(x.amount > y.amount) - Number(x.amount < y.amount)
              : String(x).localeCompare(String(y), "es");
        return sort.dir === "asc" ? c : -c;
      });
    return r;
  }, [p.rows, p.holdOrder, sort]);
  useLayoutEffect(() => {
    ordenRef.current = { sort, ids: rows.map((r) => String(r.id)) };
  }, [rows, sort]);

  const groups = useMemo(() => {
    if (!p.groupBy) return [{ key: "_", rows }];
    const out: { key: string; rows: typeof rows }[] = [];
    const at: Record<string, number> = {};
    for (const r of rows) {
      const k = p.groupBy(r);
      let i = at[k];
      if (i == null) {
        i = out.length;
        at[k] = i;
        out.push({ key: k, rows: [] });
      }
      out[i]?.rows.push(r);
    }
    return out;
  }, [rows, p.groupBy]);

  const totalKeys = p.groupTotal == null ? [] : ([] as string[]).concat(p.groupTotal);
  const colCls = (c: TableColumn<R>) =>
    cx(c.highlight && "is-hl", c.sticky && "is-sticky", c.mobile === false && "is-desk");
  const align = (c: TableColumn<R>) => c.align || (c.amount ? "right" : "left");
  const sumTone = (c: TableColumn<R>): Tone =>
    c.tone === "gain" || c.tone === "auto" ? c.tone : "neutral";
  function toggle(c: TableColumn<R>) {
    setSort(
      sort && sort.key === c.key
        ? { key: c.key, dir: sort.dir === "asc" ? "desc" : "asc" }
        : { key: c.key, dir: c.amount ? "desc" : "asc" },
    );
  }
  function cell(c: TableColumn<R>, r: R & { tone?: Tone }): ReactNode {
    const v = r[c.key];
    if (c.render) return c.render(v, r);
    if (c.amount && (typeof v === "number" || esMoney(v)))
      return (
        <Amount
          {...importe(v)}
          currency={c.currency}
          tone={r.tone || c.tone || "neutral"}
          sign={c.sign}
          size="sm"
          tabular
        />
      );
    if (c.tag) return v == null || v === "" ? null : <span className="fa-tag">{v}</span>;
    if (c.lead) {
      const sub = c.lead.sub?.(r);
      const pre = c.lead.pre?.(r);
      const br = c.lead.brand?.(r);
      const ic = !br ? c.lead.icon?.(r) : null;
      return (
        <div className="fa-cell-lead">
          {br && brandOf(br, 18)}
          {ic && <Icon name={ic} size={18} className="fa-cell-lead__icon" />}
          <div className="fa-cell-lead__text">
            <div className="fa-cell-lead__name">
              {pre && <span className="fa-tag fa-cell-lead__pre">{pre}</span>}
              {v}
            </div>
            {sub && <div className="fa-cell-lead__sub">{sub}</div>}
          </div>
        </div>
      );
    }
    if (c.brand) {
      const cb = c.brand(r);
      if (cb)
        return (
          <span className="fa-cell-brand">
            {brandOf(cb, 18)}
            <span className="fa-cell-brand__text">{v}</span>
          </span>
        );
    }
    return v;
  }

  return (
    <ScrollArea
      className={cx("fa-table-wrap", !!p.maxHeight && "is-sticky", p.className)}
      axis={p.maxHeight ? "both" : "x"}
      maxHeight={p.maxHeight}
      fade={p.maxHeight ? "bottom" : true}
    >
      <table
        ref={tbl}
        className={cx("fa-table", !!p.groupBy && "is-grouped", p.dense && "is-dense")}
      >
        {p.caption && <caption className="fa-sr">{p.caption}</caption>}
        <thead>
          <tr>
            {cols.map((c) => {
              const on = !!sort && sort.key === c.key;
              return (
                <th
                  key={c.key}
                  scope="col"
                  className={colCls(c)}
                  style={{ width: c.width, textAlign: align(c) }}
                  aria-sort={on ? (sort?.dir === "asc" ? "ascending" : "descending") : undefined}
                >
                  {c.sortable ? (
                    <button
                      type="button"
                      className={cx(
                        "fa-th-sort",
                        on && "is-on",
                        on && sort?.dir === "asc" && "is-asc",
                      )}
                      onClick={() => toggle(c)}
                    >
                      {c.label}
                      <Icon name="alt-arrow-down" size={14} />
                    </button>
                  ) : (
                    c.label
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        {groups.map((g) => {
          const head = !!p.groupBy && g.key != null && g.key !== "";
          return (
            <tbody key={g.key ?? "_"}>
              {head && (
                <tr className="fa-table__group">
                  {cols.map((c, ci) => {
                    if (ci === 0) {
                      const gb = p.groupBrand?.(g.key);
                      return (
                        <th key={c.key} scope="rowgroup" className={colCls(c)}>
                          {gb ? (
                            <span className="fa-cell-brand">
                              {brandOf(gb, 20)}
                              <span className="fa-cell-brand__text">{g.key}</span>
                            </span>
                          ) : (
                            g.key
                          )}
                        </th>
                      );
                    }
                    const tot = totalKeys.includes(c.key);
                    // los vacíos (un mes sin ese concepto) no cuentan
                    const vals = tot ? g.rows.map((r) => r[c.key]).filter((v) => v != null) : [];
                    const sum: number | Money =
                      vals.length && vals.every(esMoney)
                        ? (vals as Money[]).reduce((a, b) => add(a, b))
                        : vals.reduce((a: number, v) => a + (Number(v) || 0), 0);
                    return (
                      <td key={c.key} style={{ textAlign: align(c) }} className={colCls(c)}>
                        {tot ? (
                          <Amount
                            {...importe(sum)}
                            currency={c.currency}
                            sign={c.sign}
                            tone={p.groupTone ? p.groupTone(g.key) : sumTone(c)}
                            size="sm"
                            tabular
                          />
                        ) : null}
                      </td>
                    );
                  })}
                </tr>
              )}
              {g.rows.map((r, i) => {
                const clic = !!p.onRowClick && (!p.rowClickable || p.rowClickable(r));
                return (
                  <tr
                    key={r.id ?? i}
                    data-key={p.animateRows && r.id != null ? String(r.id) : undefined}
                    className={cx("fa-table__row", r.strong && "is-strong", clic && "is-click")}
                    onClick={clic ? () => p.onRowClick?.(r) : undefined}
                    // con teclado también: se llega con Tab y se abre con Enter o espacio
                    tabIndex={clic ? 0 : undefined}
                    onKeyDown={
                      clic
                        ? (e) => {
                            if (e.target !== e.currentTarget) return;
                            if (e.key !== "Enter" && e.key !== " ") return;
                            e.preventDefault();
                            p.onRowClick?.(r);
                          }
                        : undefined
                    }
                  >
                    {cols.map((c) => (
                      <td
                        key={c.key}
                        data-tag={c.tag ? c.key : undefined}
                        style={{ textAlign: align(c) }}
                        className={cx(c.muted && "is-muted", !!c.lead && "is-lead", colCls(c))}
                      >
                        {cell(c, r)}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          );
        })}
        {p.footer && (
          <tfoot>
            <tr>
              {cols.map((c) => {
                const v = p.footer?.[c.key];
                return (
                  <td key={c.key} style={{ textAlign: align(c) }} className={colCls(c)}>
                    {v == null ? null : c.amount && (typeof v === "number" || esMoney(v)) ? (
                      <Amount
                        {...importe(v)}
                        currency={c.currency}
                        sign={c.sign}
                        tone={sumTone(c)}
                        size="sm"
                        tabular
                      />
                    ) : esMoney(v) ? null : (
                      v
                    )}
                  </td>
                );
              })}
            </tr>
          </tfoot>
        )}
      </table>
    </ScrollArea>
  );
}
