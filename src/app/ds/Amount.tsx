import { Fragment, type ReactNode } from "react";
import { MINUS, NB, splitNumber } from "./format";
import { Icon, type IconName } from "./Icon";
import { cx } from "./util";

/** `auto`: verde si suma, rojo si resta. `gain`: solo lo positivo va en verde. */
export type Tone = "neutral" | "auto" | "gain" | "up" | "down";

function resolveTone(tone: Tone, value: number): "neutral" | "up" | "down" {
  if (tone === "auto") return value > 0 ? "up" : value < 0 ? "down" : "neutral";
  if (tone === "gain") return value > 0 ? "up" : "neutral";
  return tone;
}

// Los separadores van en su ancho natural aunque la cifra sea tabular.
function withSeps(str: string): ReactNode[] {
  const out: ReactNode[] = [];
  let n = 0;
  for (const chunk of str.split(".")) {
    if (n)
      out.push(
        <span key={`s${n}`} className="fa-sep">
          .
        </span>,
      );
    out.push(<Fragment key={`c${n}`}>{chunk}</Fragment>);
    n++;
  }
  return out;
}

export interface AmountProps {
  value: number;
  /** `null` para sin moneda; por defecto `$`. */
  currency?: string | null;
  unit?: string;
  decimals?: number;
  sign?: "auto" | "always";
  tone?: Tone;
  /** xl (48 px, el número grande de la pantalla), lg, md o sm (hereda el tamaño). */
  size?: "xl" | "lg" | "md" | "sm";
  tabular?: boolean;
  fadeCents?: boolean;
  className?: string;
}

/** Cualquier importe: formato argentino, centavos más chicos y al 60 %. */
export function Amount({
  value,
  currency,
  unit,
  decimals = 2,
  sign: signMode,
  tone = "neutral",
  size = "md",
  tabular,
  fadeCents,
  className,
}: AmountProps) {
  const parts = splitNumber(value, decimals);
  const sign = parts.neg ? MINUS + NB : signMode === "always" && value > 0 ? `+${NB}` : "";
  const cur = currency === null || currency === "" ? null : currency || "$";
  const fade = fadeCents ?? !unit;
  const dec = decimals ? (
    <>
      <span className="fa-sep">,</span>
      {parts.dec}
    </>
  ) : null;
  return (
    <span
      className={cx(
        "fa-amount",
        `fa-amount--${size}`,
        `fa-tone--${resolveTone(tone, value)}`,
        tabular && "is-tabular",
        className,
      )}
    >
      {sign}
      {cur ? cur + NB : null}
      {withSeps(parts.int)}
      {dec ? fade ? <span className="fa-cents">{dec}</span> : dec : null}
      {unit ? NB + unit : null}
    </span>
  );
}

export interface StatProps {
  label: ReactNode;
  value: number;
  currency?: string | null;
  unit?: string;
  decimals?: number;
  icon?: IconName;
  delta?: number;
  invertDelta?: boolean;
  hint?: ReactNode;
  size?: "xl" | "lg" | "md";
  tone?: Tone;
  className?: string;
}

export function Stat(p: StatProps) {
  return (
    <div className={cx("fa-stat", p.className)}>
      <div className="fa-stat__label">
        {p.icon && <Icon name={p.icon} size={16} />}
        {p.label}
      </div>
      <Amount
        value={p.value}
        currency={p.currency}
        decimals={p.decimals}
        unit={p.unit}
        size={p.size || "lg"}
        tone={p.tone}
      />
      {(p.delta != null || p.hint) && (
        <div className="fa-stat__foot">
          {p.delta != null && (
            <Amount
              value={p.delta}
              currency={null}
              unit="%"
              decimals={1}
              sign="always"
              size="sm"
              tone={
                p.invertDelta ? (p.delta > 0 ? "down" : p.delta < 0 ? "up" : "neutral") : "auto"
              }
            />
          )}
          {p.hint && <span className="fa-stat__hint">{p.hint}</span>}
        </div>
      )}
    </div>
  );
}
