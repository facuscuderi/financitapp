import { useNavigate, useRouterState } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import type { DatosDelGrupo } from "../../data";
import { cuentaDelGrupo } from "../../data/grupoCuenta";
import { type Currency, isZero, type Mes, type Money, mesDe, sumarMeses } from "../../domain";
import type { Dolar } from "../cambio";
import { alDia, type Linea, lineasDe, type Persona, saldoDe } from "../compartido";
import {
  Amount,
  EmptyState,
  type IconName,
  Loading,
  Skeleton,
  SwipePanels,
  Table,
  type TableColumn,
  Tabs,
} from "../ds";
import { hoy, nombreMes } from "../formato";
import {
  type FilaDeGrupo,
  type GrupoCon,
  ladosDe,
  quePagaron,
  quienDebe,
  simboloDe,
  sumanDesde,
} from "../grupo";
import { useCatalogo } from "../panel/catalogo";
import { nombreDe } from "../panel/formulario";
import { type Apertura, PanelMovimiento } from "../panel/PanelMovimiento";
import { type AperturaSaldar, PanelSaldar } from "../panel/PanelSaldar";
import { useCargar } from "../shell/cargar";
import { useCompartido } from "../useCompartido";
import { useDolarDelGrupo } from "../useDolarDelGrupo";
import { useDatosDelGrupo } from "../useGrupo";
import { useTelefono } from "../useTelefono";
import { Actividad } from "./ActividadDeGrupo";
import { CargandoCuenta } from "./CuentaCompartida";
import { CuentaConPersona } from "./CuentaConPersona";
import { Encabezado } from "./Encabezado";
import { Historial, MesViejo } from "./HistorialDeGrupo";
import { MesNav } from "./MesNav";
import { MonedaTabs } from "./MonedaTabs";
import { ListaDeFilas, Pagaron, PagoEnDolares, ParteDeFila, SaldoDelGrupo } from "./PiezasDeGrupo";
import "./grupo.css";

let vez = 0;

/** Hasta dónde se miran las cuotas de la cuenta de antes: un plan llega a 24. */
const HORIZONTE = 24;

type Vista = "grupo" | "actividad" | "historial" | "antes";
type Parte = "daily" | "mes";

