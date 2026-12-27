import { Link } from "@tanstack/react-router";
import {
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { acotar, destino, partesDe } from "./deslizar";
import { Icon, type IconName } from "./Icon";
import { cx, reducedMotion } from "./util";

export interface TabItem {
  value: string;
  label: string;
  count?: ReactNode;
  /** Siempre: aparece solo en la tab activa. */
  icon: IconName;
  /** Con `to`, la tab es un link a otra pantalla (Mes / 5 meses). */
  to?: string;
}

export interface TabsProps {
  items: TabItem[];
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  variant?: "line" | "segmented";
  /** Partes iguales, a todo el ancho. */
  full?: boolean;
  /** Id de un `.fa-swipe` con un panel por ítem, que tiene que estar montado con las tabs: deslizarlo cambia de tab.
   * La caja recorta: cada panel deja aire alrededor de un botón, para su sombra y su anillo de foco. */
  swipe?: string;
  "aria-label"?: string;
  className?: string;
}

/**
 * La activa lleva su ícono, y el paso de una a otra es continuo: cada tab tiene su parte (`--a`, de 0 a 1), que abre el ícono
 * y aclara el texto, y el indicador va donde dicen esas partes. Tocar una lo recorre solo; arrastrar lo lleva con el dedo.
 */
export function Tabs(p: TabsProps) {
  const items = p.items;
  const n = items.length;
  const [inner, setInner] = useState(p.defaultValue ?? items[0]?.value);
  const value = p.value !== undefined ? p.value : inner;
  const linea = (p.variant || "line") === "line";
  // sin ninguna elegida, -1: ninguna tiene parte y el indicador no se ve
  const idx = items.findIndex((it) => it.value === value);
  const cuales = items.map((it) => it.value).join("|");
  const fila = useRef<HTMLDivElement>(null);
  const refs = useRef<Record<string, HTMLElement | null>>({});
  const indRef = useRef<HTMLSpanElement>(null);
  const partes = useRef<number[] | null>(null);
  const raf = useRef(0);
  const arrastrando = useRef(false);
  /** Recién se soltó un arrastre: el clic que viene atrás no cuenta. */
  const tapa = useRef(false);
  const vivo = useRef({ items, value, idx, choose });
  vivo.current = { items, value, idx, choose };
  // las que son links van a otra pantalla: no se arrastran
  const seArrastra = n > 1 && !items.some((it) => it.to);

  const elementos = () => vivo.current.items.map((it) => refs.current[it.value]);
  const caja = () => (p.swipe ? document.getElementById(p.swipe) : null);
  /** Por qué tab va la caja de paneles. */
  const progreso = (c: HTMLElement) =>
    acotar(c.scrollLeft / (c.clientWidth || 1), vivo.current.items.length);
  /** En el teléfono, una fila larga ya se desliza sola. */
  const noEntra = (f: HTMLElement) => f.scrollWidth > f.clientWidth + 1;

  function pintar(a: number[]) {
    partes.current = a;
    let x = 0;
    let w = 0;
    const els = elementos();
    els.forEach((el, i) => {
      el?.style.setProperty("--a", (a[i] ?? 0).toFixed(3));
    });
    els.forEach((el, i) => {
      const parte = a[i];
      if (!el || !parte) return;
      x += parte * el.offsetLeft;
      w += parte * el.offsetWidth;
    });
    const ind = indRef.current;
    if (ind) {
      ind.style.width = `${w}px`;
      ind.style.transform = `translateX(${x}px)`;
    }
  }
  /** En una fila larga la elegida queda al medio, sin mover la hoja. */
  function centrar(behavior: ScrollBehavior) {
    const f = fila.current;
    const el = elementos()[vivo.current.idx];
    if (!f || !el || !noEntra(f)) return;
    f.scrollTo({ left: el.offsetLeft - (f.clientWidth - el.offsetWidth) / 2, behavior });
  }
  /** `paso` va de 0 a 1, frenando al final. */
  function animar(ms: number, paso: (e: number) => void, fin?: () => void) {
    cancelAnimationFrame(raf.current);
    const t0 = performance.now();
    const dura = reducedMotion() ? 0 : ms;
    const cuadro = (ahora: number) => {
      const k = dura ? Math.min(1, Math.max(0, (ahora - t0) / dura)) : 1;
      paso(1 - (1 - k) ** 3);
      if (k < 1) raf.current = requestAnimationFrame(cuadro);
      else fin?.();
    };
    cuadro(t0);
  }
  function ir(meta: number, ms: number) {
    const a = partesDe(meta, vivo.current.items.length);
    const de = partes.current;
    // la primera vez, o si no había ninguna elegida, no hay de dónde venir
    const viene = de?.length === a.length && de.some(Boolean) && a.some(Boolean);
    animar(viene ? ms : 0, (e) =>
      pintar(a.map((y, i) => (viene ? (de[i] ?? 0) + (y - (de[i] ?? 0)) * e : y))),
    );
  }

  // ---- los paneles
  /** Miden distinto: la caja toma el alto que toca mientras pasa de uno a otro. */
  function alto(c: HTMLElement) {
    const q = c.scrollLeft / (c.clientWidth || 1);
    const i = Math.max(0, Math.floor(q));
    const h = (x?: Element) => (x instanceof HTMLElement ? x.offsetHeight : 0);
    const este = h(c.children[i]);
    const otro = c.children[i + 1];
    c.style.height = `${este + (otro ? h(otro) - este : 0) * (q - i)}px`;
  }
  /** Lleva los paneles; las tabs los siguen por el `scroll`. */
  function deslizar(c: HTMLElement, meta: number, ms: number) {
    const de = c.scrollLeft;
    const a = meta * c.clientWidth;
    c.style.scrollSnapType = "none";
    animar(
      ms,
      (e) => {
        c.scrollLeft = de + (a - de) * e;
      },
      () => {
        c.style.scrollSnapType = "";
      },
    );
  }

  // biome-ignore lint/correctness/useExhaustiveDependencies: sigue a la tab elegida
  useLayoutEffect(() => {
    const c = caja();
    if (partes.current) centrar(reducedMotion() ? "auto" : "smooth");
    if (!c) {
      ir(idx, 300);
      return;
    }
    if (!partes.current) c.scrollLeft = idx * c.clientWidth;
    if (partes.current && Math.abs(c.scrollLeft - idx * c.clientWidth) > 1) deslizar(c, idx, 320);
    else pintar(partesDe(idx, n));
    // lo que no se ve no se alcanza con Tab ni lo lee el lector
    [...c.children].forEach((x, i) => {
      (x as HTMLElement).inert = i !== idx;
    });
    alto(c);
  }, [value, cuales]);

  // el indicador se acomoda si una tab cambia de ancho: el ícono que se abre, la fuente que llega, un contador
  // biome-ignore lint/correctness/useExhaustiveDependencies: mira las tabs que hay
  useEffect(() => {
    const o = new ResizeObserver((cambios) => {
      const f = fila.current;
      if (!f) return;
      if (partes.current) pintar(partes.current);
      // una fila que no entra es del scroll: ahí el dedo la corre, no arrastra
      f.style.touchAction = seArrastra && !noEntra(f) ? "pan-y" : "";
      if (cambios.some((x) => x.target === f)) centrar("auto");
    });
    for (const el of elementos()) if (el) o.observe(el);
    if (fila.current) o.observe(fila.current);
    return () => o.disconnect();
  }, [cuales, seArrastra]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: lee todo de `vivo`
  useEffect(() => {
    const c = caja();
    if (!c) return () => cancelAnimationFrame(raf.current);
    let reloj = 0;
    function acomodar() {
      if (!c || arrastrando.current) return;
      c.scrollLeft = vivo.current.idx * c.clientWidth;
      alto(c);
    }
    function quieto() {
      // sin el imán, lo está moviendo esto mismo: todavía no llegó
      if (!c || c.style.scrollSnapType === "none") return;
      const it = vivo.current.items[Math.round(progreso(c))];
      if (it && it.value !== vivo.current.value) vivo.current.choose(it.value);
    }
    function alDeslizar() {
      if (!c) return;
      pintar(partesDe(progreso(c), vivo.current.items.length));
      alto(c);
      clearTimeout(reloj);
      reloj = window.setTimeout(quieto, 90);
    }
    // con el dedo el contenido ya desliza solo; con el mouse hay que llevarlo
    function bajar(e: globalThis.PointerEvent) {
      if (c && e.pointerType === "mouse") empezar(e, -1, c.clientWidth);
    }
    function alClic(e: MouseEvent) {
      if (!tapa.current) return;
      e.preventDefault();
      e.stopPropagation();
    }
    const o = new ResizeObserver(() => alto(c));
    for (const x of c.children) o.observe(x);
    window.addEventListener("resize", acomodar);
    c.addEventListener("scroll", alDeslizar, { passive: true });
    c.addEventListener("pointerdown", bajar);
    c.addEventListener("click", alClic, true);
    return () => {
      cancelAnimationFrame(raf.current);
      clearTimeout(reloj);
      o.disconnect();
      window.removeEventListener("resize", acomodar);
      c.removeEventListener("scroll", alDeslizar);
      c.removeEventListener("pointerdown", bajar);
      c.removeEventListener("click", alClic, true);
    };
  }, [p.swipe]);

  /**
   * Arrastrar: sobre las tabs, con dedo o mouse, y sobre el contenido con el mouse. En la segmentada la pastilla sigue al dedo
   * (`sentido` 1); en la de línea se desliza como el contenido, al revés (-1). `ancho` son los px de una tab a la otra.
   */
  function empezar(e: globalThis.PointerEvent, sentido: 1 | -1, ancho: number) {
    if (e.button > 0 || arrastrando.current) return;
    const c = caja();
    const base = c ? progreso(c) : acotar(vivo.current.idx, n);
    const cuantas = vivo.current.items.length;
    let prog = base;
    let ultX = e.clientX;
    let ultT = e.timeStamp;
    let vel = 0;
    let va = false;
    function mover(ev: globalThis.PointerEvent) {
      if (ev.pointerId !== e.pointerId) return;
      const dx = ev.clientX - e.clientX;
      if (!va) {
        // para arriba o para abajo es el scroll de la hoja
        if (Math.abs(ev.clientY - e.clientY) > 8 && Math.abs(dx) < 8) {
          soltar();
          return;
        }
        if (Math.abs(dx) < 6) return;
        va = true;
        arrastrando.current = true;
        cancelAnimationFrame(raf.current);
        if (c) c.style.scrollSnapType = "none";
      }
      if (ev.cancelable) ev.preventDefault();
      if (ev.timeStamp > ultT) vel = (ev.clientX - ultX) / (ev.timeStamp - ultT);
      ultX = ev.clientX;
      ultT = ev.timeStamp;
      prog = acotar(base + (sentido * dx) / ancho, cuantas);
      if (c) c.scrollLeft = prog * c.clientWidth;
      else pintar(partesDe(prog, cuantas));
    }
    function soltar(ev?: globalThis.PointerEvent) {
      if (ev && ev.pointerId !== e.pointerId) return;
      window.removeEventListener("pointermove", mover);
      window.removeEventListener("pointerup", soltar);
      window.removeEventListener("pointercancel", soltar);
      arrastrando.current = false;
      if (!va) return;
      tapa.current = true;
      setTimeout(() => {
        tapa.current = false;
      }, 0);
      // si frenó antes de soltar, el último tirón ya no cuenta
      const tiron = ev && ev.timeStamp - ultT < 60 ? sentido * vel : 0;
      const meta = destino(base, prog, tiron, cuantas);
      if (c) deslizar(c, meta, 260);
      else ir(meta, 220);
      const it = vivo.current.items[meta];
      if (it && it.value !== vivo.current.value) vivo.current.choose(it.value);
    }
    window.addEventListener("pointermove", mover, { passive: false });
    window.addEventListener("pointerup", soltar);
    window.addEventListener("pointercancel", soltar);
  }
  function bajarEnLaFila(e: PointerEvent) {
    const f = fila.current;
    if (!seArrastra || !f || noEntra(f)) return;
    if (linea) {
      empezar(e.nativeEvent, -1, (caja() ?? f).clientWidth);
      return;
    }
    const els = elementos();
    const medio = (el?: HTMLElement | null) => (el ? el.offsetLeft + el.offsetWidth / 2 : 0);
    empezar(e.nativeEvent, 1, (medio(els[n - 1]) - medio(els[0])) / (n - 1));
  }

  function choose(v: string) {
    setInner(v);
    p.onChange?.(v);
  }
  function onKey(e: KeyboardEvent, i: number) {
    const j = e.key === "ArrowRight" ? (i + 1) % n : e.key === "ArrowLeft" ? (i - 1 + n) % n : -1;
    const next = items[j];
    if (j < 0 || !next) return;
    e.preventDefault();
    choose(next.value);
    refs.current[next.value]?.focus();
  }

  return (
    <div
      ref={fila}
      role="tablist"
      aria-label={p["aria-label"]}
      className={cx(
        "fa-tabs",
        `fa-tabs--${p.variant || "line"}`,
        p.full && "fa-tabs--full",
        p.className,
      )}
      onPointerDown={bajarEnLaFila}
    >
      <span className="fa-tabs__ind" aria-hidden="true" ref={indRef} />
      {items.map((it, i) => {
        const on = it.value === value;
        const props = {
          ref: (el: HTMLElement | null) => {
            refs.current[it.value] = el;
          },
          role: "tab",
          "aria-selected": on,
          tabIndex: on ? 0 : -1,
          className: cx("fa-tab", on && "is-on", it.icon && "has-icon"),
          onClick: () => {
            if (!tapa.current) choose(it.value);
          },
          onKeyDown: (e: KeyboardEvent) => onKey(e, i),
        };
        const body = (
          <>
            {it.icon && (
              <span className="fa-tab__icon" aria-hidden="true">
                <Icon name={it.icon} size={16} />
              </span>
            )}
            <span className="fa-tab__label" data-label={it.label}>
              {it.label}
            </span>
            {it.count != null && <span className="fa-tab__count">{it.count}</span>}
          </>
        );
        return it.to ? (
          <Link key={it.value} to={it.to} {...props}>
            {body}
          </Link>
        ) : (
          <button key={it.value} type="button" {...props}>
            {body}
          </button>
        );
      })}
    </div>
  );
}
