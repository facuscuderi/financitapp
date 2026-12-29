import { type KeyboardEvent, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { cx, reducedMotion } from "./util";
import { cap, MES, MES_C, nroDeMes } from "./YearMonths";

// Los meses de una pantalla en el teléfono (DS: MonthStrip): una tira que se desliza y se toca. El elegido queda en el medio.

/** Desde hoy, cuántos meses hay para cada lado. */
const ATRAS = 36;
const ADELANTE = 24;
/** Del elegido para cada lado hay siempre un año más: así se llega a cualquiera. */
const MAS = 12;

const anioDe = (n: number) => Math.floor(n / 12);

export interface MonthStripProps {
  /** Cualquier día del mes elegido. */
  value: Date;
  /** El primer día del mes que tocaste. */
  onChange: (d: Date) => void;
  /** Cuántos meses muestra la pantalla desde `value` (la vista de 5 meses). */
  span?: number;
  "aria-label"?: string;
  className?: string;
}

export function MonthStrip({
  value,
  onChange,
  span = 1,
  "aria-label": etiqueta = "Mes",
  className,
}: MonthStripProps) {
  const tira = useRef<HTMLDivElement>(null);
  const elegido = nroDeMes(value);
  const hoy = nroDeMes(new Date());
  const desde = Math.min(hoy - ATRAS, elegido - MAS);
  const hasta = Math.max(hoy + ADELANTE, elegido + MAS);
  const meses = useMemo(
    () => Array.from({ length: hasta - desde + 1 }, (_, i) => desde + i),
    [desde, hasta],
  );

  // la primera vez, o si aparecieron meses a la izquierda, va derecho: correr desde ahí sería cualquier lado
  const era = useRef<number | null>(null);
  useLayoutEffect(() => {
    centrar(tira.current, elegido - desde, era.current === desde);
    era.current = desde;
  }, [elegido, desde]);
  // con la letra de la app los nombres miden otra cosa
  const lugar = useRef(0);
  lugar.current = elegido - desde;
  useEffect(() => {
    let sigue = true;
    document.fonts?.ready.then(() => sigue && centrar(tira.current, lugar.current, false));
    return () => {
      sigue = false;
    };
  }, []);

  const elegir = (n: number) => onChange(new Date(anioDe(n), n - anioDe(n) * 12, 1));
  function tecla(e: KeyboardEvent) {
    const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    elegir(elegido + d);
    (tira.current?.children[elegido + d - desde] as HTMLElement | undefined)?.focus({
      preventScroll: true,
    });
  }

  return (
    // biome-ignore lint/a11y/useSemanticElements: grupo de botones, no un formulario
    <div
      ref={tira}
      className={cx("fa-monthstrip", className)}
      role="group"
      aria-label={etiqueta}
      onKeyDown={tecla}
    >
      {meses.map((n) => {
        const anio = anioDe(n);
        const m = n - anio * 12;
        const es = n === elegido;
        return (
          <button
            key={n}
            type="button"
            className={n > elegido && n < elegido + span ? "is-in" : undefined}
            aria-label={`${cap(MES[m] ?? "")} ${anio}`}
            aria-current={es || undefined}
            tabIndex={es ? 0 : -1}
            onClick={() => elegir(n)}
          >
            <span>
              {cap(MES_C[m] ?? "")}
              {/* el año, donde cambia; y en el elegido, si no es este */}
              {(m === 0 || (es && anio !== anioDe(hoy))) && ` ${String(anio).slice(-2)}`}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function centrar(tira: HTMLElement | null, i: number, suave: boolean) {
  const b = tira?.children[i] as HTMLElement | undefined;
  if (!tira || !b) return;
  tira.scrollTo({
    left: b.offsetLeft - (tira.clientWidth - b.offsetWidth) / 2,
    behavior: suave && !reducedMotion() ? "smooth" : "instant",
  });
}
