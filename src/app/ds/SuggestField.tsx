import { type KeyboardEvent, useId, useRef, useState } from "react";
import { describedBy, Field, type TextFieldProps } from "./Field";
import { ScrollArea } from "./ScrollArea";
import { Floating, useOutside } from "./Select";
import { cx } from "./util";

export interface SuggestFieldProps
  extends Pick<
    TextFieldProps,
    "label" | "hint" | "error" | "placeholder" | "id" | "className" | "style"
  > {
  value: string;
  onChange: (value: string) => void;
  /** Lo que se ofrece para lo escrito, ya filtrado y en orden. Vacío: no hay lista. */
  suggestions: readonly string[];
}

/**
 * Texto libre que sugiere mientras escribís. La lista aparece recién al escribir (no al entrar al campo) con la primera
 * marcada: Enter la elige, las flechas se mueven y Escape la cierra. Con Tab o si seguís de largo queda lo que escribiste.
 */
export function SuggestField(p: SuggestFieldProps) {
  const autoId = useId();
  const id = p.id || autoId;
  const caja = useRef<HTMLDivElement>(null);
  const pop = useRef<HTMLDivElement | null>(null);
  const [escribiendo, setEscribiendo] = useState(false);
  const [act, setAct] = useState(0);
  const items = p.suggestions;
  const open = escribiendo && items.length > 0;
  const cerrar = () => setEscribiendo(false);
  useOutside(caja, cerrar, open, pop);

  function elegir(s: string | undefined) {
    if (s === undefined) return;
    p.onChange(s);
    cerrar();
  }
  function onKey(e: KeyboardEvent) {
    // con un acento o un teclado que compone, Enter termina la palabra
    if (!open || e.nativeEvent.isComposing) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setAct(Math.min(items.length - 1, act + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setAct(Math.max(0, act - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      elegir(items[act]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      cerrar();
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
      <div className="fa-input fa-input--md" ref={caja}>
        <input
          id={id}
          className="fa-input__el"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={open ? `${id}-list` : undefined}
          aria-activedescendant={open ? `${id}-o${act}` : undefined}
          aria-invalid={p.error ? true : undefined}
          aria-describedby={describedBy(p, id)}
          autoComplete="off"
          placeholder={p.placeholder}
          value={p.value}
          onChange={(e) => {
            p.onChange(e.target.value);
            setAct(0);
            setEscribiendo(true);
          }}
          onKeyDown={onKey}
          onBlur={cerrar}
        />
      </div>
      {open && (
        <Floating anchor={caja} popRef={pop} match>
          <ScrollArea
            className="fa-pop fa-select__list"
            viewportAs="ul"
            viewportClassName="fa-select__ul"
            viewportProps={{
              id: `${id}-list`,
              role: "listbox",
              "aria-label": "Sugerencias",
              // tocar la lista no le saca el foco al campo (ni cierra el teclado del teléfono)
              onMouseDown: (e) => e.preventDefault(),
            }}
          >
            {items.map((s, i) => (
              // biome-ignore lint/a11y: listbox con aria-activedescendant; el teclado lo maneja el campo
              <li
                key={s}
                id={`${id}-o${i}`}
                // biome-ignore lint/a11y/noNoninteractiveElementToInteractiveRole: opción de un listbox (patrón ARIA)
                role="option"
                aria-selected={i === act}
                className={cx("fa-option", i === act && "is-active")}
                onPointerEnter={() => setAct(i)}
                onClick={() => elegir(s)}
              >
                <span className="fa-option__label">{s}</span>
              </li>
            ))}
          </ScrollArea>
        </Floating>
      )}
    </Field>
  );
}
