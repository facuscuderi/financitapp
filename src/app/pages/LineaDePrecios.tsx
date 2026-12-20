import { Notice } from "../ds";
import type { EstadoDePrecios } from "../useInversiones";

/** «Precios de hace 5 minutos», o el aviso de que una fuente no responde. */
export function LineaDePrecios({
  estado,
  reintentar,
}: {
  estado: EstadoDePrecios;
  reintentar: () => void;
}) {
  if (estado.ok) {
    if (!estado.hora) return null;
    const min = Math.max(0, Math.round((Date.now() - Date.parse(estado.hora)) / 60_000));
    return (
      <span className="k">
        {min < 1
          ? "Precios de recién"
          : `Precios de hace ${min === 1 ? "un minuto" : `${min} minutos`}`}
      </span>
    );
  }
  const quienes =
    estado.caidas.length > 1
      ? `${estado.caidas.slice(0, -1).join(", ")} y ${estado.caidas.at(-1)} no responden`
      : `${estado.caidas[0] ?? "Una fuente"} no responde`;
  const d = estado.hora ? new Date(estado.hora) : null;
  const cuando = d
    ? `Precios de las ${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`
    : "Precios del último cierre";
  return (
    <Notice action={{ label: "Probar de nuevo", onClick: reintentar }}>
      {cuando}. {quienes}.
    </Notice>
  );
}
