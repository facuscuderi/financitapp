import { type KeyboardEvent, useLayoutEffect, useRef, useState } from "react";
import { cx } from "./util";

// Años a la izquierda y los doce meses a la derecha (DS: DatePicker y MonthPicker). Dos toques y estás en cualquier mes.
export const MES = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
];
export const MES_C = MES.map((m) => m.slice(0, 3));
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Meses desde el año 0: para comparar y sumar meses sin fechas. */
export const nroDeMes = (d: Date) => d.getFullYear() * 12 + d.getMonth();

export interface YearMonthsProps {
  /** El año a la vista. */
  year: number;
  onYear: (year: number) => void;
  yearMin: number;
  yearMax: number;
  /** El mes elegido. */
  value?: Date | null;
  /** Cuántos meses abarca lo elegido, desde `value`: los que siguen van con fondo suave. */
  span?: number;
  disabled?: (year: number, month: number) => boolean;
  onPick: (year: number, month: number) => void;
  /** Al montar, el foco va al mes elegido (el popover abre directo acá). */
  autoFocus?: boolean;
}

export function YearMonths({
  year,
  onYear,
  yearMin,
  yearMax,
  value,
  span = 1,
  disabled = () => false,
  onPick,
  autoFocus,
}: YearMonthsProps) {
  const years = useRef<HTMLDivElement>(null);
  const months = useRef<HTMLDivElement>(null);
  const today = new Date();
  const [foco, setFoco] = useState((value ?? today).getMonth());
  // el foco se mueve recién cuando el mes ya está dibujado (con flechas se puede cambiar de año)
  const mover = useRef(!!autoFocus);

  // al abrir, el año elegido queda centrado; después, solo se corre si quedó afuera
  const montado = useRef(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: la lista sigue al año
  useLayoutEffect(() => {
    const list = years.current;
    const el = list?.querySelector<HTMLElement>(".is-sel");
    if (!list || !el) return;
    const arriba = el.offsetTop - 24;
    const abajo = el.offsetTop + el.offsetHeight + 24 - list.clientHeight;
    if (!montado.current)
      list.scrollTop = el.offsetTop - list.clientHeight / 2 + el.offsetHeight / 2;
    else if (list.scrollTop > arriba) list.scrollTop = arriba;
    else if (list.scrollTop < abajo) list.scrollTop = abajo;
    montado.current = true;
  }, [year]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: el foco sigue al mes y al año
  useLayoutEffect(() => {
    if (!mover.current) return;
    mover.current = false;
    months.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus({ preventScroll: true });
  }, [year, foco]);

  function onYearsKey(e: KeyboardEvent) {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    onYear(Math.max(yearMin, Math.min(yearMax, year + (e.key === "ArrowDown" ? -1 : 1))));
    requestAnimationFrame(() =>
      years.current?.querySelector<HTMLElement>(".is-sel")?.focus({ preventScroll: true }),
    );
  }
  function onMonthsKey(e: KeyboardEvent) {
    const paso = {
      ArrowRight: 1,
      ArrowLeft: -1,
      ArrowDown: 3,
      ArrowUp: -3,
      PageDown: 12,
      PageUp: -12,
      Home: -foco,
      End: 11 - foco,
    }[e.key];
    if (paso === undefined) return;
    e.preventDefault();
    const n = year * 12 + foco + paso;
    const y = Math.floor(n / 12);
    const mo = n - y * 12;
    if (y < yearMin || y > yearMax || disabled(y, mo) || paso === 0) return;
    mover.current = true;
    setFoco(mo);
    onYear(y);
  }

  const lista: number[] = [];
  for (let y = yearMax; y >= yearMin; y--) lista.push(y);
  const desde = value ? nroDeMes(value) : null;
  // un solo mes entra en el orden del Tab; si justo está apagado, el primero que se pueda
  const conTab = disabled(year, foco) ? MES.findIndex((_, mo) => !disabled(year, mo)) : foco;

  return (
    <div className="fa-cal__picker">
      <div
        className="fa-cal__years"
        ref={years}
        role="listbox"
        tabIndex={-1}
        aria-label="Año"
        onKeyDown={onYearsKey}
      >
        {lista.map((y) => (
          <button
            key={y}
            type="button"
            role="option"
            aria-selected={y === year}
            tabIndex={y === year ? 0 : -1}
            className={cx(
              "fa-cal__year",
              y === year && "is-sel",
              y === today.getFullYear() && "is-now",
            )}
            onClick={() => onYear(y)}
          >
            {y}
          </button>
        ))}
      </div>
      {/* biome-ignore lint/a11y/useSemanticElements: grupo de meses */}
      <div
        className="fa-cal__months"
        ref={months}
        role="group"
        aria-label={`Mes de ${year}`}
        onKeyDown={onMonthsKey}
      >
        {MES_C.map((lbl, mo) => {
          const lejos = desde === null ? -1 : year * 12 + mo - desde;
          const now = today.getFullYear() === year && today.getMonth() === mo;
          return (
            <button
              key={lbl}
              type="button"
              disabled={disabled(year, mo)}
              tabIndex={mo === conTab ? 0 : -1}
              aria-label={`${cap(MES[mo] ?? "")} ${year}`}
              aria-current={now ? "date" : undefined}
              aria-pressed={lejos === 0}
              className={cx(
                "fa-cal__mon",
                lejos === 0 && "is-sel",
                lejos > 0 && lejos < span && "is-in",
                now && "is-now",
              )}
              onFocus={() => setFoco(mo)}
              onClick={() => onPick(year, mo)}
            >
              {cap(lbl)}
            </button>
          );
        })}
      </div>
    </div>
  );
}
