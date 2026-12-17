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

interface LayerProps {
  open: boolean;
  onClose: () => void;
  ms: number;
  place?: "right";
  autoFocus?: boolean;
  className: string;
  style?: CSSProperties;
  children: (closing: boolean) => ReactNode;
}

/**
 * Capa modal sobre Radix Dialog (foco atrapado, Esc, scroll bloqueado, portal), con la animación del design system:
 * entra, y al cerrar se queda montada lo que dura la salida.
 */
function Layer({ open, onClose, ms, place, autoFocus, className, style, children }: LayerProps) {
  const pr = usePresence(open, ms);
  const content = useRef<HTMLDivElement>(null);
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
            ref={content}
            className={className}
            style={style}
            aria-describedby={undefined}
            onOpenAutoFocus={(e) => {
              e.preventDefault();
              const el = content.current;
              if (!el) return;
              const first = autoFocus
                ? el.querySelector<HTMLElement>("[data-autofocus], input, select, textarea")
                : null;
              (first || el).focus({ preventScroll: true });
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
  autoFocus?: boolean;
  children?: ReactNode;
}

/** Solo para lo irreversible; lo demás va en un Sheet. */
export function Modal(p: ModalProps) {
  return (
    <Layer
      open={p.open}
      onClose={p.onClose}
      ms={180}
      autoFocus={p.autoFocus}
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
  eyebrow?: ReactNode;
  description?: ReactNode;
  icon?: IconName;
  /** Botones de la derecha (Cancelar, Guardar). */
  footer?: ReactNode;
  /** Abajo a la izquierda: Borrar. */
  footerStart?: ReactNode;
  width?: number;
  autoFocus?: boolean;
  children?: ReactNode;
}

/** Panel lateral: entra desde la derecha en escritorio y desde abajo en el teléfono. */
export function Sheet(p: SheetProps) {
  return (
    <Layer
      open={p.open}
      onClose={p.onClose}
      ms={280}
      place="right"
      autoFocus={p.autoFocus}
      className="fa-sheet"
      style={p.width ? { width: `${p.width}px` } : undefined}
    >
      {() => (
        <>
          <div className="fa-sheet__bar">
            {p.eyebrow ? <div className="fa-sheet__eyebrow">{p.eyebrow}</div> : <span />}
            <Button
              variant="ghost"
              size="sm"
              iconOnly
              icon="close"
              aria-label="Cerrar"
              onClick={p.onClose}
            />
          </div>
          <ScrollArea className="fa-sheet__scroll" viewportClassName="fa-sheet__body">
            <div className="fa-sheet__head">
              {p.icon && (
                <span className="fa-sheet__icon">
                  <Icon name={p.icon} size={22} />
                </span>
              )}
              <div className="fa-sheet__titles">
                <Dialog.Title className="fa-sheet__title">{p.title}</Dialog.Title>
                {p.description && <p className="fa-sheet__desc">{p.description}</p>}
              </div>
            </div>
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
