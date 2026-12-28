import { type CSSProperties, isValidElement, type ReactNode } from "react";
import { Button, ButtonLink } from "./Button";
import { Icon, type IconName } from "./Icon";
import { Illustration, type IllustrationName } from "./Illustration";
import { cx } from "./util";

const SKEL_W = [62, 44, 71, 38, 56, 67, 49, 41];

export interface SkeletonProps {
  kind?: "block" | "text" | "label" | "title" | "amount-xl" | "amount-sm" | "table" | "chart";
  width?: number | string;
  height?: number | string;
  radius?: number | string;
  /** text: cuántas líneas (la última, más corta). */
  lines?: number;
  /** table: filas y anchos de columna; la última va a la derecha, como un monto. */
  rows?: number;
  columns?: (number | string)[];
  head?: boolean;
  /** chart: cuántas etiquetas en el eje. */
  labels?: number;
  className?: string;
  style?: CSSProperties;
}

/** Bloque gris con la forma de lo que está cargando. Late lento, solo opacidad. */
export function Skeleton(p: SkeletonProps) {
  const kind = p.kind || "block";
  const st: CSSProperties = {
    ...(p.width != null ? { width: p.width } : null),
    ...(p.height != null ? { height: p.height } : null),
    ...(p.radius != null ? { borderRadius: p.radius } : null),
    ...p.style,
  };
  if (kind === "table") {
    const cols = p.columns || ["1fr", 180];
    const tpl = cols.map((c) => (typeof c === "number" ? `${c}px` : c)).join(" ");
    const last = cols.length - 1;
    return (
      <div className={cx("fa-skel-table", p.className)} style={st} aria-hidden="true">
        {p.head !== false && (
          <div className="fa-skel-row is-head" style={{ gridTemplateColumns: tpl }}>
            {cols.map((c, j) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: columnas de relleno
              <span key={`${c}-${j}`} className={cx("fa-skel-cell", j === last && "is-end")}>
                <span className="fa-skel" style={{ width: 48 }} />
              </span>
            ))}
          </div>
        )}
        {Array.from({ length: p.rows || 5 }, (_, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: filas de relleno
          <div key={i} className="fa-skel-row" style={{ gridTemplateColumns: tpl }}>
            {cols.map((c, j) => {
              const w = j === last ? 30 + ((i * 7) % 4) * 10 : SKEL_W[(i + j * 3) % SKEL_W.length];
              return (
                // biome-ignore lint/suspicious/noArrayIndexKey: columnas de relleno
                <span key={`${c}-${j}`} className={cx("fa-skel-cell", j === last && "is-end")}>
                  <span className="fa-skel" style={{ width: `${w}%` }} />
                </span>
              );
            })}
          </div>
        ))}
      </div>
    );
  }
  if (kind === "chart") {
    return (
      <div
        className={cx("fa-skel-chart", p.className)}
        style={{ height: p.height || 240, ...p.style }}
        aria-hidden="true"
      >
        <div className="fa-skel-chart__plot">
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className="fa-skel-chart__grid" />
          ))}
          <svg
            className="fa-skel fa-skel-chart__area"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path d="M0 78C8 74 12 80 20 70S34 60 42 64 56 50 64 52 78 36 86 40 96 30 100 28V100H0Z" />
          </svg>
        </div>
        <div className="fa-skel-chart__axis">
          {Array.from({ length: p.labels || 12 }, (_, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: etiquetas de relleno
            <span key={i} className="fa-skel" />
          ))}
        </div>
      </div>
    );
  }
  if (kind === "text") {
    const n = p.lines || 1;
    return (
      <span className={cx("fa-skel-text", p.className)} style={p.style} aria-hidden="true">
        {Array.from({ length: n }, (_, k) => (
          <span
            // biome-ignore lint/suspicious/noArrayIndexKey: líneas de relleno
            key={k}
            className="fa-skel fa-skel--text"
            style={{ width: k === n - 1 && n > 1 ? "60%" : p.width || "100%" }}
          />
        ))}
      </span>
    );
  }
  return (
    <span
      className={cx("fa-skel", kind !== "block" && `fa-skel--${kind}`, p.className)}
      style={st}
      aria-hidden="true"
    />
  );
}

