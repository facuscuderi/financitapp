import {
  type ChangeEvent,
  type CSSProperties,
  type InputHTMLAttributes,
  type ReactNode,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { cursorEn, esCuenta, esOperador, formatear, OPERADORES, resolver } from "./cuenta";
import { MINUS, parseAmount, splitNumber } from "./format";
import { Icon, type IconName } from "./Icon";
import { cx } from "./util";

interface FieldProps {
  id: string;
  label?: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}

/** Label arriba, el control y una línea de ayuda o de error abajo. */
export function Field({ id, label, hint, error, className, style, children }: FieldProps) {
  return (
    <div className={cx("fa-field", !!error && "is-error", className)} style={style}>
      {label && (
        <label className="fa-field__label" htmlFor={id}>
          {label}
        </label>
      )}
      {children}
      {(error || hint) && (
        <div className="fa-field__hint" id={`${id}-hint`}>
          {error || hint}
        </div>
      )}
    </div>
  );
}

export function describedBy(p: { hint?: ReactNode; error?: ReactNode }, id: string) {
  return p.error || p.hint ? `${id}-hint` : undefined;
}

export interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "size"> {
  label?: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  icon?: IconName;
  suffix?: ReactNode;
  /** Algo que flota debajo del campo. */
  tools?: ReactNode;
  size?: "md" | "lg";
}

export function TextField({
  label,
  hint,
  error,
  icon,
  suffix,
  tools,
  size = "md",
  className,
  style,
  id: idProp,
  ...rest
}: TextFieldProps) {
  const autoId = useId();
  const id = idProp || autoId;
  return (
    <Field id={id} label={label} hint={hint} error={error} className={className} style={style}>
      <div className={cx("fa-input", `fa-input--${size}`)}>
        {icon && <Icon name={icon} size={18} className="fa-input__icon" />}
        <input
          id={id}
          className="fa-input__el"
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy({ hint, error }, id)}
          {...rest}
        />
        {suffix && <span className="fa-input__suffix">{suffix}</span>}
        {tools}
      </div>
    </Field>
  );
}

/** Los operadores a mano mientras escribís con el teclado numérico del teléfono, que no los trae. */
function Operadores({ onSigno, onIgual }: { onSigno: (s: string) => void; onIgual: () => void }) {
  // sin esto el toque saca el foco del campo y se cierra el teclado
  const quieto = (e: { preventDefault: () => void }) => e.preventDefault();
  const boton = (signo: string, nombre: string, onClick: () => void) => (
    <button
      key={signo}
      type="button"
      tabIndex={-1}
      aria-label={nombre}
      onPointerDown={quieto}
      onMouseDown={quieto}
      onClick={onClick}
    >
      {signo}
    </button>
  );
  return (
    <div className="fa-operadores">
      {OPERADORES.map((o) => boton(o.signo, o.nombre, () => onSigno(o.signo)))}
      {boton("=", "Calcular", onIgual)}
    </div>
  );
}

export interface NumberFieldProps
  extends Omit<TextFieldProps, "value" | "defaultValue" | "onChange" | "type"> {
  value: string;
  /** Lo escrito o, si es una cuenta, lo que da hasta ahora (vacío si no da). */
  onChange: (value: string) => void;
  /** Con cuántos decimales queda el resultado de una cuenta. */
  decimals?: number;
}

/**
 * Un número que no es plata (una cantidad, una tasa, un día). También es calculadora: «0,5x3» queda en «1,5» al salir
 * del campo, con Enter o con «=».
 */
