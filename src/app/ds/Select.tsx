import {
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { type BrandRef, brandOf } from "./Brand";
import { describedBy, Field } from "./Field";
import { Icon, type IconName } from "./Icon";
import { ScrollArea } from "./ScrollArea";
import { cx, plain } from "./util";

/** Cierra al tocar afuera de `ref` (y de `ref2`, la capa flotante). */
export function useOutside(
  ref: RefObject<HTMLElement | null>,
  onOut: () => void,
  active: boolean,
  ref2?: RefObject<HTMLElement | null>,
) {
  const cb = useRef(onOut);
  cb.current = onOut;
  useEffect(() => {
    if (!active) return;
    function f(e: PointerEvent) {
      const t = e.target as Node;
      if (ref.current?.contains(t)) return;
      if (ref2?.current?.contains(t)) return;
      cb.current();
    }
    document.addEventListener("pointerdown", f);
    return () => document.removeEventListener("pointerdown", f);
  }, [active, ref, ref2]);
}

interface FloatingProps {
  anchor: RefObject<HTMLElement | null>;
  popRef?: RefObject<HTMLDivElement | null>;
  /** Mismo ancho que el ancla. */
  match?: boolean;
  align?: "left" | "right";
  children: ReactNode;
}

/**
 * Capa flotante para listas: va en un portal con position fixed, así ningún contenedor con scroll la recorta.
 * Dentro de un panel va al panel (para que el foco no se escape del diálogo). Si abajo no entra, abre para arriba.
 */
export function Floating({ anchor, popRef, match, align, children }: FloatingProps) {
  const el = useRef<HTMLDivElement | null>(null);
  const host = anchor.current?.closest<HTMLElement>('[role="dialog"]') ?? document.body;
  // biome-ignore lint/correctness/useExhaustiveDependencies: se ubica una vez y sigue al scroll y al resize
  useLayoutEffect(() => {
    const node = el.current;
    const anc = anchor.current;
    if (!node || !anc) return;
    function place() {
      if (!node || !anc) return;
      const r = anc.getBoundingClientRect();
      const vw = window.innerWidth;
      // con el teclado del teléfono abierto, lo que se ve es más bajo que la ventana (y puede estar corrido)
      const vv = window.visualViewport;
      const arriba = vv?.offsetTop ?? 0;
      const vh = vv ? arriba + vv.height : window.innerHeight;
      const gap = 6;
      // la mitad de un par es angosta en un teléfono: la lista toma lo que necesita
      if (match)
        node.style.width = `${anc.closest(".fa-pair") ? Math.max(r.width, 208) : r.width}px`;
      const w = node.offsetWidth;
      const hh = node.offsetHeight;
      let left = align === "right" ? r.right - w : r.left;
      left = Math.max(8, Math.min(left, vw - w - 8));
      const up = hh > vh - r.bottom - gap - 8 && r.top - arriba > vh - r.bottom;
      const top = up
        ? Math.max(arriba + 8, r.top - gap - hh)
        : Math.max(arriba + 8, Math.min(r.bottom + gap, vh - hh - 8));
      node.style.left = `${Math.round(left)}px`;
      node.style.top = `${Math.round(top)}px`;
      // Dentro de un panel con transform (su animación de entrada), fixed se mide desde el panel y no desde
      // la ventana: se compensa lo que se corrió.
      const real = node.getBoundingClientRect();
      const dx = real.left - left;
      const dy = real.top - top;
      if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
        node.style.left = `${Math.round(left - dx)}px`;
        node.style.top = `${Math.round(top - dy)}px`;
      }
      node.classList.toggle("is-up", up);
    }
    place();
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    window.visualViewport?.addEventListener("resize", place);
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(place) : null;
    ro?.observe(node);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
      window.visualViewport?.removeEventListener("resize", place);
      ro?.disconnect();
    };
  }, []);
  const node = (
    <div
      ref={(n) => {
        el.current = n;
        if (popRef) popRef.current = n;
      }}
      className={cx("fa-float", align === "right" && "is-right")}
    >
      {children}
    </div>
  );
  return createPortal(node, host);
}

