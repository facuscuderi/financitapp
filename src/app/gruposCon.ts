/** Quién es quién en cada grupo. Aparte de `grupo.ts` porque lo usan también pantallas que no hacen ninguna cuenta. */
import type { Fila } from "../data";
import type { Mes } from "../domain";

/** Un grupo visto desde tu cuenta: tu lugar, el de la otra persona y qué ficha tuya es. */
export interface GrupoCon {
  id: string;
  /** El mes en que arrancó: lo de antes es historial. */
  desde: Mes;
  /** Tu miembro. */
  yo: string;
  tuNombre: string;
  /** El miembro de la otra persona. */
  otro: string;
  /** Su ficha entre tus personas. */
  persona: string;
  nombre: string;
}

export interface TablasDeGrupos {
  grupos: readonly Fila<"grupos">[];
  miembros: readonly Fila<"miembros">[];
  fichas: readonly Fila<"fichas_de_miembros">[];
  personas: readonly Pick<Fila<"personas">, "id" | "nombre">[];
}

/** Tus grupos, uno por persona. `usuario`: tu cuenta. */
export function gruposCon(x: TablasDeGrupos, usuario: string | null): GrupoCon[] {
  return x.grupos.flatMap((g) => {
    const suyos = x.miembros.filter((m) => m.grupo_id === g.id);
    const yo = suyos.find((m) => m.usuario_id === usuario);
    if (!usuario || !yo) return [];
    return suyos.flatMap((m) => {
      const ficha = x.fichas.find((f) => f.miembro_id === m.id);
      if (m.id === yo.id || !ficha) return [];
      const nombre = x.personas.find((p) => p.id === ficha.persona_id)?.nombre ?? m.nombre;
      return [
        {
          id: g.id,
          desde: g.desde,
          yo: yo.id,
          tuNombre: yo.nombre,
          otro: m.id,
          persona: ficha.persona_id,
          nombre,
        },
      ];
    });
  });
}
