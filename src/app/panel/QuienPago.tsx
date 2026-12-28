import { useState } from "react";
import { FieldPair, Select } from "../ds";
import { type Catalogo, nombreDe, VOS } from "./formulario";
import { NuevoEnCatalogo } from "./NuevoEnCatalogo";
import { alternar, esDe, miParteFija, pagadoPor, parteDe, type Quien, textoEsDe } from "./quien";

interface Props {
  valor: Quien;
  cat: Catalogo;
  /** Solo lo que cambió: `quien` viene si cambió quién pagó. */
  onChange: (x: Partial<Quien>) => void;
  /** «Quién pagó», o «Quién paga» en un fijo. */
  label?: string;
  /** En un fijo siempre va tu parte: no puede ser todo de otra persona. */
  siempreYo?: boolean;
  /** En un gasto que ya es de un grupo: solo entre sus miembros. */
  solo?: readonly string[];
}

/** Quién pagó y cómo se divide: un solo campo partido en dos. En «Cómo se divide» se marcan una o más personas. */
export function QuienPago({ valor, cat, onChange, label = "Quién pagó", siempreYo, solo }: Props) {
  const [agregar, setAgregar] = useState<null | "pago" | "es">(null);
  const de = esDe(valor, cat);
  // alguien que ya no está en la lista sigue en lo que tenía guardado
  const ids = [...new Set([VOS, ...(solo ?? cat.personas.map((p) => p.id)), valor.quien, ...de])];

  function pago(id: string) {
    if (id !== valor.quien) onChange(pagadoPor(valor, id, cat));
  }
  function es(id: string) {
    const q = alternar(valor, id, cat, siempreYo);
    if (q !== valor) onChange({ rep: q.rep, con: q.con });
  }
  const accion = (donde: "pago" | "es") =>
    solo ? undefined : { label: "Agregar persona", onClick: () => setAgregar(donde) };

  return (
    <>
      <FieldPair>
        <Select
          label={label}
          options={ids.map((id) => ({ value: id, label: id === VOS ? "Yo" : nombreDe(cat, id) }))}
          value={valor.quien}
          onChange={pago}
          action={accion("pago")}
        />
        <Select
          label="Cómo se divide"
          options={ids.map((id) => ({
            value: id,
            // «Con Agos» lo divide con vos; «De Agos», solo cuando sacaste tu parte y es todo de ella
            label: id === VOS ? "Mío" : `${de.includes(VOS) ? "Con" : "De"} ${nombreDe(cat, id)}`,
            hint: de.includes(id) ? parteDe(de.length) : undefined,
            locked: id === VOS && miParteFija(valor, cat, siempreYo),
          }))}
          values={de}
          text={textoEsDe(valor, cat)}
          onChange={es}
          action={accion("es")}
        />
      </FieldPair>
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
    </>
  );
}