export interface SelectOption {
  value: string;
  label: string;
  icon?: IconName;
  /** Logo en vez de ícono. */
  brand?: BrandRef;
  hint?: string;
  /** Título del bloque: las opciones seguidas con el mismo group van juntas. */
  group?: string;
  /** Más texto para el buscador. */
  keywords?: string;
  /** Marcada y fija: no se puede sacar (lista con `values`). */
  locked?: boolean;
}

export interface SelectProps {
  label?: ReactNode;
  options: SelectOption[];
  value?: string;
  defaultValue?: string;
  /** Varias elegidas: `onChange` avisa cuál se tocó y la lista queda abierta. Va con `text`. */
  values?: readonly string[];
  /** Lo que dice el campo con varias elegidas («Mitad con Agustina»). */
  text?: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  hint?: ReactNode;
  error?: ReactNode;
  id?: string;
  defaultOpen?: boolean;
  /** No aplica ahora: se ve apagado y no abre. */
  disabled?: boolean;
  /** Última fila de la lista, separada: «Agregar medio de pago». */
  action?: { label: string; icon?: IconName; onClick: () => void };
  /** Campo de búsqueda arriba de la lista (el texto es el placeholder). */
  search?: boolean | string;
  /** Muestra el hint de la opción elegida también en el campo (el ticker). */
  showHint?: boolean;
  /**
   * Búsqueda propia: la lista no se filtra sola, la arma quien usa el Select con lo que se escribe (el buscador de
   * todo el mercado en Cargar operación).
   */
  onSearch?: (q: string) => void;
  className?: string;
  style?: CSSProperties;
}

