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
import { capsula, dibujarLente, type Fuente, type Rgb, resorte } from "./lente";
import { reducedMotion } from "./util";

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
  /** Tocaste una opción, o soltaste el dedo sobre ella: hay que ir. También con la que ya está abierta. */
  onSelect: (item: TabBarItem) => void;
  "aria-label"?: string;
}

// Las medidas de la barra de iOS, en px (components.css usa las mismas).
const ALTO = 62;
const AIRE = 4;
/** La pastilla mide 1,2 veces lo que hay de una opción a la otra, hasta 86: así no pisa el nombre de al lado. */
const PASTILLA = { ancho: 86, alto: 54, paso: 1.2 };
/** Lo que crece la pastilla al levantarse como lente. */
const LENTE = { mas: 19, alto: 71 };
/** Tope de píxeles por px: con 3, cada cuadro de la lente cuesta el doble y en movimiento no se nota. */
const NITIDEZ = 2.4;
const CRECE = 0.043;
/** Lo que hay que mover el dedo para que sea deslizar y no tocar. */
const UMBRAL = 6;
/** Un toque corto también deja ver la lente. */
const MINIMO = 140;
/** Si el dedo se va así de lejos para arriba, no elige nada. */
const LEJOS = 90;

const mezcla = (a: number, b: number, k: number) => a + (b - a) * k;

/** Un color de CSS como tres números. */
function rgb(color: string): Rgb {
  const c = document.createElement("canvas");
  c.width = c.height = 1;
  const g = c.getContext("2d");
  if (!g) return [0, 0, 0];
  g.fillStyle = color;
  g.fillRect(0, 0, 1, 1);
  const [r = 0, v = 0, a = 0] = g.getImageData(0, 0, 1, 1).data;
  return [r, v, a];
}

/** Un ícono como imagen, al tamaño exacto en que se va a dibujar. */
function imagen(svg: SVGElement, lado: number): Promise<HTMLImageElement> {
  const copia = svg.cloneNode(true) as SVGElement;
  const estilo = getComputedStyle(svg);
  copia.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  copia.setAttribute("width", String(lado));
  copia.setAttribute("height", String(lado));
  copia.setAttribute("style", `color:${estilo.color};stroke-width:${estilo.strokeWidth}`);
  return new Promise((ok, mal) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = mal;
    img.src = `data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(copia))}`;
  });
}

/** Dibuja los íconos, los textos y el contador como están en la barra, para que la lente los pueda curvar. */
async function dibujarBarra(barra: HTMLElement): Promise<Fuente | null> {
  await document.fonts?.ready;
  const margen = 16;
  const escala = Math.min(window.devicePixelRatio || 1, NITIDEZ) * (1 + CRECE);
  const caja = barra.getBoundingClientRect();
  if (!caja.width) return null;
  // con el dedo apoyado la barra ya está agrandada: se mide como si no
  const zoom = caja.width / barra.offsetWidth;
  const lugar = (e: Element) => {
    const r = e.getBoundingClientRect();
    return {
      x: (r.left - caja.left) / zoom + margen,
      y: (r.top - caja.top) / zoom + margen,
      w: r.width / zoom,
      h: r.height / zoom,
    };
  };
  const lienzo = document.createElement("canvas");
  lienzo.width = Math.ceil((barra.offsetWidth + margen * 2) * escala);
  lienzo.height = Math.ceil((ALTO + margen * 2) * escala);
  const g = lienzo.getContext("2d", { willReadFrequently: true });
  if (!g) return null;
  g.scale(escala, escala);
  const texto = (e: Element) => {
    const s = getComputedStyle(e);
    const c = lugar(e);
    g.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
    g.fillStyle = s.color;
    g.textAlign = "center";
    const m = g.measureText("x");
    const alto = m.fontBoundingBoxAscent + m.fontBoundingBoxDescent;
    g.fillText(
      e.textContent ?? "",
      c.x + c.w / 2,
      c.y + (c.h - alto) / 2 + m.fontBoundingBoxAscent,
    );
  };
  const iconos = [...barra.querySelectorAll<SVGElement>(".fa-tabbar__icono > svg")];
  const lugares = iconos.map(lugar);
  const imagenes = await Promise.all(
    iconos.map((e, i) => imagen(e, Math.ceil((lugares[i]?.w ?? 24) * escala))),
  );
  imagenes.forEach((img, i) => {
    const c = lugares[i];
    if (c) g.drawImage(img, c.x, c.y, c.w, c.h);
  });
  for (const e of barra.querySelectorAll(".fa-tabbar__texto")) texto(e);
  for (const e of barra.querySelectorAll(".fa-tabbar__n")) {
    const c = lugar(e);
    g.fillStyle = getComputedStyle(e).backgroundColor;
    g.beginPath();
    g.roundRect(c.x, c.y, c.w, c.h, c.h / 2);
    g.fill();
    texto(e);
  }
  const px = g.getImageData(0, 0, lienzo.width, lienzo.height).data;
  for (let i = 0; i < px.length; i += 4) {
    const a = (px[i + 3] as number) / 255;
    px[i] = (px[i] as number) * a;
    px[i + 1] = (px[i + 1] as number) * a;
    px[i + 2] = (px[i + 2] as number) * a;
  }
  return { px, ancho: lienzo.width, alto: lienzo.height, escala, margen };
}

