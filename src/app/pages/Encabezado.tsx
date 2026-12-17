import { type ReactNode, useEffect } from "react";

const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const MESES = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
];

/** «Miércoles 16 de diciembre». */
export function fechaLarga(d = new Date()): string {
  const dia = DIAS[d.getDay()] ?? "";
  return `${dia.charAt(0).toUpperCase()}${dia.slice(1)} ${d.getDate()} de ${MESES[d.getMonth()]}`;
}

/** Encabezado de una pantalla: la fecha arriba, el título y las acciones a la derecha. */
export function Encabezado({ titulo, acciones }: { titulo: string; acciones?: ReactNode }) {
  useEffect(() => {
    document.title = titulo === "Dashboard" ? "Financitapp" : `${titulo} | Financitapp`;
  }, [titulo]);
  return (
    <header className="encabezado">
      <div>
        <div className="encabezado__fecha">{fechaLarga()}</div>
        <h1 className="encabezado__titulo">{titulo}</h1>
      </div>
      {acciones && <div className="encabezado__acciones">{acciones}</div>}
    </header>
  );
}