export function Select(p: SelectProps) {
  const autoId = useId();
  const id = p.id || autoId;
  const all = p.options;
  const [inner, setInner] = useState<string | null>(p.defaultValue ?? null);
  const value = p.value !== undefined ? p.value : inner;
  const [open, setOpen] = useState(!!p.defaultOpen);
  const [q, setQ] = useState("");
  const qq = plain(q).trim();
  const opts =
    p.search && qq && !p.onSearch
      ? all.filter((o) => plain(`${o.label} ${o.hint || ""} ${o.keywords || ""}`).includes(qq))
      : all;
  const [act, setAct] = useState(() =>
    Math.max(
      0,
      all.findIndex((o) => o.value === value),
    ),
  );
  const root = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement | null>(null);
  const inp = useRef<HTMLInputElement>(null);
  useOutside(root, () => setOpen(false), open, pop);
  useEffect(() => {
    if (open && p.search) inp.current?.focus({ preventScroll: true });
  }, [open, p.search]);
  const elegida = (o: SelectOption) => (p.values ? p.values.includes(o.value) : o.value === value);
  const sel = all.find(elegida);

  function choose(o: SelectOption | undefined) {
    if (!o || o.locked) return;
    if (p.values) {
      p.onChange?.(o.value);
      return;
    }
    setInner(o.value);
    p.onChange?.(o.value);
    setOpen(false);
    btn.current?.focus();
  }
  function hacerAccion() {
    setOpen(false);
    p.action?.onClick();
  }
  function openList() {
    setQ("");
    p.onSearch?.("");
    setAct(Math.max(0, sel ? all.indexOf(sel) : 0));
    setOpen(true);
  }
  function onKey(e: KeyboardEvent) {
    if (!open) {
      if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openList();
      }
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      // la acción («Agregar persona») es la última fila
      setAct(Math.min(opts.length - (p.action ? 0 : 1), act + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setAct(Math.max(0, act - 1));
    } else if (e.key === "Enter" || (e.key === " " && !p.search)) {
      e.preventDefault();
      if (p.action && act === opts.length) hacerAccion();
      else choose(opts[act]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      btn.current?.focus();
    } else if (e.key === "Tab") setOpen(false);
  }

  const items: ReactNode[] = [];
  let lastGroup: string | undefined;
  opts.forEach((o, i) => {
    if (o.group && o.group !== lastGroup)
      items.push(
        <li key={`__g${o.group}`} role="presentation" className="fa-option-group">
          {o.group}
        </li>,
      );
    lastGroup = o.group;
    items.push(
      // biome-ignore lint/a11y: listbox con aria-activedescendant; el teclado lo maneja el botón o el buscador
      <li
        key={o.value}
        id={`${id}-o${i}`}
        // biome-ignore lint/a11y/noNoninteractiveElementToInteractiveRole: opción de un listbox (patrón ARIA)
        role="option"
        aria-selected={elegida(o)}
        aria-disabled={o.locked || undefined}
        className={cx(
          "fa-option",
          i === act && "is-active",
          elegida(o) && "is-sel",
          o.locked && "is-locked",
        )}
        onPointerEnter={() => setAct(i)}
        onClick={() => choose(o)}
      >
        {o.brand ? brandOf(o.brand, 18) : o.icon && <Icon name={o.icon} size={18} />}
        <span className="fa-option__label">{o.label}</span>
        {o.hint && <span className="fa-option__hint">{o.hint}</span>}
        <span className="fa-option__check">{elegida(o) && <Icon name="check" size={16} />}</span>
      </li>,
    );
  });
  if (p.search && !opts.length)
    items.push(
      <li key="__empty" role="presentation" className="fa-option-empty">
        Sin resultados para «{q.trim()}»
      </li>,
    );
  if (p.action) {
    const action = p.action;
    items.push(
      // biome-ignore lint/a11y: fila de la lista como las demás; el teclado lo maneja el botón o el buscador
      <li
        key="__action"
        id={`${id}-o${opts.length}`}
        // biome-ignore lint/a11y/noNoninteractiveElementToInteractiveRole: opción de un listbox (patrón ARIA)
        role="option"
        aria-selected={false}
        className={cx("fa-option fa-option--action", act === opts.length && "is-active")}
        onPointerEnter={() => setAct(opts.length)}
        onClick={hacerAccion}
      >
        <Icon name={action.icon || "add-circle"} size={18} />
        <span className="fa-option__label">{action.label}</span>
      </li>,
    );
  }
  const list = (
    <ScrollArea
      className={p.search ? "fa-select__scroll" : "fa-pop fa-select__list"}
      viewportAs="ul"
      viewportClassName="fa-select__ul"
      viewportProps={{
        id: `${id}-list`,
        role: "listbox",
        "aria-multiselectable": p.values ? true : undefined,
      }}
    >
      {items}
    </ScrollArea>
  );
  const searchLabel = typeof p.search === "string" ? p.search : "Buscar";

  return (
    <Field
      id={id}
      label={p.label}
      hint={p.hint}
      error={p.error}
      className={p.className}
      style={p.style}
    >
      <div className="fa-select" ref={root}>
        <button
          id={id}
          ref={btn}
          type="button"
          role="combobox"
          disabled={p.disabled}
          className={cx("fa-select__trigger", open && "is-open")}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={`${id}-list`}
          aria-activedescendant={open ? `${id}-o${act}` : undefined}
          aria-describedby={describedBy(p, id)}
          onClick={() => (open ? setOpen(false) : openList())}
          onKeyDown={onKey}
        >
          {sel?.brand ? brandOf(sel.brand, 18) : sel?.icon && <Icon name={sel.icon} size={18} />}
          <span className={cx("fa-select__value", !sel && "is-placeholder")}>
            {p.text ?? (sel ? sel.label : p.placeholder || "Elegí una opción")}
          </span>
          {sel?.hint && p.showHint && <span className="fa-select__hint">{sel.hint}</span>}
          <Icon name="alt-arrow-down" size={16} className="fa-select__chev" />
        </button>
        {open && (
          <Floating anchor={btn} popRef={pop} match align={p.values ? "right" : undefined}>
            {p.search ? (
              <div className="fa-pop fa-select__pop">
                <div className="fa-select__search">
                  <Icon name="magnifer" size={16} />
                  <input
                    ref={inp}
                    className="fa-select__q"
                    value={q}
                    placeholder={searchLabel}
                    aria-label={searchLabel}
                    aria-controls={`${id}-list`}
                    autoComplete="off"
                    spellCheck={false}
                    aria-activedescendant={opts.length ? `${id}-o${act}` : undefined}
                    onChange={(e) => {
                      setQ(e.target.value);
                      p.onSearch?.(e.target.value);
                      setAct(0);
                    }}
                    onKeyDown={onKey}
                  />
                </div>
                {list}
              </div>
            ) : (
              list
            )}
          </Floating>
        )}
      </div>
    </Field>
  );
}
