import { Notice } from "../ds";
import type { EstadoDePrecios } from "../useInversiones";

/** «de recién» o «de hace 5 minutos». */
function hace(hora: string): string {
  const min = Math.max(0, Math.round((Date.now() - Date.parse(hora)) / 60_000));
  return min < 1 ? "de recién" : `de hace ${min === 1 ? "un minuto" : `${min} minutos`}`;
}

/** «Precios de hace 5 minutos», «Cripto en vivo, CEDEARs de hace 5 minutos», o el aviso de que una fuente no responde. */
export function LineaDePrecios({
  estado,
  reintentar,
}: {
  estado: EstadoDePrecios;
  reintentar: () => void;
}) {
  if (estado.ok) {
    if (!estado.hora) return null;
    const cripto = estado.criptoEnVivo ? "en vivo" : estado.horaCripto && hace(estado.horaCripto);
    const resto = estado.horaResto && hace(estado.horaResto);
    return (
      <span className="k">
        {cripto && resto && cripto !== resto
          ? `Cripto ${cripto}, CEDEARs ${resto}`
          : `Precios ${estado.criptoEnVivo ? "en vivo" : hace(estado.hora)}`}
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
