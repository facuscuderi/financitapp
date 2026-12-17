import { Link, type LinkProps } from "@tanstack/react-router";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Icon, type IconName } from "./Icon";
import { cx } from "./util";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

interface Look {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: IconName;
  iconRight?: IconName;
  iconOnly?: boolean;
  kbd?: string;
  /** Ghost que borra: al pasar, velo rojo tenue (`--destructive-hover`). */
  destructive?: boolean;
}

function look(l: Look, className?: string) {
  const variant = l.variant || "secondary";
  const size = l.size || "md";
  return {
    className: cx(
      "fa-btn",
      `fa-btn--${variant}`,
      `fa-btn--${size}`,
      l.iconOnly && "fa-btn--icon",
      l.iconRight && "has-icon-r",
      l.destructive && "is-destructive",
      className,
    ),
    iconSize: size === "lg" ? 20 : size === "sm" ? 16 : 18,
  };
}

function inner(l: Look, iconSize: number, children: ReactNode) {
  return (
    <>
      {l.icon && <Icon name={l.icon} size={iconSize} />}
      {l.iconOnly ? null : children}
      {l.iconRight && <Icon name={l.iconRight} size={iconSize} />}
      {l.kbd && <kbd className="fa-kbd">{l.kbd}</kbd>}
    </>
  );
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, Look {}

export function Button({
  variant,
  size,
  icon,
  iconRight,
  iconOnly,
  kbd,
  destructive,
  className,
  children,
  type = "button",
  ...rest
}: ButtonProps) {
  const l = { variant, size, icon, iconRight, iconOnly, kbd, destructive };
  const { className: cls, iconSize } = look(l, className);
  return (
    <button type={type} {...rest} className={cls}>
      {inner(l, iconSize, children)}
    </button>
  );
}

export type ButtonLinkProps = LinkProps &
  Look & { className?: string; children?: ReactNode; "aria-label"?: string };

/** El mismo botón, como link a otra pantalla. */
export function ButtonLink({
  variant,
  size,
  icon,
  iconRight,
  iconOnly,
  kbd,
  destructive,
  className,
  children,
  ...rest
}: ButtonLinkProps) {
  const l = { variant, size, icon, iconRight, iconOnly, kbd, destructive };
  const { className: cls, iconSize } = look(l, className);
  return (
    <Link {...rest} className={cls}>
      {inner(l, iconSize, children)}
    </Link>
  );
}

export interface TagProps {
  children: ReactNode;
  /** Ancho fijo de 52 px: cuotas y fechas que encabezan una fila. */
  fixed?: boolean;
  className?: string;
}

/** Etiqueta (tipo, cuota, fecha, contador): borde fino, sin relleno, texto gris claro. */
export function Tag({ children, fixed, className }: TagProps) {
  return <span className={cx("fa-tag", fixed && "is-fixed", className)}>{children}</span>;
}
