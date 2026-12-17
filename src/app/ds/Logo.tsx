import { cx } from "./util";

// Logo "Cuotas": anillo de 6 tramos con 4 pagados, siempre en tinta.
function ringSegs(r: number, sw: number, halfGap: number, filled: number, animate?: boolean) {
  const c = 24;
  return Array.from({ length: 6 }, (_, i) => {
    const a0 = ((-90 + i * 60 + halfGap) * Math.PI) / 180;
    const a1 = ((-90 + (i + 1) * 60 - halfGap) * Math.PI) / 180;
    const d = `M${(c + r * Math.cos(a0)).toFixed(2)} ${(c + r * Math.sin(a0)).toFixed(2)}A${r} ${r} 0 0 1 ${(c + r * Math.cos(a1)).toFixed(2)} ${(c + r * Math.sin(a1)).toFixed(2)}`;
    return (
      <path
        // biome-ignore lint/suspicious/noArrayIndexKey: los tramos son fijos
        key={i}
        d={d}
        strokeWidth={sw}
        className={cx("fa-ring__seg", i < filled && "is-on")}
        style={animate && i < filled ? { animationDelay: `${i * 90}ms` } : undefined}
      />
    );
  });
}

export interface MarkProps {
  size?: number;
  animate?: boolean;
  filled?: number;
  label?: string;
  decorative?: boolean;
  className?: string;
}

export function Mark({ size = 32, animate, filled = 4, label, decorative, className }: MarkProps) {
  const small = size <= 20;
  return (
    <svg
      className={cx("fa-ring", animate && "is-anim", className)}
      width={size}
      height={size}
      viewBox="0 0 48 48"
      role={decorative ? undefined : "img"}
      aria-hidden={decorative ? true : undefined}
      aria-label={decorative ? undefined : label || "Financitapp"}
    >
      {ringSegs(15, small ? 6 : 5, small ? 10 : 7, filled, animate)}
    </svg>
  );
}

export function Logo({
  size = 20,
  animate,
  className,
}: {
  size?: number;
  animate?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cx("fa-logo", className)}
      role="img"
      aria-label="Financitapp"
      style={{ gap: `${Math.round(size * 0.4)}px`, fontSize: `${size}px` }}
    >
      <Mark size={Math.round(size * 1.5)} animate={animate} decorative />
      <span className="fa-logo__word" aria-hidden="true">
        financitapp
      </span>
    </span>
  );
}
