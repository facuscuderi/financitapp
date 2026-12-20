import {
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Button } from "./Button";
import { describedBy, Field } from "./Field";
import { Icon } from "./Icon";
import { Floating, useOutside } from "./Select";
import { cx, reducedMotion } from "./util";

// Calendario y hora a medida (DS: DatePicker). Atajos a la izquierda, mes con vista de años y meses, y ruedas de hora.
const MES = [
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
const MES_C = MES.map((m) => m.slice(0, 3));
const DIA_C = ["lu", "ma", "mi", "ju", "vi", "sá", "do"];
const DIA = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

const day0 = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const sameDay = (a: Date | null | undefined, b: Date | null | undefined) =>
  !!a &&
  !!b &&
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();
const addDays = (d: Date, n: number) =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, d.getHours(), d.getMinutes());
function addMonths(d: Date, n: number) {
  const last = new Date(d.getFullYear(), d.getMonth() + n + 1, 0).getDate();
  return new Date(d.getFullYear(), d.getMonth() + n, Math.min(d.getDate(), last));
}
const pad2 = (n: number) => (n < 10 ? "0" : "") + n;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
function fmtShort(d: Date, time: boolean) {
  const s = `${d.getDate()} ${MES_C[d.getMonth()]} ${d.getFullYear()}`;
  return time ? `${s}, ${pad2(d.getHours())}:${pad2(d.getMinutes())}` : s;
}
function fmtLong(d: Date, time?: boolean) {
  const s = `${cap(DIA[d.getDay()] ?? "")} ${d.getDate()} de ${MES[d.getMonth()]}`;
  return time ? `${s}, ${pad2(d.getHours())}:${pad2(d.getMinutes())}` : s;
}
function monthDays(y: number, m: number) {
  const off = (new Date(y, m, 1).getDay() + 6) % 7;
  return Array.from({ length: 42 }, (_, i) => new Date(y, m, 1 - off + i));
}

