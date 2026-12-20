import { useEffect, useMemo, useState } from "react";
import { abs, type Currency, type Mes, mesDe, partesDeFecha, partesDeMes } from "../../domain";
import { imagenDe, type Linea, type Persona } from "../compartido";
import { Button, Sheet, Skeleton, Tabs, useToast } from "../ds";
import { hoy, MESES, nombreMes } from "../formato";
import { ALTO, ANCHO, type DatosImagen, dibujarImagen, ESCALA } from "../imagen";
import { simbolo } from "./catalogo";
import "./imagen.css";

/** Qué abre la vista previa: la cuenta con una persona (o a elegir entre varias) en un mes. */
export interface AperturaImagen {
  personas: readonly Persona[];
  inicial: string;
  mes: Mes;
  moneda: Currency;
  /** Las líneas de la cuenta hasta `mes` con esas personas. */
  lineas: readonly Linea[];
  vez: number;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Lo que va en la imagen de la cuenta con `persona`, contado desde tu lado. */
function datosDe(a: AperturaImagen, persona: Persona): DatosImagen {
  const { filas, saldo } = imagenDe(a.lineas, persona.id, a.mes, a.moneda);
  const hoyF = hoy();
  const { mes: m, dia } = partesDeFecha(hoyF);
  const al =
    a.mes === mesDe(hoyF) ? `Al ${dia} de ${MESES[m - 1]}` : `A fin de ${nombreMes(a.mes)}`;
  return {
    titulo: `Cuentas con ${persona.nombre}`,
    mes: `${cap(nombreMes(a.mes))} ${partesDeMes(a.mes).anio}`,
    al,
    filas,
    totalLabel: saldo.amount > 0n ? "Me debés" : saldo.amount < 0n ? "Te debo" : "Estamos a mano",
    total: abs(saldo),
    sim: simbolo(a.moneda).trim(),
  };
}

const sinTildes = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

/** Vista previa de la imagen para WhatsApp: en el celu se comparte, en la compu se copia para pegar. */
export function PanelImagen({
  apertura,
  onCerrar,
}: {
  apertura: AperturaImagen | null;
  onCerrar: () => void;
}) {
  // mientras se cierra sigue mostrando lo último que abrió
  const [ultima, setUltima] = useState(apertura);
  if (apertura && apertura !== ultima) setUltima(apertura);
  if (!ultima) return null;
  return <Vista key={ultima.vez} a={ultima} abierto={!!apertura} onCerrar={onCerrar} />;
}

function Vista({
  a,
  abierto,
  onCerrar,
}: {
  a: AperturaImagen;
  abierto: boolean;
  onCerrar: () => void;
}) {
  const { show } = useToast();
  const [quien, setQuien] = useState(a.inicial);
  const persona = a.personas.find((p) => p.id === quien) ?? a.personas[0];
  const datos = useMemo(() => (persona ? datosDe(a, persona) : null), [a, persona]);
  const [png, setPng] = useState<{ blob: Blob; url: string } | null>(null);
  const [fallo, setFallo] = useState(false);

  useEffect(() => {
    if (!datos) return;
    let vivo = true;
    let url: string | null = null;
    setPng(null);
    setFallo(false);
    dibujarImagen(datos).then(
      (blob) => {
        if (!vivo) return;
        url = URL.createObjectURL(blob);
        setPng({ blob, url });
      },
      () => vivo && setFallo(true),
    );
    return () => {
      vivo = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [datos]);

  const nombreArchivo = persona
    ? `cuentas-con-${sinTildes(persona.nombre).replace(/\s+/g, "-")}-${a.mes}.png`
    : "cuentas.png";
  const archivo = png ? new File([png.blob], nombreArchivo, { type: "image/png" }) : null;
  const tactil = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
  const comparte = !!archivo && !!navigator.canShare?.({ files: [archivo] });
  const copia = typeof ClipboardItem !== "undefined" && !!navigator.clipboard?.write;

  async function compartir() {
    if (!archivo) return;
    try {
      await navigator.share({ files: [archivo] });
    } catch (e) {
      if ((e as Error).name !== "AbortError")
        show({ icon: "close-circle", message: "No se pudo compartir. Probá copiarla." });
    }
  }
  async function copiar() {
    if (!png) return;
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": png.blob })]);
      show({ icon: "check-circle", message: "Copiaste la imagen. Pegala en el chat." });
    } catch {
      show({ icon: "close-circle", message: "No se pudo copiar. Probá descargarla." });
    }
  }
  function descargar() {
    if (!png) return;
    const link = document.createElement("a");
    link.href = png.url;
    link.download = nombreArchivo;
    link.click();
  }

  // en el celu, compartir; en la compu, copiar para pegar en WhatsApp Web
  const principal =
    tactil && comparte
      ? { label: "Compartir", icon: "share" as const, onClick: compartir }
      : copia
        ? { label: "Copiar imagen", icon: "copy" as const, onClick: copiar }
        : comparte
          ? { label: "Compartir", icon: "share" as const, onClick: compartir }
          : { label: "Descargar", icon: "download-minimalistic" as const, onClick: descargar };
  const secundaria =
    principal.label === "Compartir" && copia
      ? { label: "Copiar", icon: "copy" as const, onClick: copiar }
      : principal.label !== "Descargar"
        ? { label: "Descargar", icon: "download-minimalistic" as const, onClick: descargar }
        : null;

  return (
    <Sheet
      open={abierto}
      onClose={onCerrar}
      eyebrow="Compartir"
      icon="share"
      title={persona ? `Imagen para ${persona.nombre}` : "Imagen"}
      description={`La lista de ${nombreMes(a.mes)} y lo que se deben. Sale a ${ANCHO * ESCALA} × ${ALTO * ESCALA}, lista para WhatsApp.`}
      width={480}
      footer={
        <>
          {secundaria && (
            <Button
              variant="ghost"
              icon={secundaria.icon}
              onClick={secundaria.onClick}
              disabled={!png}
            >
              {secundaria.label}
            </Button>
          )}
          <Button
            variant="primary"
            icon={principal.icon}
            onClick={principal.onClick}
            disabled={!png}
          >
            {principal.label}
          </Button>
        </>
      }
    >
      {a.personas.length > 1 && (
        <div>
          <Tabs
            items={a.personas.map((p) => ({ value: p.id, label: p.nombre, icon: "user-circle" }))}
            value={persona?.id ?? ""}
            onChange={setQuien}
            variant="segmented"
            aria-label="Con quién"
          />
        </div>
      )}
      <div className="imagen-marco">
        {png ? (
          <img
            className="imagen-preview"
            src={png.url}
            width={ANCHO}
            height={ALTO}
            alt={datos ? `${datos.titulo}: ${datos.totalLabel.toLowerCase()}` : ""}
          />
        ) : fallo ? (
          <p className="k imagen-fallo">No se pudo armar la imagen. Cerrá y probá de nuevo.</p>
        ) : (
          <Skeleton width="100%" height="100%" />
        )}
      </div>
    </Sheet>
  );
}