/** El grupo con alguien que tiene su cuenta (`/compartido/agos`): lo ven los dos igual, cada uno desde su lado. */
export function ConGrupo({ g, persona }: { g: GrupoCon; persona: Persona }) {
  const hoyF = hoy();
  const [mes, setMes] = useState<Mes>(mesDe(hoyF));
  const [moneda, setMoneda] = useState<Currency>("ARS");
  const [parte, setParte] = useState<Parte | null>(null);
  const [mov, setMov] = useState<Apertura | null>(null);
  const [pago, setPago] = useState<AperturaSaldar | null>(null);
  const [pagoDeAntes, setPagoDeAntes] = useState<AperturaSaldar | null>(null);
  const telefono = useTelefono();
  const navigate = useNavigate();
  const { datos, error, reintentar } = useDatosDelGrupo(g);
  const dolar = useDolarDelGrupo(datos, g, moneda);
  const antes = useCuentaDeAntes(persona, mes, moneda);

  const hash = useRouterState({ select: (s) => s.location.hash });
  const conHistorial = !!datos?.historial.length;
  const vistas: { value: Vista; label: string; icon: IconName }[] = [
    { value: "grupo", label: "Grupo", icon: "users-group-rounded" },
    { value: "actividad", label: "Actividad", icon: "clock-circle" },
  ];
  if (conHistorial) vistas.push({ value: "historial", label: "Historial", icon: "history" });
  // con el historial, lo de antes ya está ahí: la cuenta vieja se ve solo si quedó algo
  if (antes.hay && (!conHistorial || antes.queda))
    vistas.push({ value: "antes", label: "Cuenta de antes", icon: "history" });
  const vista = vistas.find((v) => v.value === hash)?.value ?? "grupo";

  function ver(v: Vista) {
    // en el teléfono cada una entra al historial: el gesto de volver trae de nuevo el grupo
    void navigate({ to: ".", hash: v === "grupo" ? "" : v, replace: !telefono });
  }
  function irAlMes(m: Mes) {
    setMes(m);
    if (vista === "historial" || vista === "actividad") ver("grupo");
  }

  const viejo = mes < g.desde;
  const nuevo =
    !!datos &&
    !viejo &&
    !datos.historial.length &&
    !datos.pagos.length &&
    !datos.gastos.some((x) => !x.borrado_at);
  const conSaldo =
    vista === "grupo" && !!datos && !viejo && (nuevo || (!dolar.esperando && !dolar.error));

  function cargar() {
    vez += 1;
    setMov({
      base: { kind: "nuevo", moneda, con: g.persona },
      modo: "nuevo",
      titulo: "Nuevo movimiento",
      vez,
      // la cuenta es una y va en pesos: un pago en pesos la deja justo a mano, y uno en dólares se movería con el dólar
      pago: { persona, moneda: "ARS", grupo: { g } },
    });
  }
  function abrirPago(pago: DatosDelGrupo["pagos"][number]) {
    vez += 1;
    setPago({ persona, moneda, vez, grupo: { g, pago } });
  }
  function abrirPagoDeAntes(l?: Linea) {
    vez += 1;
    setPagoDeAntes({ persona, pago: l?.pagoFila, moneda, vez });
  }
  function abrir(r: FilaDeGrupo) {
    if (!r.linea) return setMes(sumarMeses(mes, -1));
    if (r.linea.pago) return abrirPago(r.linea.pago);
    if (!r.linea.gasto) return;
    vez += 1;
    setMov({
      base: { kind: "gasto", id: r.linea.gasto.id, moneda },
      modo: "editar",
      titulo: r.desc,
      vez,
    });
  }

  // la cuenta de antes ya no lleva gastos: ahí solo se anota lo que se pagan
  const enAntes = vista === "antes";
  useCargar(
    enAntes ? "Cargar pago" : "Cargar movimiento",
    enAntes ? () => abrirPagoDeAntes() : cargar,
    enAntes ? !!antes.datos : conSaldo && !nuevo,
  );

  const enDolares = moneda === "USD";
  return (
    <>
      <Encabezado
        titulo={g.nombre}
        mes={
          telefono && (vista === "historial" || vista === "actividad") ? undefined : (
            <MesNav mes={mes} onChange={irAlMes} />
          )
        }
        moneda={<MonedaTabs value={moneda} onChange={setMoneda} />}
        volver={
          vista === "grupo" ? undefined : { a: `el grupo con ${g.nombre}`, ir: () => ver("grupo") }
        }
        ajustes={[
          ...vistas
            .filter((v) => v.value !== vista && v.value !== "grupo")
            .map((v) => ({ label: v.label, icon: v.icon, onClick: () => ver(v.value) })),
          {
            label: enDolares ? "Ver en pesos" : "Ver en dólares",
            icon: enDolares ? "banknote-2" : "dollar-minimalistic",
            onClick: () => setMoneda(enDolares ? "ARS" : "USD"),
          },
        ]}
      />
      <div className="pagina grupo">
        {!telefono && (
          <Tabs
            items={vistas}
            value={vista}
            onChange={(v) => ver(v as Vista)}
            variant="line"
            aria-label={`Qué ver con ${g.nombre}`}
            className="grupo-vistas"
          />
        )}
        {vista === "actividad" ? (
          <Actividad g={g} />
        ) : vista === "antes" ? null : error ? (
          <NoCargo reintentar={reintentar} />
        ) : !datos ? (
          <CargandoGrupo nombre={g.nombre} telefono={telefono} />
        ) : vista === "historial" ? (
          <Historial datos={datos} g={g} moneda={moneda} onMes={irAlMes} />
        ) : viejo ? (
          <MesViejo datos={datos} g={g} mes={mes} moneda={moneda} onMes={setMes} />
        ) : nuevo ? (
          <GrupoNuevo g={g} cargar={cargar} />
        ) : dolar.error ? (
          <NoCargo reintentar={dolar.reintentar} />
        ) : dolar.esperando ? (
          <CargandoGrupo nombre={g.nombre} telefono={telefono} />
        ) : (
          <DelGrupo
            cambio={dolar.cambio}
            datos={datos}
            g={g}
            mes={mes}
            moneda={moneda}
            hoyF={hoyF}
            telefono={telefono}
            parte={parte}
            onParte={setParte}
            onFila={abrir}
          />
        )}
      </div>
      {vista === "antes" &&
        (antes.datos ? (
          <CuentaConPersona
            persona={persona}
            lineas={antes.lineas}
            hastaMes={antes.hastaMes}
            mes={mes}
            hoyF={hoyF}
            moneda={moneda}
            onPago={abrirPagoDeAntes}
          />
        ) : (
          <CargandoCuenta />
        ))}
      <PanelMovimiento apertura={mov} onCerrar={() => setMov(null)} />
      <PanelSaldar apertura={pago} onCerrar={() => setPago(null)} />
      <PanelSaldar
        apertura={pagoDeAntes}
        onCerrar={() => setPagoDeAntes(null)}
        datos={antes.datos}
      />
    </>
  );
}

