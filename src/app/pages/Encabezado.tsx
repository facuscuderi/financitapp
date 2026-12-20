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

/** Encabezado de una pantalla: la fecha arriba (o `arriba`, el link a la pantalla de la que viene), el título y las acciones. */
export function Encabezado({
  titulo,
  acciones,
  arriba,
}: {
  titulo: string;
  acciones?: ReactNode;
  arriba?: ReactNode;
}) {
  useEffect(() => {
    document.title = titulo === "Dashboard" ? "Financitapp" : `${titulo} | Financitapp`;
  }, [titulo]);
  return (
    <header className="encabezado">
      <div>
        <div className="encabezado__fecha">{arriba ?? fechaLarga()}</div>
        <h1 className="encabezado__titulo">{titulo}</h1>
      </div>
      {acciones && <div className="encabezado__acciones">{acciones}</div>}
    </header>
  );
}
