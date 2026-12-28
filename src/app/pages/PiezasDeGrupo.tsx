import type { ReactNode } from "react";
import { abs, type Money } from "../../domain";
import { Amount, Button } from "../ds";
import { type FilaDeGrupo, simboloDe, tonoDeSaldo } from "../grupo";

/** El saldo grande: en verde si te deben y en rojo si debés. En el teléfono lleva «Saldar» al lado. */
export function SaldoDelGrupo(p: {
  label: string;
  saldo: Money;
  pie?: ReactNode;
  telefono: boolean;
  onSaldar?: () => void;
}) {
  const monto = (
    <Amount
      money={abs(p.saldo)}
      currency={simboloDe(p.saldo.currency)}
      size={p.telefono ? "lg" : "xl"}
      tone={tonoDeSaldo(p.saldo)}
    />
  );
  if (!p.telefono)
    return (
      <section className="grupo-saldo">
        <span className="k">{p.label}</span>
        {monto}
        {p.pie && <span className="k pagaron">{p.pie}</span>}
      </section>
    );
  return (
    <section className="grupo-saldo">
      <div className="grupo-saldo__cuanto">
        <span className="k">{p.label}</span>
        {monto}
        {p.pie && <span className="k pagaron grupo-saldo__pie">{p.pie}</span>}
      </div>
      {p.onSaldar && (
        <Button variant="secondary" icon="hand-money" onClick={p.onSaldar}>
          Saldar
        </Button>
      )}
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

/** Las filas en el teléfono: la etiqueta, el concepto y lo que mueve. Se toca entera. */
export function ListaDeFilas(p: { filas: FilaDeGrupo[]; onFila: (r: FilaDeGrupo) => void }) {
  return (
    <ul className="grupo-items">
      {p.filas.map((r) => (
        <li key={r.id}>
          <button type="button" className="grupo-item" onClick={() => p.onFila(r)}>
            <span className="fa-tag">{r.tag}</span>
            <span className="grupo-item__desc">{r.desc}</span>
            <ParteDeFila r={r} corta />
          </button>
        </li>
      ))}
    </ul>
  );
}
