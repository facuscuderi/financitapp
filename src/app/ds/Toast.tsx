import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from "react";
import { Icon, type IconName } from "./Icon";
import { cx } from "./util";

export interface ToastProps {
  message?: ReactNode;
  children?: ReactNode;
  icon?: IconName;
  /** «Deshacer» después de borrar. */
  action?: { label: string; onClick: () => void };
  onClose?: () => void;
  className?: string;
}

/** Aviso en tinta, abajo al centro. */
export function Toast(p: ToastProps) {
  return (
    <div className={cx("fa-toast", p.className)} role="status">
      {p.icon && <Icon name={p.icon} size={18} className="fa-toast__icon" />}
      <span className="fa-toast__msg">{p.children || p.message}</span>
      {p.action && (
        <button type="button" className="fa-toast__action" onClick={p.action.onClick}>
          {p.action.label}
        </button>
      )}
      {p.onClose && (
        <button type="button" className="fa-toast__x" aria-label="Cerrar aviso" onClick={p.onClose}>
          <Icon name="close" size={16} />
        </button>
      )}
    </div>
  );
}

export function Toaster({ toasts }: { toasts: (ToastProps & { id: string })[] }) {
  return (
    <div className="fa-toaster" aria-live="polite">
      {toasts.map(({ id, ...t }) => (
        <Toast key={id} {...t} />
      ))}
    </div>
  );
}

type ShowToast = (t: Omit<ToastProps, "onClose"> & { duration?: number }) => string;

const ToastContext = createContext<{ show: ShowToast; dismiss: (id: string) => void } | null>(null);

/** Muestra avisos desde cualquier pantalla: `const { show } = useToast(); show({ message, action })`. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<(ToastProps & { id: string })[]>([]);
  const seq = useRef(0);
  const dismiss = useCallback((id: string) => setToasts((l) => l.filter((t) => t.id !== id)), []);
  const show = useCallback<ShowToast>(
    ({ duration, action, ...t }) => {
      seq.current += 1;
      const id = `t${seq.current}`;
      const wrapped = action
        ? {
            ...action,
            onClick: () => {
              action.onClick();
              dismiss(id);
            },
          }
        : undefined;
      setToasts((l) => [...l, { ...t, action: wrapped, id, onClose: () => dismiss(id) }]);
      window.setTimeout(() => dismiss(id), duration ?? (action ? 6000 : 4000));
      return id;
    },
    [dismiss],
  );
  const value = useMemo(() => ({ show, dismiss }), [show, dismiss]);
  return (
    <ToastContext.Provider value={value}>
      {children}
      <Toaster toasts={toasts} />
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast va dentro de <ToastProvider>");
  return ctx;
}
