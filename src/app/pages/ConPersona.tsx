import { useQuery } from "@tanstack/react-query";
import { useParams } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { consultas } from "../../data";
import { type Currency, type Mes, mesDe, sumarMeses } from "../../domain";
import { type Linea, lineasDe } from "../compartido";
import { Button, EmptyState } from "../ds";
import { hoy } from "../formato";
import { estadoDeCuenta } from "../invitacion";
import { useCatalogo } from "../panel/catalogo";
import { nombreDe } from "../panel/formulario";
import { OfrecerGrupo } from "../panel/OfrecerGrupo";
import { type AperturaImagen, PanelImagen } from "../panel/PanelImagen";
import { type Apertura, PanelMovimiento } from "../panel/PanelMovimiento";
import { type AperturaSaldar, PanelSaldar } from "../panel/PanelSaldar";
import { personaDe } from "../personas";
import { useCargar } from "../shell/cargar";
import { useCompartido } from "../useCompartido";
import { useGrupos } from "../useGrupo";
import { ConGrupo } from "./ConGrupo";
import { CargandoCuenta } from "./CuentaCompartida";
import { CuentaConPersona } from "./CuentaConPersona";
import { Encabezado } from "./Encabezado";
import { GastoDelLink } from "./GastoDelLink";
import { MesNav, MonedaTabs } from "./MesNav";

let vez = 0;

/** Hasta dónde se miran las cuotas: un plan llega a 24. */
const HORIZONTE = 24;

/** Lo compartido con una persona (`/compartido/agos`): el grupo, si tienen uno, o la cuenta que llevás solo vos. */
export function ConPersona() {
  const { persona: slug = "" } = useParams({ strict: false }) as { persona?: string };
  const cat = useCatalogo();
  const persona = useMemo(() => personaDe(cat.personas, slug), [cat.personas, slug]);
  const { grupos, listo, error, reintentar } = useGrupos();
  const g = persona && grupos.find((x) => x.persona === persona.id);
  if (persona && g)
    return (
      <>
        <ConGrupo key={g.id} g={g} persona={persona} />
        <GastoDelLink />
      </>
    );
  // sin saber si hay grupo no se muestra la cuenta: podría ser la de antes
  return (
    <Cuenta
      slug={slug}
      falta={!!persona && !listo}
      sinGrupos={persona && error ? reintentar : undefined}
    />
  );
}

