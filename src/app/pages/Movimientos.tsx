import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { consultas } from "../../data";
import {
  type Currency,
  type Fecha,
  type Mes,
  mesDe,
  partesDeFecha,
  partesDeMes,
  sumarMeses,
} from "../../domain";
import {
  Button,
  type EmptyAction,
  EmptyState,
  Loading,
  marca,
  Skeleton,
  Table,
  type TableColumn,
  Tabs,
  TextField,
} from "../ds";
import { type FilaMov, filasDeMovimientos, type Grupo } from "../filas";
import { hoy, MESES, nombreMes } from "../formato";
import { useCatalogo } from "../panel/catalogo";
import { diaDePago } from "../panel/formulario";
import { type Apertura, PanelMovimiento } from "../panel/PanelMovimiento";
import { useAtajo } from "../useAtajo";
import { Encabezado } from "./Encabezado";
import "./movimientos.css";

const FILTROS: [Grupo | "todo", string][] = [
  ["todo", "Todos"],
  ["Daily", "Daily"],
  ["Fijo", "Fijos"],
  ["Cuotas", "Cuotas"],
  ["Único", "Únicos"],
  ["Ingreso", "Ingresos"],
  ["Compartido", "Compartidos"],
];
const DIAS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const sinTildes = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
const etiquetaMes = (m: Mes) => `${cap(nombreMes(m))} ${partesDeMes(m).anio}`;

/** «Hoy», «Domingo 13»; con el año entero, «Domingo 13 de diciembre». */
function nombreDia(f: Fecha, hoyF: Fecha, conMes: boolean) {
  if (f === hoyF) return "Hoy";
  const { anio, mes, dia } = partesDeFecha(f);
  const semana = DIAS[new Date(anio, mes - 1, dia).getDay()];
  return conMes ? `${semana} ${dia} de ${MESES[mes - 1]}` : `${semana} ${dia}`;
}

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
  const cat = useCatalogo();

  const todas = useMemo(
    () =>
      filasDeMovimientos({
        movimientos: movs.data ?? [],
        fijos: fijos.data ?? [],
        montos: montos.data ?? [],
        planes: planes.data ?? [],
        pagos: pagos.data ?? [],
        cat,
        desde,
        hasta,
        hoy: hoyF,
      }).filter((r) => r.moneda === moneda),
    [movs.data, fijos.data, montos.data, planes.data, pagos.data, cat, desde, hasta, hoyF, moneda],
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
      eyebrow: "Movimientos",
      titulo: "Nuevo movimiento",
      icon: "add-circle",
      vez,
    });
  }
  function abrir(r: FilaMov) {
    if (!r.abre) return;
    vez += 1;
    setApertura({
      base: r.abre,
      modo: "editar",
      eyebrow: "Editar movimiento",
      titulo: r.descripcion,
      icon: r.icon,
      desc: r.origen,
      vez,
    });
  }

  useAtajo("n", cargar);

  const cargando = !movs.data && movs.isPending;
  const error = !movs.data && movs.isError;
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
      brand: (r) => (r.medio.startsWith("Paga ") ? null : marca(r.medio)),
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

  return (
    <>
      <Encabezado
        titulo="Movimientos"
        acciones={
          <>
            <div className="mes-nav">
              <Button
                variant="ghost"
                icon="alt-arrow-left"
                iconOnly
                aria-label={etiquetaMes(sumarMeses(mes, -1))}
                onClick={() => setMes((m) => sumarMeses(m, -1))}
              />
              <span className="mes-nav__label" aria-live="polite">
                {etiquetaMes(mes)}
              </span>
              <Button
                variant="ghost"
                icon="alt-arrow-right"
                iconOnly
                aria-label={etiquetaMes(sumarMeses(mes, 1))}
                onClick={() => setMes((m) => sumarMeses(m, 1))}
              />
            </div>
            <Tabs
              items={[
                { value: "ARS", label: "ARS" },
                { value: "USD", label: "USD" },
              ]}
              value={moneda}
              onChange={(v) => setMoneda(v as Currency)}
              variant="segmented"
              aria-label="Moneda"
            />
            <Button variant="primary" icon="add-circle" kbd="N" onClick={cargar}>
              Cargar movimiento
            </Button>
          </>
        }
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
                items={FILTROS.map(([value, label]) => ({
                  value,
                  label,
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
                  groupBy={(r) => nombreDia(r.fecha, hoyF, anual)}
                  groupTotal="importe"
                  onRowClick={abrir}
                  rowClickable={(r) => !!r.abre}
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
    </>
  );
}
