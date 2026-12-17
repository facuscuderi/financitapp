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
import { groupInt, MINUS, parseAmount, splitNumber } from "./format";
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
  size?: "md" | "lg";
}

export function TextField({
  label,
  hint,
  error,
  icon,
  suffix,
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
      </div>
    </Field>
  );
}

function formatTyping(raw: string, allowNeg?: boolean): string {
  const neg = !!allowNeg && /^\s*[-−]/.test(raw);
  const s = raw.replace(/[^0-9,]/g, "");
  const ci = s.indexOf(",");
  let intPart = ci >= 0 ? s.slice(0, ci) : s;
  const decPart =
    ci >= 0
      ? s
          .slice(ci + 1)
          .replace(/,/g, "")
          .slice(0, 2)
      : null;
  intPart = intPart.replace(/^0+(?=\d)/, "");
  if (intPart === "" && decPart !== null) intPart = "0";
  return (neg ? MINUS : "") + groupInt(intPart) + (decPart !== null ? `,${decPart}` : "");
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
 * el cursor y la selección, así los centavos van más chicos como en Amount.
 */
export function AmountInput(p: AmountInputProps) {
  const autoId = useId();
  const id = p.id || autoId;
  const [text, setText] = useState(() => textFor(p.defaultValue));
  const ref = useRef<HTMLInputElement>(null);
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
  // biome-ignore lint/correctness/useExhaustiveDependencies: readSel solo lee el input
  useEffect(() => {
    if (!focused) return;
    document.addEventListener("selectionchange", readSel);
    return () => document.removeEventListener("selectionchange", readSel);
  }, [focused]);

  function emit(t: string) {
    p.onChange?.(t === "" || t === MINUS ? null : parseAmount(t));
  }
  function onChange(e: ChangeEvent<HTMLInputElement>) {
    const raw = e.target.value;
    const pos = e.target.selectionStart ?? raw.length;
    const sig = raw.slice(0, pos).replace(/[^0-9,]/g, "").length;
    const t = formatTyping(raw, p.allowNegative);
    let i = t.charAt(0) === MINUS ? 1 : 0;
    let seen = 0;
    while (i < t.length && seen < sig) {
      if (/[0-9,]/.test(t.charAt(i))) seen++;
      i++;
    }
    caret.current = i;
    setText(t);
    emit(t);
  }
  function onBlur() {
    if (!text || text === MINUS) return;
    const n = parseAmount(text);
    if (n != null) setText(textFor(n));
  }

  const ci = text.indexOf(",");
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
    for (let k = 0; k <= text.length; k++) {
      if (k === a && caretEl) mirror.push(caretEl);
      if (k === text.length) break;
      const ch = text.charAt(k);
      mirror.push(
        <span
          key={k}
          className={
            cx(
              ci >= 0 && k >= ci && "fa-cents",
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
          <span className="fa-amountinput__mirror" aria-hidden="true">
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
              onBlur();
            }}
            aria-invalid={p.error ? true : undefined}
            aria-describedby={describedBy(p, id)}
          />
        </span>
      </div>
    </Field>
  );
}