/** Lo que llevabas solo vos con esa persona antes del grupo, y lo que sigue ahí (los fijos que dividen). */
function useCuentaDeAntes(persona: Persona, mes: Mes, moneda: Currency) {
  const cat = useCatalogo();
  const { datos } = useCompartido();
  return useMemo(() => {
    const hasta = sumarMeses(mes, HORIZONTE);
    const lineas = datos
      ? lineasDe(datos, [persona], (id) => nombreDe(cat, id), hasta, moneda)
      : [];
    const hastaMes = lineas.filter((l) => l.mes <= mes);
    return {
      datos,
      lineas,
      hastaMes,
      hay: lineas.length > 0,
      queda: !isZero(saldoDe(hastaMes, [persona.id], moneda)),
    };
  }, [datos, cat, persona, mes, moneda]);
}

function NoCargo({ reintentar }: { reintentar: () => void }) {
  return (
    <EmptyState
      size="page"
      tone="error"
      illustration="error"
      title="No se pudo traer el grupo"
      actions={[{ label: "Probar de nuevo", icon: "refresh", onClick: reintentar }]}
    >
      Revisá la conexión y probá de nuevo. Lo que cargaron no se perdió.
    </EmptyState>
  );
}

function CargandoGrupo({ nombre, telefono }: { nombre: string; telefono: boolean }) {
  const lado = (titulo: string) => (
    <section className="lado">
      <div className="lado__titulo">
        <h2 className="h2">{titulo}</h2>
        <Skeleton kind="text" width={110} />
      </div>
      <Skeleton kind="table" rows={6} columns={["1fr", 60, 130]} />
    </section>
  );
  return (
    <Loading label={`Cargando el grupo con ${nombre}`}>
      <section className="grupo-saldo">
        <span className="k">Saldo con {nombre}</span>
        <Skeleton kind="amount-xl" />
        <Skeleton kind="text" width={160} />
      </section>
      <div className="lados">
        {lado("Daily")}
        {!telefono && lado("Del mes")}
      </div>
    </Loading>
  );
}

const inicial = (s: string) => s.trim().charAt(0).toUpperCase();

function GrupoNuevo({ g, cargar }: { g: GrupoCon; cargar: () => void }) {
  const { nombre } = g;
  return (
    <EmptyState
      size="page"
      illustration="grupo"
      initials={[inicial(g.tuNombre), inicial(nombre)]}
      title={`El grupo con ${nombre} está en cero`}
      actions={[
        { label: "Cargar movimiento", icon: "add-circle", variant: "primary", onClick: cargar },
      ]}
    >
      Cargá el primer gasto de los dos. {nombre} lo ve en el momento, y cada uno suma su parte a su
      Daily.
    </EmptyState>
  );
}

const COLUMNAS: TableColumn<FilaDeGrupo>[] = [
  { key: "desc", label: "Concepto", lead: { pre: (r) => r.tag } },
  {
    key: "pago",
    label: "Pagó",
    muted: true,
    width: 72,
    render: (_, r) => (r.original ? <PagoEnDolares r={r} /> : r.pago),
  },
  {
    key: "parte",
    label: "Parte",
    align: "right",
    width: 136,
    render: (_, r) => <ParteDeFila r={r} />,
  },
];
/** Con algo en dólares, quién pagó dice también cuánto era: «Agos, US$ 1.250,50». */
const columnasDe = (cols: TableColumn<FilaDeGrupo>[], filas: readonly FilaDeGrupo[]) =>
  filas.some((r) => r.original)
    ? cols.map((c) => (c.key === "pago" ? { ...c, width: 148 } : c))
    : cols;
/** «Saldada $ 37.500,00» es más larga que un monto con signo. */
const COLUMNAS_DEL_MES = COLUMNAS.map((c) => (c.key === "parte" ? { ...c, width: 184 } : c));