/** Zona que carga: se muestra recién a los 300 ms y la anuncia a lectores de pantalla con `label`. */
export function Loading({
  label,
  className,
  style,
  children,
}: {
  label?: string;
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
}) {
  return (
    <div className={cx("fa-loading", className)} style={style} role="status" aria-busy="true">
      <span className="fa-sr">{label || "Cargando"}</span>
      {children}
    </div>
  );
}

export interface EmptyAction {
  label: string;
  icon?: IconName;
  variant?: "primary" | "secondary" | "ghost";
  size?: "sm" | "md";
  onClick?: () => void;
  /** Ruta de la app («/movimientos»). */
  to?: string;
  /** La sección de esa pantalla («integ»). */
  hash?: string;
}

function emptyAction(a: ReactNode | EmptyAction, i: number, page: boolean): ReactNode {
  if (!a || isValidElement(a) || typeof a !== "object" || !("label" in a)) return a as ReactNode;
  const variant = a.variant || "secondary";
  const size = a.size || (page ? "md" : "sm");
  if (a.to)
    return (
      <ButtonLink key={i} to={a.to} hash={a.hash} variant={variant} size={size} icon={a.icon}>
        {a.label}
      </ButtonLink>
    );
  return (
    <Button key={i} variant={variant} size={size} icon={a.icon} onClick={a.onClick}>
      {a.label}
    </Button>
  );
}

export interface EmptyStateProps {
  /** `section` (por defecto): una línea con su acción. `page`: pantalla entera con dibujo. */
  size?: "section" | "page";
  tone?: "neutral" | "error";
  /** En section va en tinta al principio de la línea; en page es el título. */
  title?: ReactNode;
  children?: ReactNode;
  illustration?: IllustrationName;
  /** Las iniciales de dos personas, en el dibujo «grupo». */
  initials?: readonly [string, string];
  /** section: ícono al principio. Con tone error, `close-circle`. */
  icon?: IconName;
  /** Botones: elementos o datos `{ label, icon, variant, onClick | to }`. */
  actions?: ReactNode | EmptyAction | EmptyAction[];
  className?: string;
  style?: CSSProperties;
}

/** Vacío o error, en una sección (una línea) o en una pantalla entera (dibujo, título, bajada y acciones). */
export function EmptyState(p: EmptyStateProps) {
  const page = p.size === "page";
  const err = p.tone === "error";
  const icon = p.icon || (err && !page ? "close-circle" : undefined);
  const actions = p.actions == null ? [] : Array.isArray(p.actions) ? p.actions : [p.actions];
  return (
    <div
      className={cx(
        "fa-empty",
        page ? "fa-empty--page" : "fa-empty--section",
        err && "is-error",
        !page && !!icon && "has-icon",
        p.className,
      )}
      style={p.style}
      role={err ? "alert" : undefined}
    >
      {page && p.illustration && <Illustration name={p.illustration} initials={p.initials} />}
      {page ? (
        <>
          {p.title && <h2 className="fa-empty__title">{p.title}</h2>}
          {p.children && <p className="fa-empty__text">{p.children}</p>}
        </>
      ) : (
        <p className="fa-empty__text">
          {icon && <Icon name={icon} size={18} className="fa-empty__icon" />}
          <span>
            {p.title && <span className="fa-empty__lead">{p.title}</span>}
            {p.title && p.children ? " " : null}
            {p.children}
          </span>
        </p>
      )}
      {actions.length > 0 && (
        <div className="fa-empty__actions">
          {actions.map((a, i) => emptyAction(a as ReactNode | EmptyAction, i, page))}
        </div>
      )}
    </div>
  );
}

export interface NoticeProps {
  message?: ReactNode;
  children?: ReactNode;
  tone?: "neutral" | "error";
  icon?: IconName;
  action?: { label: string; onClick: () => void };
  className?: string;
  style?: CSSProperties;
}

/** Aviso de una línea junto a un dato: precios de hace un rato, una integración que no responde. */
export function Notice(p: NoticeProps) {
  const err = p.tone === "error";
  return (
    <p
      className={cx("fa-notice", err && "is-error", p.className)}
      style={p.style}
      role={err ? "alert" : "status"}
    >
      <Icon
        name={p.icon || (err ? "close-circle" : "clock-circle")}
        size={16}
        className="fa-notice__icon"
      />
      <span className="fa-notice__msg">{p.children || p.message}</span>
      {p.action && (
        <button type="button" className="fa-notice__action" onClick={p.action.onClick}>
          {p.action.label}
        </button>
      )}
    </p>
  );
}
