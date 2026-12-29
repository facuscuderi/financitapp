import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { consultas } from "../../data";
import { type Currency, type Mes, mesDe, partesDeMes } from "../../domain";
import {
  type EmptyAction,
  EmptyState,
  type IconName,
  Loading,
  Skeleton,
  Table,
  type TableColumn,
  Tabs,
  TextField,
} from "../ds";
import { type FilaMov, filasDeMovimientos, type Grupo } from "../filas";
import { hoy, nombreDelDia, nombreMes } from "../formato";
import { marcaDeMedio, useCatalogo } from "../panel/catalogo";
import { diaDePago } from "../panel/formulario";
import { type Apertura, PanelMovimiento } from "../panel/PanelMovimiento";
import { type AperturaSaldar, PanelSaldar } from "../panel/PanelSaldar";
import { useCargar } from "../shell/cargar";
import { useCambio } from "../useCambio";
import { usePagosDeGrupos } from "../useGrupo";
import { Encabezado } from "./Encabezado";
import { MesNav } from "./MesNav";
import { MonedaTabs } from "./MonedaTabs";
import "./movimientos.css";

const FILTROS: [Grupo | "todo", string, IconName][] = [
  ["todo", "Todos", "list"],
  ["Daily", "Daily", "cart-large-minimalistic"],
  ["Fijo", "Fijos", "refresh"],
  ["Cuotas", "Cuotas", "calendar"],
  ["Único", "Únicos", "bill-list"],
  ["Ingreso", "Ingresos", "arrow-left-down"],
  ["Compartido", "Compartidos", "users-group-rounded"],
];
const sinTildes = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

let vez = 0;

