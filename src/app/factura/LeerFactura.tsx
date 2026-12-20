import { type ReactNode, useRef } from "react";
import type { Money } from "../../domain";
import {
  Amount,
  AmountInput,
  Button,
  Details,
  Icon,
  type IconName,
  Notice,
  TextField,
} from "../ds";
import type { LineaAsi } from "./factura";

/** Una fila de lo que encontró: el dato, o «No lo encontré». */
export interface FilaLeida {
  k: "comprobante" | "fecha" | "cliente" | "concepto" | "monto";
  label: string;
  texto?: string;
  monto?: Money;
  sim?: string;
  meta?: string;
  falta?: boolean;
}

export interface Boton {
  label: string;
  variant: "primary" | "secondary" | "ghost";
  icon: IconName;
  onClick: () => void;
}

export interface Resultado {
  titulo: string;
  error: ReactNode;
  resumen: { label: string; value: ReactNode }[] | null;
  alias: { valor: string; set: (v: string) => void } | null;
  dolar: { valor: number | null; set: (v: number | null) => void; hint: string } | null;
  botones: Boton[];
}

export interface VistaLectura {
  fase: "arrastrando" | "leyendo" | "resultado" | "cerrando";
  archivo: string;
  letra: string;
  /** No es de ARCA: el papel sin letra ni QR y la línea corta. */
  sinArca: boolean;
  clienteFalta: boolean;
  /** `null` mientras pdf.js todavía no terminó. */
  filas: FilaLeida[] | null;
  qr: { ok: boolean; texto: string } | null;
  /** Cuándo arrancó la lectura (`performance.now()`): las filas aparecen cuando pasa la línea. */
  desde: number;
  resultado: Resultado | null;
  onCerrar: () => void;
}

/** Cuándo pasa la línea por cada dato (ms desde que se suelta): 300 de demora y 1100 de recorrido. */
const D = {
  comprobante: 390,
  fecha: 440,
  cliente: 560,
  concepto: 760,
  monto: 1150,
  qr: 1180,
} as const;