/**
 * Barra de navegación del teléfono, como la de iOS: una cápsula de vidrio que flota sobre el contenido, con una
 * pastilla detrás de la opción activa. Al apoyar el dedo, la barra crece apenas y la pastilla se levanta como una
 * lente que agranda y curva lo que tiene debajo (`lente.ts`); sigue al dedo y, al soltar, entra en esa opción.
 */
export function TabBar({ items, active, onSelect, "aria-label": label }: TabBarProps) {
  const barra = useRef<HTMLDivElement>(null);
  const capa = useRef<HTMLDivElement>(null);
  const pastilla = useRef<HTMLSpanElement>(null);
  const lente = useRef<HTMLCanvasElement>(null);
  const cuadroDeLente = useRef<ImageData | null>(null);
  const fuente = useRef<{ clave: string; f: Fuente | null; tono: Rgb; pagina: Rgb } | null>(null);
  // lo que se mueve va por afuera de React: un cuadro por vez, directo a los estilos
  const mov = useRef({ x: { x: -1, v: 0 }, p: { x: 0, v: 0 }, cuadro: 0, antes: 0 });
  const gesto = useRef<{ id: number; x: number; de: number; corrido: boolean } | null>(null);
  const dedo = useRef<number | null>(null);
  const toque = useRef({ desde: 0, hasta: 0, vivo: false });
  // la pastilla sale apenas soltás, sin esperar a que la pantalla nueva termine de bajar
  const [destino, setDestino] = useState<string | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: al cambiar la pantalla ya llegó
  useEffect(() => setDestino(null), [active]);
  const elegida = items.findIndex((i) => i.id === (destino ?? active));
  const actual = useRef(elegida);
  actual.current = elegida;

  function anchoPastilla() {
    const libre = (barra.current?.offsetWidth ?? 0) - AIRE * 2;
    return Math.min(PASTILLA.ancho, (libre * PASTILLA.paso) / (items.length - 1 + PASTILLA.paso));
  }
  /** El centro de cada opción: la primera y la última dejan lugar justo para la pastilla. */
  function centro(i: number) {
    const ancho = barra.current?.offsetWidth ?? 0;
    const punta = AIRE + anchoPastilla() / 2;
    return punta + (i * (ancho - punta * 2)) / Math.max(items.length - 1, 1);
  }
  function cercana(x: number) {
    const paso = centro(1) - centro(0);
    return Math.min(items.length - 1, Math.max(0, Math.round((x - centro(0)) / paso)));
  }

  function preparar() {
    const el = barra.current;
    if (!el?.offsetWidth) return;
    const s = getComputedStyle(el);
    const clave = [
      el.offsetWidth,
      s.color,
      s.getPropertyValue("--tab-tono"),
      window.devicePixelRatio,
      el.textContent,
    ].join("|");
    if (fuente.current?.clave === clave) return;
    const nueva = {
      clave,
      f: null as Fuente | null,
      tono: rgb(s.getPropertyValue("--tab-tono")),
      pagina: rgb(s.getPropertyValue("--tab-pagina")),
    };
    fuente.current = nueva;
    dibujarBarra(el).then(
      (f) => {
        nueva.f = f;
        if (mov.current.p.x > 0) andar();
      },
      () => undefined,
    );
  }

  /** Pone todo en su lugar según la posición `x` y lo levantada que está la lente (`p`, de 0 a 1). */
  function pintar() {
    const el = barra.current;
    const lz = lente.current;
    if (!el || !capa.current || !pastilla.current || !lz) return;
    const { x, p } = mov.current;
    const k = p.x;
    const base = anchoPastilla();
    const ancho = base + LENTE.mas * k;
    const alto = mezcla(PASTILLA.alto, LENTE.alto, k);
    el.style.setProperty("--p", k.toFixed(4));
    const ps = pastilla.current.style;
    ps.width = `${ancho}px`;
    ps.height = `${alto}px`;
    ps.transform = `translate(${x.x - ancho / 2}px, ${(ALTO - alto) / 2}px)`;
    const fu = fuente.current;
    const ver = k > 0.01 && !!fu?.f;
    lz.style.visibility = ver ? "visible" : "hidden";
    // lo que queda debajo de la lente no se dibuja dos veces
    capa.current.style.clipPath = ver
      ? `path(evenodd, "M-30 -30H${el.offsetWidth + 30}V${ALTO + 30}H-30Z${capsula(x.x, ALTO / 2, ancho - 1, alto - 1)}")`
      : "";
    if (!ver || !fu?.f) return;
    const cw = Math.ceil(base + LENTE.mas) + 3;
    const ch = LENTE.alto + 3;
    const w = Math.round(cw * fu.f.escala);
    const h = Math.round(ch * fu.f.escala);
    if (lz.width !== w || lz.height !== h) {
      lz.width = w;
      lz.height = h;
    }
    const g = lz.getContext("2d");
    if (!g) return;
    lz.style.width = `${cw}px`;
    lz.style.height = `${ch}px`;
    lz.style.transform = `translate(${x.x - cw / 2}px, ${(ALTO - ch) / 2}px)`;
    let img = cuadroDeLente.current;
    if (img?.width !== w || img.height !== h) {
      img = g.createImageData(w, h);
      cuadroDeLente.current = img;
    }
    const oscuro = fu.tono[0] < 128;
    dibujarLente(img.data, w, h, fu.f.escala, fu.f, {
      cx: x.x,
      ancho,
      alto,
      fuerza: k,
      barra: { ancho: el.offsetWidth, alto: ALTO },
      tono: fu.tono,
      pagina: fu.pagina,
      luz: oscuro ? 0.42 : 0.9,
      contorno: oscuro ? 0.7 : 0.22,
    });
    g.putImageData(img, 0, 0);
  }

  function andar() {
    const m = mov.current;
    if (m.cuadro) return;
    m.antes = performance.now();
    const cuadro = (ahora: number) => {
      const dt = Math.min(Math.max(ahora - m.antes, 0) / 1000, 0.032);
      m.antes = ahora;
      const meta = dedo.current ?? centro(Math.max(actual.current, 0));
      const t = toque.current;
      const lejos = Math.abs(m.x.x - meta) > 5;
      if (!gesto.current && !lejos && ahora - t.desde > MINIMO) t.vivo = false;
      const alza = t.vivo && !reducedMotion() ? 1 : 0;
      resorte(m.x, meta, gesto.current?.corrido ? 55 : 24, dt);
      resorte(m.p, alza, alza ? 30 : 24, dt);
      const quieta =
        !gesto.current &&
        !t.vivo &&
        Math.abs(m.x.x - meta) < 0.1 &&
        Math.abs(m.x.v) < 2 &&
        m.p.x < 0.004;
      if (quieta) {
        m.x = { x: meta, v: 0 };
        m.p = { x: 0, v: 0 };
      }
      pintar();
      m.cuadro = quieta ? 0 : requestAnimationFrame(cuadro);
    };
    m.cuadro = requestAnimationFrame(cuadro);
  }

  // al entrar y al cambiar el ancho va derecho a su lugar; al cambiar de pantalla, se desliza
  // biome-ignore lint/correctness/useExhaustiveDependencies: las funciones leen todo de los refs
  useLayoutEffect(() => {
    const el = barra.current;
    if (!el) return;
    const medir = () => {
      if (!gesto.current && !toque.current.vivo) {
        mov.current.x = { x: centro(Math.max(actual.current, 0)), v: 0 };
        pintar();
      }
      preparar();
    };
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    const m = mov.current;
    return () => {
      ro.disconnect();
      cancelAnimationFrame(m.cuadro);
      m.cuadro = 0;
    };
  }, []);
  // biome-ignore lint/correctness/useExhaustiveDependencies: idem
  useEffect(() => {
    if (reducedMotion()) mov.current.x = { x: centro(Math.max(elegida, 0)), v: 0 };
    preparar();
    andar();
  }, [elegida, items]);

  function down(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || gesto.current) return;
    const el = barra.current;
    if (!el) return;
    preparar();
    const caja = el.getBoundingClientRect();
    const i = cercana(((e.clientX - caja.left) * el.offsetWidth) / caja.width);
    gesto.current = { id: e.pointerId, x: e.clientX, de: centro(i), corrido: false };
    dedo.current = centro(i);
    toque.current = { desde: performance.now(), hasta: 0, vivo: true };
    e.currentTarget.setPointerCapture(e.pointerId);
    andar();
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const g = gesto.current;
    if (!g || g.id !== e.pointerId) return;
    const corre = e.clientX - g.x;
    if (!g.corrido && Math.abs(corre) < UMBRAL) return;
    g.corrido = true;
    dedo.current = Math.min(centro(items.length - 1), Math.max(centro(0), g.de + corre));
  }
  function soltar(e: PointerEvent<HTMLDivElement>, entra: boolean) {
    const g = gesto.current;
    if (!g || g.id !== e.pointerId) return;
    const item = items[cercana(dedo.current ?? g.de)];
    const lejos = (barra.current?.getBoundingClientRect().top ?? 0) - e.clientY > LEJOS;
    gesto.current = null;
    dedo.current = null;
    toque.current.hasta = performance.now();
    if (!entra || lejos || !item) return;
    if (item.id !== active) {
      actual.current = items.indexOf(item);
      setDestino(item.id);
    }
    onSelect(item);
  }
  /** El click que sigue al dedo ya se resolvió al soltar; el del teclado o el de un lector de pantalla entra acá. */
  function click(e: MouseEvent) {
    if (e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    if (performance.now() - toque.current.hasta < 400) return;
    const id = (e.target as HTMLElement).closest("a")?.dataset.id;
    const item = items.find((i) => i.id === id);
    if (!item) return;
    if (item.id !== active) setDestino(item.id);
    onSelect(item);
  }

  return (
    <nav className="fa-tabbar" aria-label={label}>
      {/* biome-ignore lint/a11y/noStaticElementInteractions: los links de adentro son los que se tocan */}
      <div
        ref={barra}
        className="fa-tabbar__barra"
        style={{ "--n": items.length } as CSSProperties}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={(e) => soltar(e, true)}
        onPointerCancel={(e) => soltar(e, false)}
        onClickCapture={click}
        onContextMenu={(e) => gesto.current && e.preventDefault()}
      >
        <span className="fa-tabbar__vidrio" aria-hidden="true" />
        <span ref={pastilla} className="fa-tabbar__pastilla" aria-hidden="true" />
        <div ref={capa} className="fa-tabbar__capa">
          {items.map((it) => (
            <Link
              key={it.id}
              to={it.to}
              data-id={it.id}
              draggable={false}
              className="fa-tabbar__item"
              aria-current={it.id === active ? "page" : undefined}
              aria-label={it.badge ? `${it.label}, ${it.badge}` : undefined}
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
        <span aria-hidden="true">
          <canvas ref={lente} className="fa-tabbar__lente" />
        </span>
      </div>
    </nav>
  );
}
