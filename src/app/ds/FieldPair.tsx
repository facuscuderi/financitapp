import type { ReactNode } from "react";

/** Dos campos que se leen juntos, unidos en uno solo con una línea al medio (Quién pagó / De quién es). */
export function FieldPair(p: { children: ReactNode }) {
  return <div className="fa-pair">{p.children}</div>;
}