function Cuenta({
  slug,
  falta,
  sinGrupos,
}: {
  slug: string;
  /** Todavía no se sabe si hay un grupo. */
  falta: boolean;
  /** No se pudo saber si hay un grupo: cómo probar de nuevo. */
  sinGrupos?: () => void;
}) {
  const hoyF = hoy();
  const mesHoy = mesDe(hoyF);
  const [mes, setMes] = useState<Mes>(mesHoy);
  const [moneda, setMoneda] = useState<Currency>("ARS");
  const [saldar, setSaldar] = useState<AperturaSaldar | null>(null);
  const [imagen, setImagen] = useState<AperturaImagen | null>(null);
  const [mov, setMov] = useState<Apertura | null>(null);
  const cat = useCatalogo();
  const compartido = useCompartido();
  const { datos } = compartido;
  const error = compartido.error || !!sinGrupos;
  function reintentar() {
    compartido.reintentar();
    sinGrupos?.();
  }
  const persona = useMemo(() => personaDe(cat.personas, slug), [cat.personas, slug]);
  const titulo = persona?.nombre ?? "Compartido";

  function cargar() {
    vez += 1;
    setMov({
      base: { kind: "nuevo", moneda },
      modo: "nuevo",
      titulo: "Nuevo movimiento",
      vez,
    });
  }

  const lineas = useMemo(
    () =>
      datos && persona
        ? lineasDe(datos, [persona], (id) => nombreDe(cat, id), sumarMeses(mes, HORIZONTE), moneda)
        : [],
    [datos, persona, cat, mes, moneda],
  );
  const hastaMes = useMemo(() => lineas.filter((l) => l.mes <= mes), [lineas, mes]);

  function abrirSaldar(l?: Linea) {
    if (!persona) return;
    vez += 1;
    setSaldar({ persona, pago: l?.pagoFila, moneda, vez });
  }
  function compartir() {
    if (!persona) return;
    vez += 1;
    setImagen({ persona, mes, moneda, lineas: hastaMes, vez });
  }

  const listo = !!datos && !!persona && !falta;
  const sinPersona = !!cat.personas.length && !persona;

  // lo que ya se dividió tendría que quedar en dos lugares: con esa persona, el grupo se arma pasando lo cargado
  const tieneCuenta = useQuery(consultas.invitaciones()).data?.some(
    (i) => i.persona_id === persona?.id && estadoDeCuenta(i).que === "con",
  );
  const seOfrece = useMemo(
    () =>
      !!tieneCuenta &&
      !!datos &&
      !!persona &&
      (["ARS", "USD"] as const).every(
        (m) => !lineasDe(datos, [persona], () => "", sumarMeses(mesHoy, HORIZONTE), m).length,
      ),
    [tieneCuenta, datos, persona, mesHoy],
  );

  useCargar("Cargar movimiento", cargar, !sinPersona);

  return (
    <>
      <Encabezado
        titulo={titulo}
        mes={<MesNav mes={mes} onChange={setMes} />}
        moneda={<MonedaTabs value={moneda} onChange={setMoneda} />}
        acciones={
          <>
            <Button
              variant="secondary"
              icon="hand-money"
              onClick={() => abrirSaldar()}
              disabled={!listo}
            >
              Saldar
            </Button>
            <Button variant="secondary" icon="share" onClick={compartir} disabled={!listo}>
              Compartir imagen
            </Button>
          </>
        }
        ajustes={[
          { label: "Compartir imagen", icon: "share", onClick: compartir, disabled: !listo },
          moneda === "ARS"
            ? {
                label: "Ver en dólares",
                icon: "dollar-minimalistic",
                onClick: () => setMoneda("USD"),
              }
            : { label: "Ver en pesos", icon: "banknote-2", onClick: () => setMoneda("ARS") },
        ]}
      />
      {error ? (
        <div className="pagina">
          <EmptyState
            size="page"
            illustration="error"
            title={
              persona ? `No se pudo traer la cuenta con ${titulo}` : "No se pudo traer la cuenta"
            }
            actions={[{ label: "Probar de nuevo", icon: "refresh", onClick: reintentar }]}
          >
            Revisá la conexión y probá de nuevo. Lo que ya cargaste no se perdió.
          </EmptyState>
        </div>
      ) : sinPersona ? (
        <div className="pagina">
          <EmptyState
            size="page"
            illustration="movimiento"
            title="No encontramos a esta persona"
            actions={[
              {
                label: "Ir a Configuración",
                icon: "settings",
                variant: "primary",
                to: "/configuracion",
              },
            ]}
          >
            Puede que la hayas borrado o que ahora tenga otro nombre. Las que tenés están en
            Configuración, en Personas.
          </EmptyState>
        </div>
      ) : !listo || !persona ? (
        <CargandoCuenta />
      ) : (
        <>
          {seOfrece && (
            <div className="pagina">
              <OfrecerGrupo persona={persona} />
            </div>
          )}
          <CuentaConPersona
            persona={persona}
            lineas={lineas}
            hastaMes={hastaMes}
            mes={mes}
            hoyF={hoyF}
            moneda={moneda}
            onPago={abrirSaldar}
            onSaldar={() => abrirSaldar()}
          />
        </>
      )}
      <PanelSaldar apertura={saldar} onCerrar={() => setSaldar(null)} datos={datos} />
      <PanelImagen apertura={imagen} onCerrar={() => setImagen(null)} />
      <PanelMovimiento apertura={mov} onCerrar={() => setMov(null)} />
    </>
  );
}