export function NumberField({ value, onChange, decimals = 8, ...rest }: NumberFieldProps) {
  const autoId = useId();
  const id = rest.id || autoId;
  // la cuenta mientras se escribe; afuera ya viaja el resultado
  const [cuenta, setCuenta] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  const caret = useRef<number | null>(null);
  const input = () => document.getElementById(id) as HTMLInputElement | null;
  useLayoutEffect(() => {
    if (caret.current == null) return;
    input()?.setSelectionRange(caret.current, caret.current);
    caret.current = null;
  });

  /** Lo que da una cuenta; estos números nunca son negativos, así que si da menos de cero no vale. */
  function darDe(t: string): string | null {
    const r = resolver(t, decimals);
    return r === null || r.startsWith("-") ? null : r.replace(".", ",");
  }
  function escribir(raw: string) {
    const t = raw.replace(/=/g, "");
    if (!esCuenta(t)) {
      setCuenta(null);
      onChange(t);
      return;
    }
    const r = darDe(t);
    setCuenta(raw !== t && r !== null ? null : t);
    onChange(r ?? "");
  }
  function cerrar() {
    if (cuenta !== null && darDe(cuenta) !== null) setCuenta(null);
  }

  return (
    <TextField
      inputMode={decimals ? "decimal" : "numeric"}
      autoComplete="off"
      {...rest}
      id={id}
      value={cuenta ?? value}
      onChange={(e) => escribir(e.target.value)}
      onKeyDown={(e) => {
        if (cuenta !== null && e.key === "Enter") {
          e.preventDefault();
          cerrar();
        }
      }}
      onFocus={() => setFocused(true)}
      onBlur={() => {
        setFocused(false);
        cerrar();
      }}
      tools={
        focused && (
          <Operadores
            onIgual={cerrar}
            onSigno={(o) => {
              const el = input();
              const t = cuenta ?? value;
              const a = el?.selectionStart ?? t.length;
              caret.current = a + 1;
              escribir(t.slice(0, a) + o + t.slice(el?.selectionEnd ?? a));
            }}
          />
        )
      }
    />
  );
}

function textFor(value: number | null | undefined): string {
  if (value == null) return "";
  const p = splitNumber(Number(value), 2);
  return `${p.neg ? MINUS : ""}${p.int},${p.dec}`;
}

export interface AmountInputProps {
  label?: ReactNode;
  defaultValue?: number;
  onChange?: (value: number | null) => void;
  currency?: string;
  size?: "lg" | "md";
  allowNegative?: boolean;
  placeholder?: string;
  hint?: ReactNode;
  error?: ReactNode;
  name?: string;
  id?: string;
  className?: string;
  style?: CSSProperties;
}

/**
 * Importe que se formatea mientras escribís. El texto del input es invisible y un espejo dibuja los números,
 * el cursor y la selección, así los centavos van más chicos como en Amount. También es calculadora: «2000x3» avisa 6000
 * mientras escribís y queda en «6.000,00» al salir del campo, con Enter o con «=».
 */