function DelGrupo(p: {
  datos: DatosDelGrupo;
  cambio: Dolar | null;
  g: GrupoCon;
  mes: Mes;
  moneda: Currency;
  hoyF: string;
  telefono: boolean;
  parte: Parte | null;
  onParte: (x: Parte) => void;
  onFila: (r: FilaDeGrupo) => void;
}) {
  const { datos, g, mes, moneda, telefono, cambio } = p;
  const c = useMemo(
    () => cuentaDelGrupo(datos, g.yo, mes, moneda, cambio),
    [datos, g, mes, moneda, cambio],
  );
  const lados = useMemo(() => ladosDe(c, g, mes), [c, g, mes]);
  const nombre = nombreMes(mes);
  const desde = sumanDesde(c.lineas);
  const saldo = c.saldo.amount;

  const pagaron = (lado: typeof c.daily) => {
    const x = quePagaron(lado, g);
    return x ? <Pagaron {...x} nombre={g.nombre} /> : null;
  };
  const partes = [
    {
      id: "daily" as const,
      titulo: "Daily",
      icon: "cart-large-minimalistic" as const,
      suma: c.daily.efecto,
      pagaron: pagaron(c.daily) ?? "Sin gastos todavía",
      filas: lados.daily,
      vacio: `Todavía no hay nada en el daily de ${nombre}.${
        saldo > 0n
          ? ` Lo que pague ${g.nombre} va tapando lo que te debe.`
          : saldo < 0n
            ? " Lo que pagues vos va tapando lo que debés."
            : ""
      }`,
      columnas: columnasDe(COLUMNAS, lados.daily),
      caption: `Daily con ${g.nombre} en ${nombre}`,
    },
    {
      id: "mes" as const,
      titulo: "Del mes",
      icon: "calendar" as const,
      suma: lados.sumaDelMes,
      pagaron:
        pagaron(c.delMes) ??
        (desde ? `Las cuotas suman desde ${nombreMes(desde)}` : "Sin gastos todavía"),
      filas: lados.delMes,
      vacio: `Todavía no hay cuotas ni únicos en ${nombre}.`,
      columnas: columnasDe(COLUMNAS_DEL_MES, lados.delMes),
      caption: `Únicos y cuotas con ${g.nombre} en ${nombre}`,
    },
  ];
  const suma = (m: Money) => (
    <Amount
      money={m}
      currency={simboloDe(moneda)}
      size="md"
      tone="auto"
      sign={isZero(m) ? "auto" : "always"}
    />
  );
  const arriba = (
    <SaldoDelGrupo
      label={quienDebe(c.saldo, g.nombre)}
      saldo={c.saldo}
      pie={telefono ? undefined : alDia(mes, p.hoyF)}
      telefono={telefono}
    />
  );

  if (telefono) {
    // sin nada en el daily abre en lo del mes
    const parte = p.parte ?? (lados.daily.length || !lados.delMes.length ? "daily" : "mes");
    return (
      <>
        {arriba}
        <Tabs
          items={partes.map((x) => ({ value: x.id, label: x.titulo, icon: x.icon }))}
          value={parte}
          onChange={(v) => p.onParte(v as Parte)}
          variant="line"
          full
          swipe="partes-del-grupo"
          aria-label="Qué ver"
          className="grupo-partes"
        />
        <SwipePanels className="grupo-swipe" id="partes-del-grupo">
          {partes.map((x) => (
            <section key={x.id} role="tabpanel" aria-label={x.titulo}>
              <div className="grupo-suma">
                <span className="k pagaron">{x.pagaron}</span>
                {suma(x.suma)}
              </div>
              {x.filas.length ? (
                <ListaDeFilas filas={x.filas} onFila={p.onFila} />
              ) : (
                <p className="grupo-vacio">{x.vacio}</p>
              )}
            </section>
          ))}
        </SwipePanels>
      </>
    );
  }
  return (
    <>
      {arriba}
      <div className="lados">
        {partes.map((x) => (
          <section key={x.id} className="lado">
            <div className="lado__cabeza">
              <div className="lado__titulo">
                <h2 className="h2">{x.titulo}</h2>
                {suma(x.suma)}
              </div>
              <span className="k pagaron">{x.pagaron}</span>
            </div>
            {x.filas.length ? (
              <Table
                caption={x.caption}
                columns={x.columnas}
                rows={x.filas}
                onRowClick={p.onFila}
                animateRows
              />
            ) : (
              <p className="prosa">{x.vacio}</p>
            )}
          </section>
        ))}
      </div>
    </>
  );
}
