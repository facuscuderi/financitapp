import type { ReactNode } from "react";
import { abs, type Money } from "../../domain";
import { Amount } from "../ds";
import { type FilaDeGrupo, simboloDe, tonoDeSaldo } from "../grupo";

/** El saldo grande: en verde si te deben y en rojo si debés. */
export function SaldoDelGrupo(p: {
  label: string;
  saldo: Money;
  pie?: ReactNode;
  telefono: boolean;
}) {
  return (
    <section className="grupo-saldo">
      <span className="k">{p.label}</span>
      <Amount
        money={abs(p.saldo)}
        currency={simboloDe(p.saldo.currency)}
        size={p.telefono ? "lg" : "xl"}
        tone={tonoDeSaldo(p.saldo)}
      />
      {p.pie && <span className="k pagaron grupo-saldo__pie">{p.pie}</span>}
    </section>
  );
}

/** «Pagaste $ 156.000, Agos $ 84.800». */
export function Pagaron(p: { yo: Money; otro: Money; nombre: string }) {
  const de = (m: Money) => (
    <Amount money={m} currency={simboloDe(m.currency)} size="sm" decimals={0} />
  );
  return (
    <>
      Pagaste {de(p.yo)}, {p.nombre} {de(p.otro)}
    </>
  );
}

/** Lo que mueve el saldo una fila; una cuota ya arreglada, en gris y sin signo. */
export function ParteDeFila({ r, corta }: { r: FilaDeGrupo; corta?: boolean }) {
  if (r.saldada)
    return (
      <span className="k pagaron">
        Saldada
        {!corta && (
          <>
            {" "}
            <Amount money={r.saldada} currency={simboloDe(r.saldada.currency)} size="sm" tabular />
          </>
        )}
      </span>
    );
  return (
    <Amount
      money={r.parte}
      currency={simboloDe(r.parte.currency)}
      size="sm"
      tone="auto"
      sign="always"
      tabular
    />
  );
}

/** Lo que se pagó en dólares, sin centavos si no tiene: «US$ 52». */
const Original = ({ m }: { m: Money }) => (
  <Amount money={m} currency={simboloDe(m.currency)} size="sm" decimals={m.amount % 100n ? 2 : 0} />
);

/** Quién pagó y cuánto era: «Agos, US$ 52». */
export const PagoEnDolares = ({ r }: { r: FilaDeGrupo }) => (
  <span className="pagaron">
    {r.pago}
    {r.original && (
      <>
        , <Original m={r.original} />
      </>
    )}
  </span>
);

/** Las filas en el teléfono: la etiqueta, el concepto y lo que mueve. Se toca entera. */
export function ListaDeFilas(p: { filas: FilaDeGrupo[]; onFila: (r: FilaDeGrupo) => void }) {
  return (
    <ul className="grupo-items">
      {p.filas.map((r) => (
        <li key={r.id}>
          <button type="button" className="grupo-item" onClick={() => p.onFila(r)}>
            <span className="fa-tag">{r.tag}</span>
            <span className="grupo-item__desc">{r.desc}</span>
            {r.original && (
              <span className="k pagaron grupo-item__original">
                <Original m={r.original} />
              </span>
            )}
            <ParteDeFila r={r} corta />
          </button>
        </li>
      ))}
    </ul>
  );
}
