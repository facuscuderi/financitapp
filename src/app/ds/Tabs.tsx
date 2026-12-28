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
import { acotar, altoEn, destino, enTab, partesDe } from "./deslizar";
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
 * Los paneles que se deslizan con unas `Tabs` (`swipe` con el mismo `id`), uno por ítem. Son dos cajas: la de adentro se
 * desliza y mide siempre lo del panel más alto; la de afuera recorta al alto del que se ve. Así, con el dedo apoyado, nada
 * cambia de tamaño en la que se está deslizando (en el iPhone eso cortaba el gesto). Recorta: cada panel deja aire alrededor
 * de un botón, para su sombra y su anillo de foco.
 */
export function SwipePanels(p: { id: string; className?: string; children: ReactNode }) {
  return (
    <div id={p.id} className={cx("fa-swipe", p.className)}>
      <div className="fa-swipe__via">{p.children}</div>
    </div>
  );
}

/** Lo que tarda en darse por quieta la caja de paneles, y lo que se le da al imán para que la acomode solo. */
const QUIETO = 90;
const AL_IMAN = 160;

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
  // ---- de la caja de paneles
  /** Los dedos apoyados: mientras haya uno manda él, y acá no se mueve la caja, no se cambia de tab ni se apaga un panel. */
  const dedos = useRef(new Set<number>());
  /** La animación que la lleva (0 si no hay), a qué tab iba y cuántas veces se la esperó o llevó sin que llegara. */
  const viaje = useRef(0);
  const rumbo = useRef<number | null>(null);
  const intentos = useRef(0);
  const reloj = useRef(0);
  const altos = useRef<number[]>([]);
  const vivo = useRef({ items, value, idx, choose });
  vivo.current = { items, value, idx, choose };
  // las que son links van a otra pantalla: no se arrastran
  const seArrastra = n > 1 && !items.some((it) => it.to);

  const elementos = () => vivo.current.items.map((it) => refs.current[it.value]);
  const caja = () =>
    (p.swipe && document.getElementById(p.swipe)?.querySelector<HTMLElement>(".fa-swipe__via")) ||
    null;
  /** Lo que mide un panel, con sus decimales: `clientWidth` redondea y a la tercera tab ya no da. */
  const anchoDe = (c: HTMLElement) => c.getBoundingClientRect().width || 1;
  /** Por qué tab va la caja de paneles. */
  const progreso = (c: HTMLElement) => acotar(c.scrollLeft / anchoDe(c), vivo.current.items.length);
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
  /** `paso` va de 0 a 1, frenando al final. `en` guarda el cuadro que viene, para poder cortarla. */
  function animar(
    en: { current: number },
    ms: number,
    paso: (e: number) => void,
    fin?: () => void,
  ) {
    cancelAnimationFrame(en.current);
    const t0 = performance.now();
    const dura = reducedMotion() ? 0 : ms;
    const cuadro = (ahora: number) => {
      const k = dura ? Math.min(1, Math.max(0, (ahora - t0) / dura)) : 1;
      paso(1 - (1 - k) ** 3);
      en.current = k < 1 ? requestAnimationFrame(cuadro) : 0;
      if (k === 1) fin?.();
    };
    cuadro(t0);
  }
  function ir(meta: number, ms: number) {
    const a = partesDe(meta, vivo.current.items.length);
    const de = partes.current;
    // la primera vez, o si no había ninguna elegida, no hay de dónde venir
    const viene = de?.length === a.length && de.some(Boolean) && a.some(Boolean);
    animar(raf, viene ? ms : 0, (e) =>
      pintar(a.map((y, i) => (viene ? (de[i] ?? 0) + (y - (de[i] ?? 0)) * e : y))),
    );
  }

  // ---- los paneles
  const seMueve = () => dedos.current.size > 0 || arrastrando.current || viaje.current > 0;
  function medir(c: HTMLElement) {
    altos.current = [...c.children].map((x) => (x as HTMLElement).offsetHeight);
  }
  /** Miden distinto. En el camino la caja de afuera solo crece; se achica al llegar, para no mover la hoja bajo el dedo. */
  function alto(c: HTMLElement, tab?: number) {
    const afuera = c.parentElement;
    if (!afuera) return;
    const llego = tab !== undefined;
    const h = altoEn(tab ?? c.scrollLeft / anchoDe(c), altos.current);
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
  /** Ya está en su tab: el imán puesto, el alto de ese panel y los demás apagados. */
  function asentar(c: HTMLElement, tab: number) {
    rumbo.current = null;
    intentos.current = 0;
    c.style.scrollSnapType = "";
    apagar(c, tab);
    alto(c, tab);
  }
  /** La corta quien agarra la caja. El imán sigue apagado hasta que quede quieta: ponerlo ahora la haría saltar. */
  function cortar() {
    cancelAnimationFrame(viaje.current);
    viaje.current = 0;
    rumbo.current = null;
    intentos.current = 0;
    clearTimeout(reloj.current);
  }
  /** Lleva los paneles; las tabs los siguen por el `scroll`. */
  function deslizar(c: HTMLElement, meta: number, ms: number) {
    const de = c.scrollLeft;
    const a = meta * anchoDe(c);
    c.style.scrollSnapType = "none";
    rumbo.current = meta;
    animar(
      viaje,
      ms,
      (e) => {
        c.scrollLeft = de + (a - de) * e;
      },
      () => esperar(c),
    );
  }
  function esperar(c: HTMLElement, ms = QUIETO) {
    clearTimeout(reloj.current);
    reloj.current = window.setTimeout(() => quieto(c), ms);
  }
  /**
   * Todo lo que mueve la caja termina acá, cuando ya nada la mueve: el único lugar donde se elige la tab por dónde quedó y vuelve
   * el imán. Si no quedó en una, se espera al imán y, si no la acomoda, se la lleva.
   */
  function quieto(c: HTMLElement) {
    if (seMueve() || !c.clientWidth) return;
    const n = vivo.current.items.length;
    const w = anchoDe(c);
    const meta = rumbo.current ?? Math.round(progreso(c));
    if (enTab(c.scrollLeft, w, n) !== meta && intentos.current < 3) {
      intentos.current += 1;
      if (intentos.current === 1 && !c.style.scrollSnapType) esperar(c, AL_IMAN);
      else deslizar(c, meta, 220);
      return;
    }
    const tab = Math.round(progreso(c));
    const it = vivo.current.items[tab];
    asentar(c, tab);
    if (it && it.value !== vivo.current.value) vivo.current.choose(it.value);
  }

  // biome-ignore lint/correctness/useExhaustiveDependencies: sigue a la tab elegida
  useLayoutEffect(() => {
    const c = caja();
    if (partes.current) centrar(reducedMotion() ? "auto" : "smooth");
    if (!c) {
      ir(idx, 300);
      return;
    }
    medir(c);
    if (!partes.current) {
      c.scrollLeft = idx * anchoDe(c);
      pintar(partesDe(idx, n));
      asentar(c, idx);
      return;
    }
    // con el dedo en los paneles decide dónde lo suelte
    if (dedos.current.size) return;
    if (enTab(c.scrollLeft, anchoDe(c), n) === idx && !viaje.current) {
      pintar(partesDe(idx, n));
      asentar(c, idx);
      return;
    }
    apagar(c, idx);
    // al soltar un arrastre ya está yendo
    if (!viaje.current || rumbo.current !== idx) deslizar(c, idx, 320);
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
    let ancho = anchoDe(c);
    function alDeslizar() {
      if (!c) return;
      pintar(partesDe(progreso(c), vivo.current.items.length));
      alto(c);
      esperar(c);
    }
    const adentro = (t: Touch) => t.target instanceof Node && !!c?.contains(t.target);
    /** Se cuentan de nuevo con cada toque: si uno se perdió (la app quedó atrás), no traba al que sigue. */
    function apoyar(e: TouchEvent) {
      if (!c) return;
      const estaban = dedos.current.size;
      dedos.current = new Set([...e.touches].filter(adentro).map((t) => t.identifier));
      if (!dedos.current.size) {
        if (estaban) esperar(c);
        return;
      }
      cortar();
      // el fin le llega siempre a lo que se tocó, aunque ya no esté en la página
      const de = e.target;
      const levantar = (f: Event) => {
        for (const t of (f as TouchEvent).changedTouches) dedos.current.delete(t.identifier);
        if ((f as TouchEvent).targetTouches.length) return;
        de?.removeEventListener("touchend", levantar);
        de?.removeEventListener("touchcancel", levantar);
        if (!dedos.current.size) esperar(c);
      };
      de?.addEventListener("touchend", levantar);
      de?.addEventListener("touchcancel", levantar);
    }
    function alIrse() {
      if (!c || !document.hidden || !dedos.current.size) return;
      dedos.current.clear();
      esperar(c);
    }
    // con el dedo el contenido ya desliza solo; con el mouse hay que llevarlo
    function bajar(e: globalThis.PointerEvent) {
      if (c && e.pointerType === "mouse") empezar(e, -1, anchoDe(c));
    }
    function alClic(e: MouseEvent) {
      if (!tapa.current) return;
      e.preventDefault();
      e.stopPropagation();
    }
    const o = new ResizeObserver(() => {
      medir(c);
      // al girar el teléfono la caja cambia de ancho y sigue en su tab
      const w = anchoDe(c);
      if (w !== ancho) {
        ancho = w;
        if (!seMueve()) c.scrollLeft = vivo.current.idx * w;
      }
      const en = enTab(c.scrollLeft, w, vivo.current.items.length);
      alto(c, !seMueve() && en === vivo.current.idx ? en : undefined);
    });
    o.observe(c);
    for (const x of c.children) o.observe(x);
    window.addEventListener("touchstart", apoyar, { capture: true, passive: true });
    document.addEventListener("visibilitychange", alIrse);
    c.addEventListener("scroll", alDeslizar, { passive: true });
    c.addEventListener("pointerdown", bajar);
    c.addEventListener("click", alClic, true);
    return () => {
      cancelAnimationFrame(raf.current);
      cortar();
      dedos.current.clear();
      o.disconnect();
      window.removeEventListener("touchstart", apoyar, true);
      document.removeEventListener("visibilitychange", alIrse);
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
    let base = c ? progreso(c) : acotar(vivo.current.idx, n);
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
        if (c) {
          cortar();
          c.style.scrollSnapType = "none";
          base = progreso(c); // pudo venir moviéndose
        }
      }
      if (ev.cancelable) ev.preventDefault();
      if (ev.timeStamp > ultT) vel = (ev.clientX - ultX) / (ev.timeStamp - ultT);
      ultX = ev.clientX;
      ultT = ev.timeStamp;
      prog = acotar(base + (sentido * dx) / ancho, cuantas);
      if (c) c.scrollLeft = prog * anchoDe(c);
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
      const tiron = ev?.type === "pointerup" && ev.timeStamp - ultT < 60 ? sentido * vel : 0;
      const meta = destino(base, prog, tiron, cuantas);
      // con un dedo en los paneles, siguen cuando lo levante
      if (c && dedos.current.size) return;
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
      empezar(e.nativeEvent, -1, anchoDe(caja() ?? f));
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
  /** Tocarla o ir con las flechas. Si es la elegida y sus paneles se estaban yendo a otra, vuelven. */
  function pedir(v: string) {
    const c = caja();
    if (c && v === value && enTab(c.scrollLeft, anchoDe(c), n) !== idx) deslizar(c, idx, 320);
    choose(v);
  }
  function onKey(e: KeyboardEvent, i: number) {
    const j = e.key === "ArrowRight" ? (i + 1) % n : e.key === "ArrowLeft" ? (i - 1 + n) % n : -1;
    const next = items[j];
    if (j < 0 || !next) return;
    e.preventDefault();
    pedir(next.value);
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
            if (!tapa.current) pedir(it.value);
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
