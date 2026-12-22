import { useState } from "react";
import { Button, Chip } from "../ds";
import { type Catalogo, nombreDe, VOS } from "./formulario";
import { NuevoEnCatalogo } from "./NuevoEnCatalogo";
import { alternar, esDe, leyenda, pagadoPor, type Quien } from "./quien";

interface Props {
  valor: Quien;
  cat: Catalogo;
  /** Solo lo que cambió: `quien` viene si cambió quién pagó. */
  onChange: (x: Partial<Quien>) => void;
  /** «Quién pagó», o «Quién paga» en un fijo. */
  label?: string;
  /** En un fijo siempre va tu parte: no puede ser todo de otra persona. */
  siempreYo?: boolean;
}

/** Quién pagó y de quién es, en un solo bloque: las mismas personas en las dos filas y abajo cómo queda. */
export function QuienPago({ valor, cat, onChange, label = "Quién pagó", siempreYo }: Props) {
  const [nota, setNota] = useState<string | null>(null);
  const [agregar, setAgregar] = useState<null | "pago" | "es">(null);
  const de = esDe(valor, cat);
  // alguien que ya no está en la lista sigue en lo que tenía guardado
  const ids = [...new Set([VOS, ...cat.personas.map((p) => p.id), valor.quien, ...de])];
  const nombre = (id: string) => (id === VOS ? "Yo" : nombreDe(cat, id));

  function cambiar(q: Quien) {
    onChange(q.quien === valor.quien ? { rep: q.rep, con: q.con } : q);
  }
  function pago(id: string) {
    setNota(null);
    if (id !== valor.quien) cambiar(pagadoPor(valor, id, cat));
  }
  function es(id: string) {
    const r = alternar(valor, id, cat, siempreYo);
    setNota(r.nota ?? null);
    if (r.q !== valor) cambiar(r.q);
  }
  const mas = (donde: "pago" | "es") => (
    <Button
      variant="ghost"
      size="sm"
      iconOnly
      icon="add-circle"
      aria-label="Agregar persona"
      onClick={() => setAgregar(donde)}
    />
  );

  return (
    <div className="panel-quien">
      {/* biome-ignore lint/a11y/useSemanticElements: un fieldset no se puede armar como grilla en todos lados */}
      <div className="panel-quien__fila" role="group" aria-label={label}>
        <span className="panel-quien__k">{label}</span>
        <div className="panel-quien__quienes">
          {ids.map((id) => (
            <Chip
              key={id}
              label={nombre(id)}
              selected={id === valor.quien}
              onToggle={() => pago(id)}
            />
          ))}
          {mas("pago")}
        </div>
      </div>
      {/* biome-ignore lint/a11y/useSemanticElements: ídem */}
      <div className="panel-quien__fila" role="group" aria-label="De quién es">
        <span className="panel-quien__k">De quién es</span>
        <div className="panel-quien__quienes">
          {ids.map((id) => (
            <Chip key={id} label={nombre(id)} selected={de.includes(id)} onToggle={() => es(id)} />
          ))}
          {mas("es")}
        </div>
      </div>
      <p className="panel-quien__queda" aria-live="polite">
        {nota ?? leyenda(valor, cat)}
      </p>
      <NuevoEnCatalogo
        que={agregar ? "persona" : null}
        cat={cat}
        onCerrar={() => setAgregar(null)}
        onAgregado={(id) => {
          if (agregar === "pago") pago(id);
          else es(id);
          setAgregar(null);
        }}
      />
    </div>
  );
}
