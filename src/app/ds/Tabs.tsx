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
import { acotar, altoEn, destino, type Muestra, partesDe, tironDe } from "./deslizar";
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
  /** Id de un `SwipePanels` con un panel por ítem, que tiene que estar montado con las tabs: deslizarlo cambia de tab. */
  swipe?: string;
  "aria-label"?: string;
  className?: string;
}

/**
 * Los paneles que se deslizan con unas `Tabs` (`swipe` con el mismo `id`), uno por ítem. No es un scroll: la caja de adentro se
 * corre con `transform` y la de afuera la recorta al alto del panel que se ve. Con el scroll del navegador y su imán, en el
 * iPhone quedaba a la mitad. Recorta: cada panel deja aire alrededor de un botón, para su sombra y su anillo de foco.
 */
export function SwipePanels(p: { id: string; className?: string; children: ReactNode }) {
  return (
    <div id={p.id} className={cx("fa-swipe", p.className)}>
      <div className="fa-swipe__via">{p.children}</div>
    </div>
  );
}

/** Si entre lo que se tocó y `hasta` hay algo que todavía se corre para ese lado (una tabla que no entra). */
function seCorre(de: EventTarget | null, hasta: HTMLElement, hacia: number): boolean {
  for (let x = de instanceof Element ? de : null; x && x !== hasta; x = x.parentElement) {
    const resto = x.scrollWidth - x.clientWidth;
    if (resto <= 2 || !/auto|scroll/.test(getComputedStyle(x).overflowX)) continue;
    if (hacia > 0 ? x.scrollLeft < resto - 1 : x.scrollLeft > 1) return true;
  }
  return false;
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
  /** El arrastre en curso: si ya mueve algo, cómo terminarlo como si se soltara y cómo cortarlo sin más. */
  const arrastre = useRef<{ va: boolean; terminar: () => void; cortar: () => void } | null>(null);
  /** Recién se soltó un arrastre: el clic que viene atrás no cuenta. */
  const tapa = useRef(0);
  // ---- de la caja de paneles: por qué tab va (1,5 = entre la segunda y la tercera), a cuál la llevan y cuánto mide cada panel
  const lugar = useRef(0);
  const rumbo = useRef<number | null>(null);
  const altos = useRef<number[]>([]);
  const vivo = useRef({ items, value, idx, choose });
  vivo.current = { items, value, idx, choose };
  // las que son links van a otra pantalla: no se arrastran
  const seArrastra = n > 1 && !items.some((it) => it.to);

  const elementos = () => vivo.current.items.map((it) => refs.current[it.value]);
  const caja = () =>
    (p.swipe && document.getElementById(p.swipe)?.querySelector<HTMLElement>(".fa-swipe__via")) ||
    null;
  const anchoDe = (c: HTMLElement) => c.getBoundingClientRect().width || 1;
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
  /** `paso` va de 0 a 1, frenando al final. Hay una sola: la que empieza corta la anterior. */
  function animar(ms: number, paso: (e: number) => void, fin?: () => void) {
    cancelAnimationFrame(raf.current);
    const t0 = performance.now();
    const dura = reducedMotion() ? 0 : ms;
    const cuadro = (ahora: number) => {
      const k = dura ? Math.min(1, Math.max(0, (ahora - t0) / dura)) : 1;
      paso(1 - (1 - k) ** 3);
      raf.current = k < 1 ? requestAnimationFrame(cuadro) : 0;
      if (k === 1) fin?.();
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
  const seMueve = () => !!arrastre.current?.va || rumbo.current !== null;
  function medir(c: HTMLElement) {
    altos.current = [...c.children].map((x) => (x as HTMLElement).offsetHeight);
  }
  /** Miden distinto. En el camino la caja de afuera solo crece; se achica al llegar, para no mover la hoja bajo el dedo. */
  function alto(c: HTMLElement, tab?: number) {
    const afuera = c.parentElement;
    if (!afuera) return;
    const llego = tab !== undefined;
    const h = altoEn(tab ?? lugar.current, altos.current);
    const ahora = Number.parseFloat(afuera.style.height) || 0;
    if (!llego && h <= ahora) return;
    afuera.style.transition = llego && h < ahora ? "" : "none";
    afuera.style.height = `${h}px`;
  }
  /** Lo que no se ve no se alcanza con Tab ni lo lee el lector. */
  function apagar(c: HTMLElement, tab: number) {
    [...c.children].forEach((x, i) => {
      (x as HTMLElement).inert = i !== tab;
    });
  }
  /** Corre los paneles y, con la misma cuenta, el indicador. */
  function poner(c: HTMLElement, prog: number) {
    lugar.current = prog;
    c.style.transform = `translate3d(${-100 * prog}%, 0, 0)`;
    pintar(partesDe(prog, vivo.current.items.length));
    alto(c);
  }
  function asentar(c: HTMLElement, tab: number) {
    rumbo.current = null;
    poner(c, tab);
    apagar(c, tab);
    alto(c, tab);
  }
  function llevar(c: HTMLElement, meta: number, ms: number) {
    const de = lugar.current;
    rumbo.current = meta;
    animar(
      ms,
      (e) => poner(c, de + (meta - de) * e),
      () => asentar(c, meta),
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
    const tab = acotar(idx, n);
    medir(c);
    // con un arrastre en curso decide dónde lo suelte; al soltarlo ya está yendo
    if (arrastre.current?.va || rumbo.current === tab) return;
    if (!partes.current || lugar.current === tab) {
      cancelAnimationFrame(raf.current);
      asentar(c, tab);
      return;
    }
    apagar(c, tab);
    llevar(c, tab, 320);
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
    const f = fila.current;
    // una vez que el arrastre es de costado, que el navegador no scrollee nada
    const frenar = (e: TouchEvent) => {
      if (arrastre.current?.va && e.cancelable) e.preventDefault();
    };
    const bajar = (e: globalThis.PointerEvent) => {
      if (c) empezar(e, -1, anchoDe(c), c);
    };
    function alClic(e: MouseEvent) {
      if (!tapa.current) return;
      e.preventDefault();
      e.stopPropagation();
    }
    // si la app queda atrás con el dedo apoyado, el fin puede no llegar nunca
    const alIrse = () => {
      if (document.hidden) arrastre.current?.terminar();
    };
    const o = new ResizeObserver(() => {
      if (!c) return;
      medir(c);
      alto(c, seMueve() ? undefined : lugar.current);
    });
    if (c) {
      o.observe(c);
      for (const x of c.children) o.observe(x);
    }
    f?.addEventListener("touchmove", frenar, { passive: false });
    c?.addEventListener("touchmove", frenar, { passive: false });
    c?.addEventListener("pointerdown", bajar);
    c?.addEventListener("click", alClic, true);
    document.addEventListener("visibilitychange", alIrse);
    return () => {
      cancelAnimationFrame(raf.current);
      clearTimeout(tapa.current);
      tapa.current = 0;
      rumbo.current = null;
      arrastre.current?.cortar();
      o.disconnect();
      f?.removeEventListener("touchmove", frenar);
      c?.removeEventListener("touchmove", frenar);
      c?.removeEventListener("pointerdown", bajar);
      c?.removeEventListener("click", alClic, true);
      document.removeEventListener("visibilitychange", alIrse);
    };
  }, [p.swipe]);

  /**
   * Arrastrar, con dedo o mouse, sobre las tabs y sobre los paneles. En la segmentada la pastilla sigue al dedo (`sentido` 1); en
   * la de línea y en los paneles se desliza como el contenido, al revés (-1). `ancho` son los px de una tab a la otra.
   */
  function empezar(e: globalThis.PointerEvent, sentido: 1 | -1, ancho: number, sobre: HTMLElement) {
    clearTimeout(tapa.current);
    tapa.current = 0;
    if (e.button > 0) return;
    if (arrastre.current) {
      // un segundo dedo no cuenta; uno nuevo y solo quiere decir que el fin del anterior se perdió
      if (!e.isPrimary) return;
      arrastre.current.terminar();
    }
    const c = caja();
    const cuantas = vivo.current.items.length;
    const escuchas = new AbortController();
    const este = { va: false, terminar: () => soltar(), cortar };
    arrastre.current = este;
    let base = 0;
    let prog = 0;
    let x0 = e.clientX;
    let muestras: Muestra[] = [{ x: e.clientX, t: e.timeStamp }];
    function cortar() {
      escuchas.abort();
      arrastre.current = null;
    }
    function mover(ev: globalThis.PointerEvent) {
      if (ev.pointerId !== e.pointerId) return;
      if (!este.va) {
        const dx = ev.clientX - e.clientX;
        const dy = ev.clientY - e.clientY;
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 6) return;
        // para arriba o para abajo es el scroll de la hoja, y una tabla que no entra se corre ella primero
        if (Math.abs(dy) > Math.abs(dx) || seCorre(e.target, sobre, -dx)) {
          cortar();
          return;
        }
        este.va = true;
        cancelAnimationFrame(raf.current);
        rumbo.current = null;
        base = c ? lugar.current : acotar(vivo.current.idx, cuantas); // pudo venir moviéndose
        prog = base;
        x0 += Math.sign(dx) * 6; // sin contar lo que hizo falta para saber que es de costado
        // si lo que se tocó desaparece (llegó un dato nuevo), el fin llega igual
        try {
          sobre.setPointerCapture(ev.pointerId);
        } catch {
          // el dedo ya no está: el fin llega igual por la ventana
        }
      }
      muestras = [...muestras.slice(-9), { x: ev.clientX, t: ev.timeStamp }];
      prog = acotar(base + (sentido * (ev.clientX - x0)) / ancho, cuantas);
      if (c) poner(c, prog);
      else pintar(partesDe(prog, cuantas));
    }
    function soltar(ev?: globalThis.PointerEvent) {
      if (ev && ev.pointerId !== e.pointerId) return;
      cortar();
      if (!este.va) return;
      tapa.current = window.setTimeout(() => {
        tapa.current = 0;
      }, 350);
      const tiron = ev?.type === "pointerup" ? sentido * tironDe(muestras, ev.timeStamp) : 0;
      const meta = destino(base, prog, tiron, cuantas);
      if (c) llevar(c, meta, 260);
      else ir(meta, 220);
      const it = vivo.current.items[meta];
      if (it && it.value !== vivo.current.value) vivo.current.choose(it.value);
      else if (c) apagar(c, meta);
    }
    const signal = escuchas.signal;
    window.addEventListener("pointermove", mover, { signal });
    window.addEventListener("pointerup", soltar, { signal });
    window.addEventListener("pointercancel", soltar, { signal });
  }
  function bajarEnLaFila(e: PointerEvent) {
    const f = fila.current;
    if (!seArrastra || !f || noEntra(f)) return;
    if (linea) {
      empezar(e.nativeEvent, -1, anchoDe(caja() ?? f), f);
      return;
    }
    const els = elementos();
    const medio = (el?: HTMLElement | null) => (el ? el.offsetLeft + el.offsetWidth / 2 : 0);
    empezar(e.nativeEvent, 1, (medio(els[n - 1]) - medio(els[0])) / (n - 1), f);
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
