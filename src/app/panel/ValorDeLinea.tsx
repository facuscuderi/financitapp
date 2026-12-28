import { abs } from "../../domain";
import { Amount } from "../ds";
import { simbolo } from "./catalogo";
import type { Linea } from "./formulario";

/** El valor de una línea de «Así queda»: un texto o un monto, con su signo y lo que lleve adelante. */
export function ValorDeLinea({ l }: { l: Linea }) {
  const { value: v } = l;
  if (typeof v === "string") return <>{v}</>;
  const neutro = l.sinSigno || v.amount === 0n;
  return (
    <>
      {l.antes && `${l.antes} `}
      <Amount
        money={l.deuda ? abs(v) : v}
        currency={simbolo(v.currency).trim()}
        size="sm"
        sign={neutro || l.deuda ? "auto" : "always"}
        tone={l.deuda ? (v.amount > 0n ? "up" : "down") : neutro ? "neutral" : "auto"}
      />
    </>
  );
}
