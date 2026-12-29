import { Dialog } from "radix-ui";
import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from "react";
import { Button } from "./Button";
import { Icon, type IconName } from "./Icon";
import { ScrollArea } from "./ScrollArea";
import { cx, reducedMotion } from "./util";

/** Mantiene montado un panel mientras corre su animación de salida. */
function usePresence(open: boolean, ms: number) {
  const [mounted, setMounted] = useState(open);
  useEffect(() => {
    if (open) {
      setMounted(true);
      return;
    }
    if (reducedMotion()) {
      setMounted(false);
      return;
    }
    const t = window.setTimeout(() => setMounted(false), ms);
    return () => window.clearTimeout(t);
  }, [open, ms]);
  return { show: open || mounted, closing: !open && mounted };
}

const CAMPOS = ":is(input, textarea, .fa-select__trigger):not(:disabled)";

/**
 * Todo panel o modal abre con su primer campo listo para escribir: el cursor va al final del texto que ya tenga y
 * un número queda seleccionado, así lo que escribís lo pisa (al final de «100.000,00» no entra un dígito más). Las tabs
 * de arriba no son un campo. Sin campos, el foco queda en el panel.
 */
function enfocarPrimero(panel: HTMLElement) {
  const campo = panel.querySelector<HTMLElement>(CAMPOS);
  (campo ?? panel).focus({ preventScroll: true });
  if (campo instanceof HTMLInputElement || campo instanceof HTMLTextAreaElement) {
    const fin = campo.value.length;
    campo.setSelectionRange(/decimal|numeric/.test(campo.inputMode) ? 0 : fin, fin);
  } else if (campo) {
    // una lista o una fecha no tienen cursor: se marca su borde hasta que el foco se va
    campo.dataset.foco = "";
    campo.addEventListener("blur", () => delete campo.dataset.foco, { once: true });
  }
}

interface LayerProps {
  open: boolean;
  onClose: () => void;
  ms: number;
  place?: "right";
  className: string;
  style?: CSSProperties;
  children: (closing: boolean) => ReactNode;
}

/**
 * Capa modal sobre Radix Dialog (foco atrapado, Esc, scroll bloqueado, portal), con la animación del design system:
 * entra, y al cerrar se queda montada lo que dura la salida.
 */
function Layer({ open, onClose, ms, place, className, style, children }: LayerProps) {
  const pr = usePresence(open, ms);
  // en el teléfono el panel también se cierra arrastrándolo para abajo. Va por estado: el portal lo monta un paso después
  const [panel, setPanel] = useState<HTMLDivElement | null>(null);
  const cerrar = useRef(onClose);
  cerrar.current = onClose;
  useEffect(() => {
    if (!panel || !place) return;
    let soltar: (() => void) | undefined;
    let sigue = true;
    // baja aparte: no hace falta hasta abrir el primer panel
    void import("./bajar")
      .then((m) => {
        if (sigue) soltar = m.arrastrarParaCerrar(panel, () => cerrar.current());
      })
      .catch(() => {});
    return () => {
      sigue = false;
      soltar?.();
    };
  }, [panel, place]);
  if (!pr.show) return null;
  return (
    <Dialog.Root
      open
      onOpenChange={(o) => {
        if (!o && open) onClose();
      }}
    >
      <Dialog.Portal>
        <div
          className={cx("fa-overlay", place && `fa-overlay--${place}`, pr.closing && "is-closing")}
        >
          <Dialog.Overlay className="fa-scrim" />
          <Dialog.Content
            ref={setPanel}
            className={className}
            style={style}
            aria-describedby={undefined}
            onOpenAutoFocus={(e) => {
              e.preventDefault();
              enfocarPrimero(e.currentTarget as HTMLElement);
            }}
            onEscapeKeyDown={(e) => {
              // con una lista abierta, Esc cierra la lista primero
              if (document.querySelector(".fa-float")) e.preventDefault();
            }}
          >
            {children(pr.closing)}
          </Dialog.Content>
        </div>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  footer?: ReactNode;
  size?: "sm" | "md" | "lg";
  children?: ReactNode;
}

/** Para lo irreversible, algo corto encima de un panel y conectar algo de afuera; lo demás va en un Sheet. */
export function Modal(p: ModalProps) {
  return (
    <Layer
      open={p.open}
      onClose={p.onClose}
      ms={180}
      className={cx("fa-modal", `fa-modal--${p.size || "md"}`)}
    >
      {() => (
        <>
          <div className="fa-modal__head">
            <div>
              <Dialog.Title className="fa-modal__title">{p.title}</Dialog.Title>
              {p.description && <p className="fa-modal__desc">{p.description}</p>}
            </div>
            <Button
              variant="ghost"
              size="sm"
              iconOnly
              icon="close"
              aria-label="Cerrar"
              onClick={p.onClose}
            />
          </div>
          <ScrollArea className="fa-modal__scroll" viewportClassName="fa-modal__body">
            {p.children}
          </ScrollArea>
          {p.footer && <div className="fa-modal__foot">{p.footer}</div>}
        </>
      )}
    </Layer>
  );
}

export interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  /** Una línea en gris debajo del título; solo si dice algo que el título no dice. */
  description?: ReactNode;
  /** Botones de la derecha (Cancelar, Guardar). */
  footer?: ReactNode;
  /** Abajo a la izquierda: Borrar. */
  footerStart?: ReactNode;
  width?: number;
  children?: ReactNode;
}

/** Panel lateral: entra desde la derecha en escritorio y desde abajo en el teléfono, donde se cierra arrastrándolo. */
export function Sheet(p: SheetProps) {
  return (
    <Layer
      open={p.open}
      onClose={p.onClose}
      ms={280}
      place="right"
      className="fa-sheet"
      style={p.width ? { width: `${p.width}px` } : undefined}
    >
      {() => (
        <>
          <div className="fa-sheet__bar">
            <Dialog.Title className="fa-sheet__title">{p.title}</Dialog.Title>
            <Button
              variant="ghost"
              size="sm"
              iconOnly
              icon="close"
              aria-label="Cerrar"
              onClick={p.onClose}
            />
          </div>
          {p.description && <p className="fa-sheet__desc">{p.description}</p>}
          <ScrollArea className="fa-sheet__scroll" viewportClassName="fa-sheet__body">
            {p.children}
          </ScrollArea>
          {(p.footer || p.footerStart) && (
            <div className={cx("fa-sheet__foot", !!p.footerStart && "has-start")}>
              {p.footerStart && <div className="fa-sheet__footstart">{p.footerStart}</div>}
              <div className="fa-sheet__footend">{p.footer}</div>
            </div>
          )}
        </>
      )}
    </Layer>
  );
}

/** Bloque con título chico dentro de un Sheet o un Modal. */
export function Section({
  title,
  action,
  className,
  children,
}: {
  title?: ReactNode;
  action?: ReactNode;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <section className={cx("fa-section", className)}>
      {(title || action) && (
        <header className="fa-section__head">
          <h3 className="fa-section__title">{title}</h3>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

/** Lista de datos: etiqueta a la izquierda, valor a la derecha («Así queda»). */
export function Details({
  items,
  className,
}: {
  items: { label: string; value: ReactNode; icon?: IconName }[];
  className?: string;
}) {
  return (
    <dl className={cx("fa-details", className)}>
      {items.map((it) => (
        <div key={it.label} className="fa-details__row">
          <dt>
            {it.icon && <Icon name={it.icon} size={16} />}
            {it.label}
          </dt>
          <dd>{it.value}</dd>
        </div>
      ))}
    </dl>
  );
}