/** Movimientos: todo lo del mes por día, para buscar, filtrar, cargar, editar y borrar. */
export function Movimientos() {
  const hoyF = hoy();
  const [mes, setMes] = useState<Mes>(() => mesDe(hoyF));
  const [moneda, setMoneda] = useState<Currency>("ARS");
  const [filtro, setFiltro] = useState<Grupo | "todo">("todo");
  const [q, setQ] = useState("");
  const [enAnio, setEnAnio] = useState(false);
  const [apertura, setApertura] = useState<Apertura | null>(null);
  const [saldar, setSaldar] = useState<AperturaSaldar | null>(null);

  // con «Buscar en todo el año» la búsqueda mira los doce meses del año del mes que estás viendo
  const anio = partesDeMes(mes).anio;
  const anual = enAnio && !!q.trim();
  const desde = anual ? `${anio}-01-01` : `${mes}-01`;
  const hasta = anual ? `${anio}-12-31` : diaDePago(mes, 31);

  const movs = useQuery(consultas.movimientosEntre(desde, hasta));
  const pagos = useQuery(consultas.pagosEntre(desde, hasta));
  const fijos = useQuery(consultas.fijos());
  const montos = useQuery(consultas.fijoMontos());
  const planes = useQuery(consultas.planes());
  const pagosDeGrupo = usePagosDeGrupos();
  const cat = useCatalogo();
  const { cambio, esperando, error: sinDolar } = useCambio(mesDe(desde), moneda);

  const todas = useMemo(
    () =>
      filasDeMovimientos({
        movimientos: movs.data ?? [],
        fijos: fijos.data ?? [],
        montos: montos.data ?? [],
        planes: planes.data ?? [],
        pagos: pagos.data ?? [],
        pagosDeGrupo,
        cat,
        desde,
        hasta,
        hoy: hoyF,
        moneda,
        cambio,
      }),
    [
      movs.data,
      fijos.data,
      montos.data,
      planes.data,
      pagos.data,
      pagosDeGrupo,
      cat,
      desde,
      hasta,
      hoyF,
      moneda,
      cambio,
    ],
  );
  const buscado = sinTildes(q.trim());
  const vistas = todas.filter(
    (r) =>
      (filtro === "todo" || r.grupo === filtro) &&
      (!buscado || sinTildes(r.descripcion).includes(buscado)),
  );

  function cargar() {
    vez += 1;
    setApertura({
      base: { kind: "nuevo", moneda },
      modo: "nuevo",
      titulo: "Nuevo movimiento",
      vez,
    });
  }
  function abrir(r: FilaMov) {
    const deGrupo = r.pagoDeGrupo;
    const suya = deGrupo?.g.persona ?? r.pago?.persona_id;
    const persona = cat.personas.find((x) => x.id === suya);
    if (deGrupo && persona) {
      vez += 1;
      setSaldar({ persona, moneda: deGrupo.pago.moneda as Currency, vez, grupo: deGrupo });
      return;
    }
    if (r.pago && persona) {
      vez += 1;
      // en su moneda, aunque la vista esté en la otra
      setSaldar({ persona, pago: r.pago, moneda: r.pago.moneda as Currency, vez });
      return;
    }
    if (!r.abre) return;
    vez += 1;
    setApertura({
      base: r.abre,
      modo: "editar",
      titulo: r.descripcion,
      desc: r.origen,
      vez,
    });
  }

  const cargando = (!movs.data && movs.isPending) || esperando;
  const error = (!movs.data && movs.isError) || sinDolar;
  const deQue =
    filtro === "todo" ? "" : `${FILTROS.find(([v]) => v === filtro)?.[1].toLowerCase()} de `;
  const nombre = nombreMes(mes);
  const textoVacio = buscado
    ? `Nada con «${q.trim()}» en ${deQue}${anual ? `${anio} tampoco` : nombre}`
    : `No hay ${filtro === "todo" ? "movimientos" : (FILTROS.find(([v]) => v === filtro)?.[1].toLowerCase() ?? "")} en ${nombre}`;
  const bajadaVacio = buscado
    ? anual
      ? "Probá con otra palabra: buscamos en el nombre de cada movimiento."
      : "Puede estar en otro mes o anotado con otro nombre."
    : "Cuando cargues uno o entre de tus cuentas, aparece acá.";
  const accionesVacio: EmptyAction[] = [];
  if (buscado && !anual)
    accionesVacio.push({ label: "Buscar en todo el año", onClick: () => setEnAnio(true) });
  if (filtro !== "todo")
    accionesVacio.push({ label: "Ver todos los tipos", onClick: () => setFiltro("todo") });
  if (buscado)
    accionesVacio.push({
      label: "Borrar búsqueda",
      variant: "ghost",
      onClick: () => {
        setQ("");
        setEnAnio(false);
      },
    });

  const cols: TableColumn<FilaMov>[] = [
    { key: "descripcion", label: "Movimiento", lead: {} },
    { key: "tipo", label: "Tipo", tag: true, width: 140, mobile: false },
    {
      key: "medio",
      label: "Medio",
      muted: true,
      width: 200,
      mobile: false,
      brand: (r) => marcaDeMedio(r.medio),
    },
    { key: "reparto", label: "Reparto", muted: true, width: 180, mobile: false },
    {
      key: "importe",
      label: "Tu parte",
      amount: true,
      tone: "auto",
      sign: "always",
      width: 180,
      currency: moneda === "ARS" ? "$" : "US$",
    },
  ];

  useCargar("Cargar movimiento", cargar);

  return (
    <>
      <Encabezado
        titulo="Movimientos"
        mes={<MesNav mes={mes} onChange={setMes} />}
        moneda={<MonedaTabs value={moneda} onChange={setMoneda} />}
      />
      {error ? (
        <div className="pagina">
          <EmptyState
            size="page"
            illustration="error"
            title={`No se pudieron traer los movimientos de ${nombre}`}
            actions={[{ label: "Probar de nuevo", icon: "refresh", onClick: () => movs.refetch() }]}
          >
            Revisá la conexión y probá de nuevo. Lo que ya cargaste no se perdió.
          </EmptyState>
        </div>
      ) : cargando ? (
        <Loading label="Cargando movimientos">
          <div className="pagina movs-cargando">
            <div className="sec__head movs-cabeza">
              <Skeleton width={460} height={14} />
              <Skeleton width={280} height={36} radius="var(--radius-md)" />
            </div>
            <Skeleton kind="table" rows={9} columns={["1fr", 140, 200, 180, 180]} />
          </div>
        </Loading>
      ) : (
        <div className="pagina">
          <section className="movs">
            <div className="sec__head movs-cabeza">
              <Tabs
                items={FILTROS.map(([value, label, icon]) => ({
                  value,
                  label,
                  icon,
                  count:
                    value === "todo" ? todas.length : todas.filter((r) => r.grupo === value).length,
                }))}
                value={filtro}
                onChange={(v) => setFiltro(v as Grupo | "todo")}
                variant="line"
                aria-label="Tipo de movimiento"
                className="movs-filtros"
              />
              <TextField
                icon="magnifer"
                placeholder={`Buscar en ${nombre}`}
                aria-label="Buscar movimientos"
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setEnAnio(false);
                }}
                className="movs-buscar"
              />
            </div>
            {vistas.length ? (
              <>
                <Table
                  caption={`Movimientos de ${nombre} por día, con tu parte de cada uno`}
                  columns={cols}
                  rows={vistas}
                  groupBy={(r) => nombreDelDia(r.fecha, hoyF, anual)}
                  groupTotal="importe"
                  onRowClick={abrir}
                  rowClickable={(r) => !!r.abre || !!r.pago || !!r.pagoDeGrupo}
                />
                <span className="k">
                  Tocá un movimiento para editarlo o borrarlo. Lo compartido muestra solo tu parte.
                </span>
              </>
            ) : (
              <EmptyState
                size="page"
                illustration={buscado ? "busqueda" : "movimiento"}
                title={textoVacio}
                actions={accionesVacio}
              >
                {bajadaVacio}
              </EmptyState>
            )}
          </section>
        </div>
      )}
      <PanelMovimiento apertura={apertura} onCerrar={() => setApertura(null)} />
      <PanelSaldar apertura={saldar} onCerrar={() => setSaldar(null)} />
    </>
  );
}