export function AmountInput(p: AmountInputProps) {
  const autoId = useId();
  const id = p.id || autoId;
  const [text, setText] = useState(() => textFor(p.defaultValue));
  const ref = useRef<HTMLInputElement>(null);
  const espejo = useRef<HTMLSpanElement>(null);
  const caret = useRef<number | null>(null);
  const [focused, setFocused] = useState(false);
  const [sel, setSel] = useState<[number, number]>([0, 0]);

  function readSel() {
    const el = ref.current;
    if (!el || el.selectionStart == null || el.selectionEnd == null) return;
    const a = el.selectionStart;
    const b = el.selectionEnd;
    setSel((s) => (s[0] === a && s[1] === b ? s : [a, b]));
  }
  useLayoutEffect(() => {
    if (caret.current != null && ref.current && document.activeElement === ref.current) {
      const c = caret.current;
      ref.current.setSelectionRange(c, c);
      setSel([c, c]);
      caret.current = null;
    }
  });
  // una cuenta larga no entra: el espejo se corre para que se vea el cursor
  useLayoutEffect(() => {
    const el = espejo.current;
    if (!el?.parentElement) return;
    const x = el.querySelector<HTMLElement>(".fa-amountinput__caret")?.offsetLeft ?? 0;
    const sobra = x + 2 - el.parentElement.clientWidth;
    el.style.transform = sobra > 0 ? `translateX(${-sobra}px)` : "";
  });
  // biome-ignore lint/correctness/useExhaustiveDependencies: readSel solo lee el input
  useEffect(() => {
    if (!focused) return;
    document.addEventListener("selectionchange", readSel);
    return () => document.removeEventListener("selectionchange", readSel);
  }, [focused]);

  /** Lo que vale lo escrito. Una cuenta que da negativo donde no va no vale nada, como una que divide por cero. */
  function valorDe(t: string): number | null {
    if (t === "" || t === MINUS) return null;
    if (!esCuenta(t)) return parseAmount(t);
    const r = resolver(t, 2);
    return r === null || (r.startsWith("-") && !p.allowNegative) ? null : Number.parseFloat(r);
  }
  function escribir(raw: string, pos: number) {
    const t = formatear(raw, p.allowNegative);
    const n = valorDe(t);
    const listo = raw.includes("=") && esCuenta(t) && n !== null ? textFor(n) : null;
    caret.current = listo?.length ?? cursorEn(raw, pos, p.allowNegative);
    setText(listo ?? t);
    p.onChange?.(n);
  }
  function onChange(e: ChangeEvent<HTMLInputElement>) {
    escribir(e.target.value, e.target.selectionStart ?? e.target.value.length);
  }
  /** Deja el número con sus centavos, o el resultado de la cuenta. */
  function cerrar() {
    const n = valorDe(text);
    if (n === null) return;
    const t = textFor(n);
    if (document.activeElement === ref.current) caret.current = t.length;
    setText(t);
  }

  const a = Math.min(sel[0], sel[1]);
  const b = Math.max(sel[0], sel[1]);
  const caretEl =
    focused && a === b ? (
      <span key={`caret-${text}${a}`} className="fa-amountinput__caret" />
    ) : null;
  const mirror: ReactNode[] = [];
  if (text === "") {
    mirror.push(
      caretEl,
      <span key="ph" className="fa-amountinput__ph">
        {p.placeholder || "0,00"}
      </span>,
    );
  } else {
    let centavos = false;
    for (let k = 0; k <= text.length; k++) {
      if (k === a && caretEl) mirror.push(caretEl);
      if (k === text.length) break;
      const ch = text.charAt(k);
      const signo = k > 0 && esOperador(ch);
      centavos = !signo && (centavos || ch === ",");
      mirror.push(
        <span
          key={k}
          className={
            cx(
              centavos && "fa-cents",
              signo && "fa-amountinput__signo",
              ch === "." && "fa-sep",
              focused && k >= a && k < b && "is-sel",
            ) || undefined
          }
        >
          {ch}
        </span>,
      );
    }
  }

  return (
    <Field
      id={id}
      label={p.label}
      hint={p.hint}
      error={p.error}
      className={p.className}
      style={p.style}
    >
      <div
        className={cx("fa-amountinput", `fa-amountinput--${p.size || "lg"}`)}
        onPointerDown={(e) => {
          if (e.target !== ref.current) {
            e.preventDefault();
            ref.current?.focus();
          }
        }}
      >
        <span className="fa-amountinput__cur">{p.currency || "$"}</span>
        <span className="fa-amountinput__box">
          <span ref={espejo} className="fa-amountinput__mirror" aria-hidden="true">
            {mirror}
          </span>
          <input
            id={id}
            ref={ref}
            className="fa-amountinput__el"
            inputMode="decimal"
            autoComplete="off"
            value={text}
            onChange={onChange}
            name={p.name}
            onSelect={readSel}
            onKeyUp={readSel}
            onFocus={() => {
              setFocused(true);
              window.setTimeout(readSel, 0);
            }}
            onBlur={() => {
              setFocused(false);
              cerrar();
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && esCuenta(text)) {
                e.preventDefault();
                cerrar();
              }
            }}
            aria-invalid={p.error ? true : undefined}
            aria-describedby={describedBy(p, id)}
          />
        </span>
        {focused && (
          <Operadores
            onIgual={cerrar}
            onSigno={(o) => {
              const i = ref.current?.selectionStart ?? text.length;
              const f = ref.current?.selectionEnd ?? i;
              escribir(text.slice(0, i) + o + text.slice(f), i + 1);
            }}
          />
        )}
      </div>
    </Field>
  );
}
