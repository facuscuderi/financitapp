import { type BrandRef, brandOf } from "./Brand";
import { Icon, type IconName } from "./Icon";
import { cx } from "./util";

export interface CheckTileProps {
  label: string;
  icon?: IconName;
  /** Logo en vez de ícono (MODO). */
  brand?: BrandRef;
  checked: boolean;
  onChange: (on: boolean) => void;
  /** No aplica ahora: se ve apagada, en su lugar. */
  disabled?: boolean;
}

/** Casilla del alto de un campo, para un sí o no de un formulario. Se toca entera; dos van en la misma línea. */
export function CheckTile(p: CheckTileProps) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: es un botón con ícono y texto; el patrón ARIA de checkbox alcanza
    <button
      type="button"
      role="checkbox"
      aria-checked={p.checked}
      disabled={p.disabled}
      className={cx("fa-checktile", p.checked && "is-on")}
      onClick={() => p.onChange(!p.checked)}
    >
      {p.brand ? brandOf(p.brand, 18) : p.icon && <Icon name={p.icon} size={18} />}
      <span className="fa-checktile__label">{p.label}</span>
      <span className="fa-checktile__box" aria-hidden="true">
        <Icon name="check" size={12} />
      </span>
    </button>
  );
}
