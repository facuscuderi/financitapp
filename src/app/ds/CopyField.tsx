import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { Button } from "./Button";
import { cx } from "./util";

/** Copiar al portapapeles; `copied` es lo último copiado, por un momento, para confirmarlo en el mismo botón. */
export function useCopy() {
  const [copied, setCopied] = useState<string | null>(null);
  const reloj = useRef(0);
  useEffect(() => () => window.clearTimeout(reloj.current), []);
  const copy = useCallback(async (texto: string): Promise<boolean> => {
    try {
      await navigator.clipboard.writeText(texto);
    } catch {
      return false;
    }
    window.clearTimeout(reloj.current);
    setCopied(texto);
    reloj.current = window.setTimeout(() => setCopied(null), 1600);
    return true;
  }, []);
  return { copied, copy };
}

export interface CopyFieldProps {
  label: ReactNode;
  value: string;
  /** Lo que copia, para lectores de pantalla («Copiar el remitente»). */
  copyLabel: string;
  copied?: boolean;
  onCopy: () => void;
}

/** Un dato para copiar (un email, un código): se lee entero, y si no entra baja de renglón. */
export function CopyField({ label, value, copyLabel, copied, onCopy }: CopyFieldProps) {
  const arroba = value.indexOf("@") + 1;
  return (
    <div className="fa-field">
      <span className="fa-field__label">{label}</span>
      <div className="fa-copy">
        <span className="fa-copy__text">
          {/* un email que no entra baja de renglón en la arroba */}
          {arroba > 0 ? (
            <>
              {value.slice(0, arroba)}
              <wbr />
              {value.slice(arroba)}
            </>
          ) : (
            value
          )}
        </span>
        <Button
          variant="ghost"
          size="sm"
          iconOnly
          icon={copied ? "check" : "copy"}
          className={cx(copied && "is-copied")}
          aria-label={copyLabel}
          onClick={onCopy}
        />
      </div>
    </div>
  );
}
