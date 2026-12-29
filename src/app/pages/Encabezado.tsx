import { type ReactNode, useEffect } from "react";
import { Button, cx } from "../ds";
import { useVolver } from "../shell/camino";
import { MenuDeOpciones, type Opcion } from "../shell/MenuDeOpciones";
import { PANTALLAS } from "../shell/nav";
import { useMenu } from "../shell/useMenu";
import { useTelefono } from "../useTelefono";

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

interface EncabezadoProps {
  titulo: string;
  /** Lo que se elige en la pantalla: el mes, la moneda y la vista (Mes / 5 meses). */
  mes?: ReactNode;
  /** En lugar del mes (Freelance). En el teléfono va debajo del título. */
  anio?: ReactNode;
  moneda?: ReactNode;
  vista?: ReactNode;
  /** Solo en la compu. En el teléfono, lo que haga falta va en la página o en `ajustes`. */
  acciones?: ReactNode;
  /** En la compu, en lugar de la fecha: el link a la pantalla de la que cuelga. */
  arriba?: ReactNode;
  /** Solo en el teléfono: lo que abre la tuerca. Con ajustes no va la moneda, que pasa a ser uno. */
  ajustes?: Opcion[];
  /** Solo en el teléfono, en una parte de la pantalla que se abre sola (la actividad del grupo): vuelve a la pantalla, no a la anterior. */
  volver?: { a: string; ir: () => void };
}

/**
 * Encabezado de una pantalla. En la compu, la fecha, el título y a la derecha lo que se elige y las acciones. En el
 * teléfono es la barra de arriba: volver, el título, una sola cosa a la derecha (la moneda o la tuerca) y debajo los meses.
 */
export function Encabezado(p: EncabezadoProps) {
  const { titulo, moneda, vista, acciones } = p;
  const mes = p.mes ?? p.anio;
  const telefono = useTelefono();
  useEffect(() => {
    document.title = titulo === "Dashboard" ? "Financitapp" : `${titulo} | Financitapp`;
  }, [titulo]);
  if (telefono) return <BarraDeArriba {...p} />;
  return (
    <header className="encabezado">
      <div>
        <div className="encabezado__fecha">{p.arriba ?? fechaLarga()}</div>
        <h1 className="encabezado__titulo">{titulo}</h1>
      </div>
      {(vista || mes || moneda || acciones) && (
        <div className="encabezado__acciones">
          {vista}
          {mes}
          {moneda}
          {acciones}
        </div>
      )}
    </header>
  );
}

function BarraDeArriba(p: EncabezadoProps) {
  const { titulo, mes, moneda, vista, ajustes, volver } = p;
  return (
    <div className="cabeza">
      <header className="tope">
        <div className={cx("tope__fila", !!moneda && !ajustes && "es-ancha")}>
          <div>
            <Volver propio={volver} />
          </div>
          <div className="tope__medio">
            <h1 className="tope__titulo">{titulo}</h1>
            {p.anio}
          </div>
          <div className="tope__der">
            {ajustes ? (
              <MenuDeOpciones
                opciones={ajustes}
                etiqueta="Ajustes"
                boton={(b) => (
                  <Button
                    variant="secondary"
                    size="lg"
                    icon="settings"
                    iconOnly
                    aria-label="Ajustes"
                    {...b}
                  />
                )}
              />
            ) : (
              moneda
            )}
          </div>
        </div>
        {mes && <div className="tope__meses">{mes}</div>}
      </header>
      {vista && <div className="renglon">{vista}</div>}
    </div>
  );
}

function Volver({ propio }: { propio: EncabezadoProps["volver"] }) {
  const v = useVolver();
  const { sections } = useMenu();
  if (propio) return <BotonDeVolver a={propio.a} onClick={propio.ir} />;
  if (!v) return null;
  const nombre =
    [...PANTALLAS, ...sections.flatMap((s) => s.items)].find((x) => x.to === v.ruta)?.label ??
    // el detalle de un activo
    decodeURIComponent(v.ruta.split("/").pop() ?? "");
  return <BotonDeVolver a={nombre} onClick={v.volver} />;
}

const BotonDeVolver = ({ a, onClick }: { a: string; onClick: () => void }) => (
  <Button
    variant="secondary"
    size="lg"
    icon="alt-arrow-left"
    iconOnly
    aria-label={`Volver a ${a}`}
    onClick={onClick}
  />
);