// Rueda de hora: snap al centro, se arrastra, se toca o va con flechas.
const WH = 32;
function Wheel(p: {
  id: string;
  label: string;
  values: number[];
  value: number;
  onChange: (v: number) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const timer = useRef(0);
  const busy = useRef(false);
  const mounted = useRef(false);
  const idx = Math.max(0, p.values.indexOf(p.value));
  const [live, setLive] = useState(idx);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || busy.current) return;
    if (!mounted.current || reducedMotion()) el.scrollTop = idx * WH;
    else el.scrollTo({ top: idx * WH, behavior: "smooth" });
    mounted.current = true;
    setLive(idx);
  }, [idx]);
  useEffect(() => () => clearTimeout(timer.current), []);
  function onScroll() {
    const el = ref.current;
    if (!el) return;
    const i = Math.max(0, Math.min(p.values.length - 1, Math.round(el.scrollTop / WH)));
    setLive(i);
    busy.current = true;
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      busy.current = false;
      const v = p.values[i];
      if (v !== undefined && v !== p.value) p.onChange(v);
    }, 110);
  }
  function onKey(e: KeyboardEvent) {
    const k = e.key;
    let j: number | null =
      k === "ArrowDown"
        ? idx + 1
        : k === "ArrowUp"
          ? idx - 1
          : k === "Home"
            ? 0
            : k === "End"
              ? p.values.length - 1
              : null;
    if (j == null) return;
    e.preventDefault();
    j = Math.max(0, Math.min(p.values.length - 1, j));
    const v = p.values[j];
    if (v !== undefined && v !== p.value) p.onChange(v);
  }
  return (
    <div className="fa-wheel">
      <div className="fa-wheel__band" aria-hidden="true" />
      <div
        ref={ref}
        className="fa-wheel__list"
        role="listbox"
        tabIndex={0}
        aria-label={p.label}
        aria-activedescendant={`${p.id}-${idx}`}
        onScroll={onScroll}
        onKeyDown={onKey}
      >
        {p.values.map((v, i) => {
          const d = Math.abs(i - live);
          return (
            // biome-ignore lint/a11y/useFocusableInteractive lint/a11y/useKeyWithClickEvents: el teclado va por la lista (flechas y activedescendant)
            <div
              key={v}
              id={`${p.id}-${i}`}
              role="option"
              aria-selected={i === idx}
              className={cx("fa-wheel__item", d === 0 && "is-on", d === 1 && "is-near")}
              onClick={() =>
                ref.current?.scrollTo({
                  top: i * WH,
                  behavior: reducedMotion() ? "auto" : "smooth",
                })
              }
            >
              {pad2(v)}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export interface DatePickerProps {
  label?: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  id?: string;
  value?: Date | null;
  defaultValue?: Date | null;
  onChange?: (d: Date) => void;
  /** Con hora: ruedas de hora y minutos y botón «Listo». */
  time?: boolean;
  minuteStep?: number;
  min?: Date;
  max?: Date;
  placeholder?: string;
  /** Atajos a la izquierda; `false` para sacarlos. */
  shortcuts?: { label: string; date: Date }[] | false;
  align?: "left" | "right";
  defaultOpen?: boolean;
  className?: string;
  style?: CSSProperties;
}

export function DatePicker(p: DatePickerProps) {
  const autoId = useId();
  const id = p.id || autoId;
  const time = !!p.time;
  const step = p.minuteStep || 5;
  const [inner, setInner] = useState<Date | null>(p.defaultValue ?? null);
  const value = p.value !== undefined ? p.value : inner;
  const [open, setOpen] = useState(!!p.defaultOpen);
  const today = day0(new Date());
  const [focus, setFocus] = useState(() => day0(value || today));
  const [view, setView] = useState(() => {
    const b = value || today;
    return new Date(b.getFullYear(), b.getMonth(), 1);
  });
  const [dir, setDir] = useState(0);
  const [mode, setMode] = useState<"days" | "months">("days");
  const root = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const kbd = useRef(false);
  const yearsRef = useRef<HTMLDivElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  useOutside(root, () => setOpen(false), open, pop);

  function emit(d: Date) {
    setInner(d);
    p.onChange?.(d);
  }
  const blocked = (d: Date) =>
    (!!p.min && day0(d) < day0(p.min)) || (!!p.max && day0(d) > day0(p.max));
  function show(d: Date) {
    const m = new Date(d.getFullYear(), d.getMonth(), 1);
    if (m.getTime() !== view.getTime()) {
      setDir(m > view ? 1 : -1);
      setView(m);
    }
  }
  function pick(d: Date, close: boolean) {
    if (blocked(d)) return;
    const base = value || new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12, 0);
    const next = new Date(
      d.getFullYear(),
      d.getMonth(),
      d.getDate(),
      time ? base.getHours() : 0,
      time ? base.getMinutes() : 0,
    );
    emit(next);
    setFocus(day0(next));
    show(next);
    if (close && !time) {
      setOpen(false);
      btn.current?.focus();
    }
  }
  function setTime(hh: number, mm: number) {
    const b = value || today;
    emit(new Date(b.getFullYear(), b.getMonth(), b.getDate(), hh, mm));
  }
  function toggle() {
    if (open) {
      setOpen(false);
      return;
    }
    const b = day0(value || today);
    setFocus(b);
    setDir(0);
    setMode("days");
    setView(new Date(b.getFullYear(), b.getMonth(), 1));
    setOpen(true);
  }
  useEffect(() => {
    if (!open) return;
    function f(e: globalThis.KeyboardEvent) {
      if (e.key !== "Escape") return;
      if (mode === "months") {
        setMode("days");
        return;
      }
      setOpen(false);
      btn.current?.focus();
    }
    document.addEventListener("keydown", f);
    return () => document.removeEventListener("keydown", f);
  }, [open, mode]);
  // al abrir la vista de años, el año elegido queda centrado
  useLayoutEffect(() => {
    const list = yearsRef.current;
    if (mode !== "months" || !list) return;
    const el =
      list.querySelector<HTMLElement>(".is-sel") || list.querySelector<HTMLElement>(".is-now");
    if (el) list.scrollTop = el.offsetTop - list.clientHeight / 2 + el.offsetHeight / 2;
  }, [mode]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: el foco sigue al día enfocado y al mes visible
  useLayoutEffect(() => {
    if (!open || !grid.current) return;
    if (kbd.current || !grid.current.contains(document.activeElement)) {
      const el = grid.current.querySelector<HTMLElement>('[tabindex="0"]');
      if (
        el &&
        (kbd.current ||
          document.activeElement === btn.current ||
          document.activeElement === document.body)
      )
        el.focus({ preventScroll: true });
    }
    kbd.current = false;
  }, [open, focus, view]);
  function onGridKey(e: KeyboardEvent) {
    const k = e.key;
    let n: Date | null = null;
    if (k === "ArrowRight") n = addDays(focus, 1);
    else if (k === "ArrowLeft") n = addDays(focus, -1);
    else if (k === "ArrowDown") n = addDays(focus, 7);
    else if (k === "ArrowUp") n = addDays(focus, -7);
    else if (k === "PageDown") n = addMonths(focus, 1);
    else if (k === "PageUp") n = addMonths(focus, -1);
    else if (k === "Home") n = addDays(focus, -((focus.getDay() + 6) % 7));
    else if (k === "End") n = addDays(focus, 6 - ((focus.getDay() + 6) % 7));
    else if (k === "Enter" || k === " ") {
      e.preventDefault();
      pick(focus, true);
      return;
    }
    if (!n) return;
    e.preventDefault();
    kbd.current = true;
    setFocus(n);
    show(n);
  }
  const y = view.getFullYear();
  const m = view.getMonth();
  const days = monthDays(y, m);
  const yMin = p.min ? p.min.getFullYear() : today.getFullYear() - 60;
  const yMax = p.max ? p.max.getFullYear() : today.getFullYear() + 10;
  const YEARS: number[] = [];
  for (let yy = yMax; yy >= yMin; yy--) YEARS.push(yy);
  const monthOff = (yr: number, mo: number) =>
    (!!p.min && new Date(yr, mo + 1, 0) < day0(p.min)) ||
    (!!p.max && new Date(yr, mo, 1) > day0(p.max));
  function goMonth(yr: number, mo: number) {
    const d = new Date(yr, mo, Math.min(focus.getDate(), new Date(yr, mo + 1, 0).getDate()));
    setDir(0);
    setView(new Date(yr, mo, 1));
    setFocus(d);
    setMode("days");
    kbd.current = true;
  }
  function stepYear(n: number) {
    const ny = Math.max(yMin, Math.min(yMax, y + n));
    setView(new Date(ny, m, 1));
  }
  function onYearsKey(e: KeyboardEvent) {
    const k = e.key;
    if (k !== "ArrowDown" && k !== "ArrowUp") return;
    e.preventDefault();
    stepYear(k === "ArrowDown" ? -1 : 1);
    const list = yearsRef.current;
    requestAnimationFrame(() => {
      const el = list?.querySelector<HTMLElement>(".is-sel");
      if (el) {
        el.focus({ preventScroll: true });
        el.scrollIntoView({ block: "nearest" });
      }
    });
  }
  const hh = value ? value.getHours() : 12;
  const mm = value ? (Math.round(value.getMinutes() / step) * step) % 60 : 0;
  const HOURS = Array.from({ length: 24 }, (_, i) => i);
  const MINS: number[] = [];
  for (let j = 0; j < 60; j += step) MINS.push(j);
  const quick =
    p.shortcuts === false
      ? []
      : p.shortcuts || [
          { label: "Hoy", date: today },
          { label: "Ayer", date: addDays(today, -1) },
          { label: "Hace una semana", date: addDays(today, -7) },
          { label: "Principio de mes", date: new Date(today.getFullYear(), today.getMonth(), 1) },
        ];
  const cerrar = () => {
    setOpen(false);
    btn.current?.focus();
  };

  return (
    <Field
      id={id}
      label={p.label}
      hint={p.hint}
      error={p.error}
      className={p.className}
      style={p.style}
    >
      <div className="fa-select fa-datepicker" ref={root}>
        <button
          id={id}
          ref={btn}
          type="button"
          className={cx("fa-select__trigger", open && "is-open")}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-describedby={describedBy(p, id)}
          onClick={toggle}
          onKeyDown={(e) => {
            if (!open && e.key === "ArrowDown") {
              e.preventDefault();
              kbd.current = true;
              toggle();
            }
          }}
        >
          <Icon name={time ? "clock-circle" : "calendar"} size={18} />
          <span className={cx("fa-select__value", !value && "is-placeholder")}>
            {value ? fmtShort(value, time) : p.placeholder || "Elegí una fecha"}
          </span>
          <Icon name="alt-arrow-down" size={16} className="fa-select__chev" />
        </button>
        {open && (
          <Floating anchor={btn} popRef={pop} align={p.align}>
            <div
              className={cx(
                "fa-pop",
                "fa-cal",
                time && "has-time",
                p.align === "right" && "is-right",
              )}
              role="dialog"
              aria-label={typeof p.label === "string" ? p.label : "Elegir fecha"}
            >
              <div className="fa-cal__main">
                {quick.length > 0 && (
                  <div className="fa-cal__rail">
                    {quick.map((q) => (
                      <button
                        key={q.label}
                        type="button"
                        disabled={blocked(q.date)}
                        className={cx("fa-cal__quick", sameDay(q.date, value) && "is-on")}
                        onClick={() => pick(q.date, true)}
                      >
                        <span>{q.label}</span>
                        <span className="fa-cal__quickdate">
                          {pad2(q.date.getDate())}/{pad2(q.date.getMonth() + 1)}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
                <div className="fa-cal__month">
                  <div className="fa-cal__head">
                    <button
                      type="button"
                      className={cx("fa-cal__title", mode === "months" && "is-open")}
                      aria-live="polite"
                      aria-expanded={mode === "months"}
                      aria-label={`${mode === "months" ? "Volver a los días de " : "Elegir mes y año, ahora "}${MES[m]} ${y}`}
                      onClick={() => setMode(mode === "months" ? "days" : "months")}
                    >
                      {mode === "months" ? String(y) : cap(MES[m] ?? "")}
                      {mode === "days" && <span>{String(y)}</span>}
                      <Icon name="alt-arrow-down" size={14} />
                    </button>
                    {mode === "days" ? (
                      <div className="fa-cal__nav">
                        <Button
                          variant="ghost"
                          size="sm"
                          iconOnly
                          icon="alt-arrow-left"
                          aria-label="Mes anterior"
                          onClick={() => {
                            const d = addMonths(focus, -1);
                            setFocus(d);
                            show(d);
                          }}
                        />
                        <Button
                          variant="ghost"
                          size="sm"
                          iconOnly
                          icon="alt-arrow-right"
                          aria-label="Mes siguiente"
                          onClick={() => {
                            const d = addMonths(focus, 1);
                            setFocus(d);
                            show(d);
                          }}
                        />
                      </div>
                    ) : (
                      <div className="fa-cal__nav">
                        <Button
                          variant="ghost"
                          size="sm"
                          iconOnly
                          icon="alt-arrow-left"
                          aria-label="Año anterior"
                          disabled={y <= yMin}
                          onClick={() => stepYear(-1)}
                        />
                        <Button
                          variant="ghost"
                          size="sm"
                          iconOnly
                          icon="alt-arrow-right"
                          aria-label="Año siguiente"
                          disabled={y >= yMax}
                          onClick={() => stepYear(1)}
                        />
                      </div>
                    )}
                  </div>
                  {mode === "months" && (
                    <div className="fa-cal__picker">
                      <div
                        className="fa-cal__years"
                        ref={yearsRef}
                        role="listbox"
                        tabIndex={-1}
                        aria-label="Año"
                        onKeyDown={onYearsKey}
                      >
                        {YEARS.map((yr) => (
                          <button
                            key={yr}
                            type="button"
                            role="option"
                            aria-selected={yr === y}
                            tabIndex={yr === y ? 0 : -1}
                            className={cx(
                              "fa-cal__year",
                              yr === y && "is-sel",
                              yr === today.getFullYear() && "is-now",
                            )}
                            onClick={() => setView(new Date(yr, m, 1))}
                          >
                            {yr}
                          </button>
                        ))}
                      </div>
                      {/* biome-ignore lint/a11y/useSemanticElements: grupo de meses */}
                      <div className="fa-cal__months" role="group" aria-label={`Mes de ${y}`}>
                        {MES_C.map((lbl, mo) => {
                          const sel =
                            !!value && value.getFullYear() === y && value.getMonth() === mo;
                          const now = today.getFullYear() === y && today.getMonth() === mo;
                          return (
                            <button
                              key={lbl}
                              type="button"
                              disabled={monthOff(y, mo)}
                              aria-label={`${cap(MES[mo] ?? "")} ${y}`}
                              aria-current={now ? "date" : undefined}
                              className={cx("fa-cal__mon", sel && "is-sel", now && "is-now")}
                              onClick={() => goMonth(y, mo)}
                            >
                              {cap(lbl)}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                  {mode === "days" && (
                    <div className="fa-cal__dow" aria-hidden="true">
                      {DIA_C.map((d) => (
                        <span key={d}>{d}</span>
                      ))}
                    </div>
                  )}
                  {mode === "days" && (
                    // biome-ignore lint/a11y/useSemanticElements: grilla de días con teclado propio
                    <div
                      key={`${y}-${m}`}
                      ref={grid}
                      role="grid"
                      tabIndex={-1}
                      aria-label={`${cap(MES[m] ?? "")} ${y}`}
                      onKeyDown={onGridKey}
                      className={cx("fa-cal__grid", dir > 0 && "is-next", dir < 0 && "is-prev")}
                    >
                      {days.map((d) => {
                        const out = d.getMonth() !== m;
                        const sel = sameDay(d, value);
                        const now = sameDay(d, today);
                        const f = sameDay(d, focus);
                        return (
                          // biome-ignore lint/a11y/useSemanticElements: celda de la grilla
                          <button
                            key={d.getTime()}
                            type="button"
                            role="gridcell"
                            tabIndex={f ? 0 : -1}
                            disabled={blocked(d)}
                            aria-selected={sel}
                            aria-current={now ? "date" : undefined}
                            aria-label={`${fmtLong(d)} de ${d.getFullYear()}`}
                            className={cx(
                              "fa-cal__day",
                              out && "is-out",
                              sel && "is-sel",
                              now && "is-today",
                            )}
                            onClick={() => {
                              setFocus(d);
                              pick(d, true);
                            }}
                          >
                            {d.getDate()}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
                {time && (
                  <div className="fa-cal__time">
                    <div className="fa-cal__timehead">Hora</div>
                    <div className="fa-cal__wheels">
                      <Wheel
                        id={`${id}-h`}
                        label="Hora"
                        values={HOURS}
                        value={hh}
                        onChange={(v) => setTime(v, mm)}
                      />
                      <span className="fa-cal__colon" aria-hidden="true">
                        :
                      </span>
                      <Wheel
                        id={`${id}-m`}
                        label="Minutos"
                        values={MINS}
                        value={mm}
                        onChange={(v) => setTime(hh, v)}
                      />
                    </div>
                  </div>
                )}
              </div>
              {time && (
                <div className="fa-cal__foot">
                  <span className="fa-cal__summary">
                    {value ? fmtLong(value, true) : "Elegí un día"}
                  </span>
                  <Button variant="primary" size="sm" onClick={cerrar}>
                    Listo
                  </Button>
                </div>
              )}
            </div>
          </Floating>
        )}
      </div>
    </Field>
  );
}