/** La pieza que lee el PDF encima de la hoja: el papel, la línea que lo recorre y lo que va encontrando. */
export function LeerFactura(v: VistaLectura) {
  // las filas llegan cuando termina pdf.js: cada una espera a que pase la línea, o sale ya si pasó
  const llegaron = useRef<number | null>(null);
  if (v.filas && llegaron.current === null) llegaron.current = performance.now() - v.desde;
  const demora = (ms: number) => `${Math.max(0, ms + 60 - (llegaron.current ?? 0))}ms`;
  const res = v.resultado;
  const conLado = v.fase !== "arrastrando";
  const zona = (k: keyof typeof D, extra?: string) => ({
    className: `z${extra ? ` ${extra}` : ""}`,
    style: { animationDelay: `${D[k]}ms` },
  });

  return (
    <div
      className={`lf lf--${v.fase}${v.sinArca ? " lf--sin-arca" : ""}`}
      role="dialog"
      aria-modal="false"
      aria-label={
        v.fase === "arrastrando" ? "Soltá la factura" : (res?.titulo ?? "Leyendo la factura")
      }
    >
      <div className="lf-fondo" />
      {res && (
        <div className="lf-x">
          <Button variant="ghost" icon="close" iconOnly aria-label="Cerrar" onClick={v.onCerrar} />
        </div>
      )}
      <div className="lf-escena">
        {/* la factura: lo que tiene una de ARCA (letra, número, receptor, ítems, total y QR) */}
        <div className="lf-papel" aria-hidden="true">
          <div className="lf-sombra" />
          <div className="lf-hoja">
            <svg className="lf-svg" viewBox="0 0 200 264" aria-hidden="true">
              <rect className="p" x="0.75" y="0.75" width="198.5" height="262.5" rx="6" />
              <rect className="t2" x="14" y="16" width="56" height="5" rx="2.5" />
              <rect className="t" x="14" y="26" width="44" height="4" rx="2" />
              <rect className="t" x="14" y="34" width="50" height="4" rx="2" />
              <g className="arca">
                <rect className="r" x="86" y="12" width="28" height="30" rx="3" />
                <text className="letra" x="100" y="33" textAnchor="middle">
                  {v.letra}
                </text>
              </g>
              <rect {...zona("comprobante")} x="128" y="12" width="60" height="14" rx="3" />
              <rect className="t2" x="132" y="16" width="52" height="5" rx="2.5" />
              <rect {...zona("fecha")} x="128" y="29" width="60" height="12" rx="3" />
              <rect className="t" x="132" y="33" width="40" height="4" rx="2" />
              <line className="l" x1="12" y1="52" x2="188" y2="52" />
              <rect
                {...zona("cliente", v.clienteFalta ? "z--falta" : undefined)}
                x="10"
                y="58"
                width="120"
                height="26"
                rx="3"
              />
              <rect className="t2" x="14" y="63" width="70" height="5" rx="2.5" />
              <rect className="t" x="14" y="73" width="104" height="4" rx="2" />
              <rect className="t" x="140" y="63" width="46" height="4" rx="2" />
              <line className="l" x1="12" y1="94" x2="188" y2="94" />
              <rect {...zona("concepto")} x="10" y="100" width="180" height="30" rx="3" />
              <rect className="t2" x="14" y="106" width="96" height="4" rx="2" />
              <rect className="t" x="14" y="116" width="72" height="4" rx="2" />
              <rect className="t" x="150" y="106" width="36" height="4" rx="2" />
              <rect className="t" x="14" y="140" width="84" height="4" rx="2" />
              <rect className="t" x="150" y="140" width="36" height="4" rx="2" />
              <line className="l" x1="12" y1="186" x2="188" y2="186" />
              <rect className="t" x="122" y="194" width="64" height="4" rx="2" />
              <rect {...zona("monto")} x="118" y="204" width="72" height="18" rx="3" />
              <rect className="t2" x="126" y="210" width="60" height="6" rx="3" />
              <g className="arca">
                <rect {...zona("qr")} x="10" y="200" width="48" height="52" rx="3" />
                <rect className="r" x="14" y="206" width="40" height="40" rx="2" />
                <rect className="qr" x="18" y="210" width="9" height="9" rx="1" />
                <rect className="qr" x="41" y="210" width="9" height="9" rx="1" />
                <rect className="qr" x="18" y="233" width="9" height="9" rx="1" />
                <rect className="qr" x="31" y="211" width="5" height="5" />
                <rect className="qr" x="31" y="222" width="5" height="5" />
                <rect className="qr" x="38" y="226" width="5" height="5" />
                <rect className="qr" x="23" y="224" width="5" height="5" />
                <rect className="qr" x="44" y="236" width="5" height="5" />
                <rect className="qr" x="33" y="236" width="5" height="5" />
              </g>
            </svg>
            <div className="lf-scan" />
          </div>
        </div>

        {v.fase === "arrastrando" && (
          <div className="lf-pie">
            <span className="lf-pie__t">Soltá la factura</span>
            <span className="lf-pie__k">
              PDF de ARCA, C o E. Se lee en tu navegador: no se sube a ningún lado.
            </span>
          </div>
        )}

        {conLado && (
          <div className="lf-lado">
            <h2 className="lf-titulo">{res?.titulo ?? "Leyendo la factura"}</h2>
            <div className="lf-archivo">{v.archivo}</div>
            {v.filas?.map((r) => (
              <div
                key={r.k}
                className={`lf-fila${r.falta ? " lf-fila--falta" : ""}`}
                style={{ animationDelay: demora(D[r.k]) }}
                data-lf={r.k}
              >
                <span className="lf-fila__k">{r.label}</span>
                <span className="lf-fila__v">
                  {r.falta ? (
                    "No lo encontré"
                  ) : r.monto ? (
                    <Amount money={r.monto} currency={r.sim} size="sm" />
                  ) : (
                    r.texto
                  )}
                </span>
                {r.meta && <span className="lf-fila__m">{r.meta}</span>}
                <span className="lf-fila__i">
                  <Icon name={r.falta ? "close-circle" : "check"} size={16} />
                </span>
              </div>
            ))}
            {v.qr && (
              <div
                className={`lf-qr${v.qr.ok ? "" : " lf-qr--falta"}`}
                style={{ animationDelay: demora(D.qr + 180) }}
              >
                <span className="lf-qr__i">
                  <Icon name={v.qr.ok ? "check-circle" : "close-circle"} size={16} />
                </span>
                {v.qr.texto}
              </div>
            )}

            {res && (
              <div className="lf-res">
                {res.error && (
                  <Notice tone="error" icon="close-circle">
                    {res.error}
                  </Notice>
                )}
                {res.resumen && (
                  <div>
                    <p className="lf-res__t">Así queda</p>
                    <Details items={res.resumen} />
                  </div>
                )}
                {res.alias && (
                  <TextField
                    label="Cómo le decís"
                    defaultValue={res.alias.valor}
                    onChange={(e) => res.alias?.set(e.target.value)}
                    hint="Así aparece en Freelance. Es un cliente nuevo."
                  />
                )}
                {res.dolar && (
                  <AmountInput
                    label="Dólar del cobro"
                    size="md"
                    currency="$"
                    defaultValue={res.dolar.valor ?? undefined}
                    onChange={(n) => res.dolar?.set(n)}
                    hint={res.dolar.hint}
                  />
                )}
                <div className="lf-res__btns">
                  {res.botones.map((b) => (
                    <Button key={b.label} variant={b.variant} icon={b.icon} onClick={b.onClick}>
                      {b.label}
                    </Button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/** El valor de una línea de «Así queda»: plata (con signo y color si va) o un texto. */
export function ValorAsi({ l }: { l: LineaAsi }) {
  if (typeof l.value === "string") return <>{l.value}</>;
  const sim = l.value.currency === "ARS" ? "$" : "US$";
  return (
    <Amount
      money={l.value}
      currency={sim}
      size="sm"
      sign={l.signo ? "always" : "auto"}
      tone={l.signo ? "auto" : "neutral"}
    />
  );
}
