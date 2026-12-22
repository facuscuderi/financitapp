import { useEffect, useRef, useState } from "react";
import { Button } from "./Button";
import { Icon } from "./Icon";
import { Floating, useOutside } from "./Select";
import { cx } from "./util";
import { cap, MES, MES_C, nroDeMes, YearMonths } from "./YearMonths";

// Mes de una pantalla (DS: MonthPicker): una sola pieza con las flechas a los costados y el mes al medio, que abre
// los años y los meses del calendario.

const primero = (d: Date, n = 0) => new Date(d.getFullYear(), d.getMonth() + n, 1);

/** «Diciembre 2026»; si abarca varios, «Dic 2026 a abr 2027» o «Ene a may 2027». */
function texto(d: Date, span: number): string {
  if (span <= 1) return `${cap(MES[d.getMonth()] ?? "")} ${d.getFullYear()}`;
  const fin = primero(d, span - 1);
  const anio = fin.getFullYear() === d.getFullYear() ? "" : ` ${d.getFullYear()}`;
  return `${cap(MES_C[d.getMonth()] ?? "")}${anio} a ${MES_C[fin.getMonth()]} ${fin.getFullYear()}`;
}

export interface MonthPickerProps {
  /** Cualquier día del mes elegido. */
  value: Date;
  /** El primer día del mes que elegiste. */
  onChange: (d: Date) => void;
  /** Cuántos meses muestra la pantalla desde `value` (la vista de 5 meses). Las flechas corren siempre uno. */
  span?: number;
  /** Años para atrás y para adelante de la lista. */
  yearsBack?: number;
  yearsAhead?: number;
  "aria-label"?: string;
  className?: string;
}

export function MonthPicker({
  value,
  onChange,
  span = 1,
  yearsBack = 10,
  yearsAhead = 5,
  "aria-label": etiqueta = "Mes",
  className,
}: MonthPickerProps) {
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(value.getFullYear());
  const root = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  useOutside(root, () => setOpen(false), open, pop);

  const hoy = new Date();
  const esEste = nroDeMes(value) === nroDeMes(hoy);
  // con las flechas se llega a cualquier año: la lista siempre lo incluye
  const yearMin = Math.min(hoy.getFullYear() - yearsBack, value.getFullYear());
  const yearMax = Math.max(hoy.getFullYear() + yearsAhead, value.getFullYear());

  function cerrar() {
    setOpen(false);
    btn.current?.focus();
  }
  function elegir(d: Date) {
    onChange(primero(d));
    cerrar();
  }
  useEffect(() => {
    if (!open) return;
    function f(e: globalThis.KeyboardEvent) {
      if (e.key !== "Escape") return;
      setOpen(false);
      btn.current?.focus();
    }
    document.addEventListener("keydown", f);
    return () => document.removeEventListener("keydown", f);
  }, [open]);

  function flecha(n: 1 | -1) {
    const d = primero(value, n);
    return (
      <button
        type="button"
        className="fa-monthpick__step"
        aria-label={texto(d, span)}
        title={texto(d, span)}
        onClick={() => {
          setOpen(false);
          onChange(d);
        }}
      >
        <Icon name={n < 0 ? "alt-arrow-left" : "alt-arrow-right"} size={16} />
      </button>
    );
  }

  return (
    // biome-ignore lint/a11y/useSemanticElements: grupo de botones, no un formulario
    <div
      className={cx("fa-monthpick", span > 1 && "is-wide", open && "is-open", className)}
      ref={root}
      role="group"
      aria-label={etiqueta}
    >
      {flecha(-1)}
      <button
        ref={btn}
        type="button"
        className="fa-monthpick__btn"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          setYear(value.getFullYear());
          setOpen(!open);
        }}
      >
        <Icon name="calendar" size={16} />
        <span className="fa-monthpick__label" aria-live="polite">
          {texto(value, span)}
        </span>
        <Icon name="alt-arrow-down" size={14} className="fa-monthpick__chev" />
      </button>
      {flecha(1)}
      {open && (
        <Floating anchor={root} popRef={pop}>
          <div className="fa-pop fa-cal" role="dialog" aria-label="Elegir mes">
            <div className="fa-cal__month">
              <div className="fa-cal__head">
                <span className="fa-cal__year-now" aria-live="polite">
                  {year}
                </span>
                <div className="fa-cal__nav">
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={esEste && year === hoy.getFullYear()}
                    onClick={() => elegir(hoy)}
                  >
                    Este mes
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    iconOnly
                    icon="alt-arrow-left"
                    aria-label="Año anterior"
                    disabled={year <= yearMin}
                    onClick={() => setYear(year - 1)}
                  />
                  <Button
                    variant="ghost"
                    size="sm"
                    iconOnly
                    icon="alt-arrow-right"
                    aria-label="Año siguiente"
                    disabled={year >= yearMax}
                    onClick={() => setYear(year + 1)}
                  />
                </div>
              </div>
              <YearMonths
                year={year}
                onYear={setYear}
                yearMin={yearMin}
                yearMax={yearMax}
                value={value}
                span={span}
                onPick={(y, mo) => elegir(new Date(y, mo, 1))}
                autoFocus
              />
            </div>
          </div>
        </Floating>
      )}
    </div>
  );
}
