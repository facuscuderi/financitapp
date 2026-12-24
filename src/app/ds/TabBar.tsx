import { Link } from "@tanstack/react-router";
import {
  type CSSProperties,
  type MouseEvent,
  type PointerEvent,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Icon, type IconName } from "./Icon";
import { cx } from "./util";

export interface TabBarItem {
  id: string;
  label: string;
  icon: IconName;
  to: string;
  /** Contador sobre el ícono (lo que falta confirmar). */
  badge?: number;
}

export interface TabBarProps {
  items: TabBarItem[];
  active?: string;
  /** Soltaste el dedo sobre otra opción después de deslizarlo: hay que ir (el toque simple ya es un link). */
  onSelect: (item: TabBarItem) => void;
  "aria-label"?: string;
}

/** Lo que hay que mover el dedo para que sea deslizar y no tocar. */
const UMBRAL = 8;

/**
 * Barra de navegación del teléfono, como la de iOS: una cápsula de vidrio que flota sobre el contenido, con una
 * lente detrás de la opción activa. Se toca, o se apoya el dedo y se desliza: la lente lo sigue y al soltar entra.
 */
export function TabBar({ items, active, onSelect, "aria-label": label }: TabBarProps) {
  const lista = useRef<HTMLDivElement>(null);
  const gesto = useRef<{ x: number; id: number; corrido: boolean } | null>(null);
  const [medidas, setMedidas] = useState<{ x: number; w: number }[]>([]);
  const [dedo, setDedo] = useState<number | null>(null);
  const [apretada, setApretada] = useState(false);
  // la lente sale apenas tocás, sin esperar a que la pantalla nueva termine de bajar
  const [destino, setDestino] = useState<string | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: al cambiar la pantalla ya llegó
  useEffect(() => setDestino(null), [active]);

  const elegida = items.findIndex((i) => i.id === (destino ?? active));
  const cual = dedo === null ? elegida : Math.round(dedo);

  // cada opción mide lo que pide su nombre: la lente toma su lugar y su ancho
  useLayoutEffect(() => {
    const el = lista.current;
    if (!el) return;
    const medir = () =>
      setMedidas(
        Array.from(el.querySelectorAll("a"), (a) => ({ x: a.offsetLeft, w: a.offsetWidth })),
      );
    medir();
    const ro = new ResizeObserver(medir);
    for (const a of el.querySelectorAll("a")) ro.observe(a);
    return () => ro.disconnect();
  }, []);

  /** Dónde está el dedo, en opciones: 1,5 es justo entre la segunda y la tercera. */
  function posicion(x: number) {
    const dentro = x - (lista.current?.getBoundingClientRect().left ?? 0);
    const centros = medidas.map((m) => m.x + m.w / 2);
    const i = centros.findIndex((c) => c > dentro);
    if (i === 0) return 0;
    const [a, b] = [centros[i - 1], centros[i]];
    if (i < 0 || a === undefined || b === undefined) return items.length - 1;
    return i - 1 + (dentro - a) / (b - a);
  }
  /** El lugar y el ancho de la lente, también a mitad de camino entre dos opciones. */
  function lente(): CSSProperties | undefined {
    const i = dedo ?? elegida;
    const a = medidas[Math.floor(i)];
    const b = medidas[Math.ceil(i)];
    if (!a || !b) return undefined;
    const k = i % 1;
    return {
      "--x": `${a.x + (b.x - a.x) * k}px`,
      "--w": `${a.w + (b.w - a.w) * k}px`,
    } as CSSProperties;
  }
  function down(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return;
    gesto.current = { x: e.clientX, id: e.pointerId, corrido: false };
    setApretada(true);
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const g = gesto.current;
    if (!g || g.id !== e.pointerId) return;
    if (!g.corrido) {
      if (Math.abs(e.clientX - g.x) < UMBRAL) return;
      g.corrido = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    setDedo(posicion(e.clientX));
  }
  function soltar(e: PointerEvent<HTMLDivElement>, entra: boolean) {
    const g = gesto.current;
    if (!g || g.id !== e.pointerId) return;
    setApretada(false);
    setDedo(null);
    if (!g.corrido) {
      gesto.current = null;
      return;
    }
    // el click que sigue a un deslizamiento no cuenta: ya se eligió al soltar
    window.setTimeout(() => {
      gesto.current = null;
    }, 0);
    const item = items[Math.round(posicion(e.clientX))];
    if (!entra || !item || item.id === active) return;
    setDestino(item.id);
    onSelect(item);
  }
  function click(e: MouseEvent, item: TabBarItem) {
    if (gesto.current?.corrido) e.preventDefault();
    else if (item.id !== active) setDestino(item.id);
  }

  return (
    <nav className="fa-tabbar" aria-label={label}>
      <div
        ref={lista}
        className={cx("fa-tabbar__lista", apretada && "is-pressed", dedo !== null && "is-drag")}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={(e) => soltar(e, true)}
        onPointerCancel={(e) => soltar(e, false)}
      >
        {elegida >= 0 && <span className="fa-tabbar__lente" aria-hidden="true" style={lente()} />}
        {items.map((it, i) => (
          <Link
            key={it.id}
            to={it.to}
            draggable={false}
            className={cx("fa-tabbar__item", i === cual && "is-on")}
            aria-current={it.id === active ? "page" : undefined}
            aria-label={it.badge ? `${it.label}, ${it.badge}` : undefined}
            onClick={(e) => click(e, it)}
          >
            <span className="fa-tabbar__icono">
              <Icon name={it.icon} size={24} />
              {!!it.badge && (
                <span className="fa-tabbar__n">{it.badge > 99 ? "99+" : it.badge}</span>
              )}
            </span>
            <span className="fa-tabbar__texto">{it.label}</span>
          </Link>
        ))}
      </div>
    </nav>
  );
}
