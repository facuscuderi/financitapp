import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { consultas } from "../../data";
import { Amount, Button, EmptyState, Loading, Skeleton } from "../ds";
import { type Acto, actosDe, type GrupoCon, simboloDe } from "../grupo";
import { useCambiosDeGrupo } from "../useCambiosDeGrupo";

/** Quién cargó, cambió o borró qué. Lo borrado se recupera por 7 días, lo haya borrado quien lo haya borrado. */
export function Actividad({ g }: { g: GrupoCon }) {
  const q = useQuery(consultas.actividadDeGrupo(g.id));
  const { recuperar } = useCambiosDeGrupo();
  // el botón se va en el acto; si la base no lo devuelve, vuelve a estar
  const [vueltos, setVueltos] = useState<readonly string[]>([]);

  async function traer(a: Acto) {
    if (!a.recuperar) return;
    setVueltos((v) => [...v, a.id]);
    const { que, id, nombre } = a.recuperar;
    if (!(await recuperar(g, que, id, nombre))) setVueltos((v) => v.filter((x) => x !== a.id));
  }

  if (!q.data && q.isError)
    return (
      <EmptyState
        size="page"
        tone="error"
        illustration="error"
        title="No se pudo traer la actividad"
        actions={[{ label: "Probar de nuevo", icon: "refresh", onClick: () => q.refetch() }]}
      >
        Revisá la conexión y probá de nuevo. Lo que cargaron no se perdió.
      </EmptyState>
    );
  if (!q.data)
    return (
      <Loading label="Cargando la actividad">
        <Skeleton kind="table" rows={8} columns={["1fr", 60]} head={false} />
      </Loading>
    );
  return (
    <section>
      <h2 className="h2 solo-celu grupo-actos__titulo">Actividad</h2>
      <p className="k grupo-actos__nota">Lo borrado se puede recuperar por 7 días</p>
      <ul className="grupo-actos">
        {actosDe(q.data, g).map((a) => (
          <li key={a.id} className="grupo-acto">
            <span className="fa-tag is-fixed">{a.tag}</span>
            <span className="grupo-acto__frase">
              {a.frase.map((x, i) =>
                typeof x === "string" ? (
                  x
                ) : (
                  <Amount
                    // biome-ignore lint/suspicious/noArrayIndexKey: la frase no cambia de orden
                    key={i}
                    money={x}
                    currency={simboloDe(x.currency)}
                    size="sm"
                  />
                ),
              )}
            </span>
            {a.recuperar && !vueltos.includes(a.id) && (
              <Button variant="ghost" size="sm" icon="undo-left" onClick={() => void traer(a)}>
                Recuperar
              </Button>
            )}
            <span className="k grupo-acto__hora">{a.hora}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
