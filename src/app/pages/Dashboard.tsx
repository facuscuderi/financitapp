import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { lazy, Suspense, useMemo, useState } from "react";
import { consultas } from "../../data";
import { quienTeInvito } from "../../data/supabase";
import {
  type Currency,
  diasDelMes,
  type Fecha,
  mesDe,
  partesDeFecha,
  partesDeMes,
  sumarDias,
  sumarMeses,
} from "../../domain";
import { loQueSeViene, type Proximo } from "../dashboard";
import { Amount, ButtonLink, EmptyState, Loading, Skeleton, Table, type TableColumn } from "../ds";
import { type FilaMov, filasDeMovimientos } from "../filas";
import { fechaCorta, hoy, nombreDelDia, nombreMes } from "../formato";
import { gastoDelMes, porcentaje } from "../gasto";
import { OFERTA, tocaOfrecer, vaLaFranja } from "../oferta";
import { marcaDeMedio, useCatalogo } from "../panel/catalogo";
import { diaDePago } from "../panel/formulario";
import { type AperturaFijo, PanelFijo } from "../panel/PanelFijo";
import { type Apertura, PanelMovimiento } from "../panel/PanelMovimiento";
import { useCargar } from "../shell/cargar";
import { useCambio } from "../useCambio";
import { useGrupos, usePagosDeGrupos } from "../useGrupo";
import { usePatrimonio } from "../usePatrimonio";
import { Encabezado } from "./Encabezado";
import { MonedaTabs } from "./MonedaTabs";
import { EvolucionPatrimonio, Patrimonio, PatrimonioCargando } from "./Patrimonio";
import "./dashboard.css";

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** Cuántos movimientos muestra la última sección. */
const ULTIMOS = 6;

const FranjaNotificaciones = lazy(() =>
  import("../panel/FranjaNotificaciones").then((m) => ({ default: m.FranjaNotificaciones })),
);

let vez = 0;

/** A quien invitaron y todavía no tiene un grupo, las notificaciones. Con «Ahora no» descansa igual que el modal del Shell. */
function OfertaEnElInicio() {
  const { grupos, listo } = useGrupos();
  const [invito] = useState(() =>
    tocaOfrecer(localStorage.getItem(OFERTA), Date.now()) ? quienTeInvito() : null,
  );
  if (!invito || !listo || !vaLaFranja({ invito, grupos: grupos.length, ruta: "/" })) return null;
  return (
    <Suspense>
      <FranjaNotificaciones quien={invito} />
    </Suspense>
  );
}

/** Dashboard: patrimonio y el mes arriba, la evolución con dónde está la plata, lo que se viene y lo último. */
export function Dashboard() {
  const hoyF = hoy();
  const mes = mesDe(hoyF);
  const [moneda, setMoneda] = useState<Currency>("ARS");
  const [apertura, setApertura] = useState<Apertura | null>(null);
  const [aperturaFijo, setAperturaFijo] = useState<AperturaFijo | null>(null);

  // la misma lista que Gasto del mes (11 meses atrás a 4 adelante): el mes y los vencimientos que vienen
  const desde = sumarMeses(mes, -11);
  const hasta = sumarMeses(mes, 4);
  const movs = useQuery(consultas.movimientosDeMeses(desde, hasta));
  const facturas = useQuery(consultas.facturasCobradas(`${desde}-01`, diaDePago(hasta, 31)));
  const fijos = useQuery(consultas.fijos());
  const montos = useQuery(consultas.fijoMontos());
  const planes = useQuery(consultas.planes());
  // lo último que pasó, por fecha (no por mes de impacto), como en Movimientos
  const hace30: Fecha = sumarDias(hoyF, -30);
  const recientes = useQuery(consultas.movimientosEntre(hace30, hoyF));
  const pagos = useQuery(consultas.pagosEntre(hace30, hoyF));
  const pagosDeGrupo = usePagosDeGrupos();
  const pendientes = useQuery(consultas.aConfirmar());
  const cat = useCatalogo();
  const patrimonio = usePatrimonio(moneda);
  const { cambio, esperando } = useCambio(mesDe(hace30), moneda);

  const datos = useMemo(
    () => ({
      movimientos: movs.data ?? [],
      fijos: fijos.data ?? [],
      montos: montos.data ?? [],
      planes: planes.data ?? [],
      facturas: facturas.data ?? [],
      cat,
      cambio,
    }),
    [movs.data, fijos.data, montos.data, planes.data, facturas.data, cat, cambio],
  );
  const delMes = useMemo(() => gastoDelMes(datos, mes, moneda), [datos, mes, moneda]);
  const proximos = useMemo(() => loQueSeViene(datos, hoyF, moneda), [datos, hoyF, moneda]);
  const ultimos = useMemo(
    () =>
      filasDeMovimientos({
        movimientos: recientes.data ?? [],
        fijos: datos.fijos,
        montos: datos.montos,
        planes: datos.planes,
        pagos: pagos.data ?? [],
        pagosDeGrupo,
        cat,
        desde: hace30,
        hasta: hoyF,
        hoy: hoyF,
        moneda,
        cambio,
      }).slice(0, ULTIMOS),
    [recientes.data, pagos.data, pagosDeGrupo, datos, cat, cambio, hace30, hoyF, moneda],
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

  function abrirMov(r: FilaMov) {
    if (!r.abre) return;
    vez += 1;
    if (r.abre.kind === "fijo") {
      setAperturaFijo({ base: r.abre, vez });
      return;
    }
    setApertura({
      base: r.abre,
      modo: "editar",
      titulo: r.descripcion,
      desc: r.origen,
      vez,
    });
  }
  function abrirProximo(p: Proximo) {
    if (!p.fijo) return;
    vez += 1;
    setAperturaFijo({
      base: {
        kind: "fijo",
        fila: p.fijo,
        mes: p.mes,
        montos: datos.montos.filter((m) => m.fijo_id === p.fijo?.id),
      },
      vez,
    });
  }

  const cargando =
    (!movs.data && movs.isPending) ||
    (!fijos.data && fijos.isPending) ||
    (!recientes.data && recientes.isPending) ||
    esperando;
  // primer uso: nada cargado todavía, ni movimientos, ni fijos, ni cuotas, ni inversiones
  const vacio =
    !cargando &&
    !movs.data?.length &&
    !fijos.data?.length &&
    !planes.data?.length &&
    !recientes.data?.length &&
    patrimonio.vacio;
  const cuantosPendientes = pendientes.data?.length ?? 0;
  const sim = moneda === "ARS" ? "$" : "US$";
  const { anio, mes: n } = partesDeMes(mes);
  const alDia = `${cap(nombreMes(mes))}, al día ${partesDeFecha(hoyF).dia} de ${diasDelMes(anio, n)}`;
  const ahorro =
    delMes.totalIngresos.amount > 0n ? porcentaje(delMes.resto, delMes.totalIngresos) : null;

  const colsProx: TableColumn<Proximo>[] = [
    { key: "que", label: "Qué", lead: { pre: (r) => fechaCorta(r.fecha) } },
    {
      key: "medio",
      label: "Medio",
      muted: true,
      width: 240,
      mobile: false,
      brand: (r) => marcaDeMedio(r.medio),
    },
    {
      key: "monto",
      label: "Monto",
      amount: true,
      tone: "auto",
      sign: "always",
      width: 180,
      currency: sim,
    },
  ];
  const colsMovs: TableColumn<FilaMov>[] = [
    { key: "descripcion", label: "Movimiento", lead: {} },
    { key: "tipo", label: "Tipo", tag: true, width: 160, mobile: false },
    {
      key: "medio",
      label: "Medio",
      muted: true,
      width: 240,
      mobile: false,
      brand: (r) => marcaDeMedio(r.medio),
    },
    {
      key: "importe",
      label: "Tu parte",
      amount: true,
      tone: "auto",
      sign: "always",
      width: 180,
      currency: sim,
    },
  ];

  useCargar("Cargar movimiento", cargar, !vacio);

  return (
    <>
      <Encabezado
        titulo="Dashboard"
        moneda={vacio ? undefined : <MonedaTabs value={moneda} onChange={setMoneda} />}
        acciones={
          vacio
            ? undefined
            : cuantosPendientes > 0 && (
                <ButtonLink to="/confirmaciones" variant="secondary" icon="check-circle">
                  Confirmaciones{" "}
                  <span className="fa-tag dash-confirmar__n">{cuantosPendientes}</span>
                </ButtonLink>
              )
        }
      />
      <OfertaEnElInicio />
      {vacio ? (
        <div className="pagina">
          <EmptyState
            size="page"
            illustration="bienvenida"
            title="Acá vas a ver tu patrimonio y el mes"
            actions={[
              {
                label: "Cargar movimiento",
                icon: "add-circle",
                variant: "primary",
                onClick: cargar,
              },
              { label: "Conectar tu banco", to: "/configuracion", hash: "integ" },
            ]}
          >
            Cargá un gasto o conectá tu banco para que entren solos.
          </EmptyState>
        </div>
      ) : cargando ? (
        <Loading label="Cargando el dashboard">
          <div className="pagina">
            <section className="dash-arriba">
              <PatrimonioCargando />
              <div className="dash-mes">
                <div className="sec__head dash-mes__head">
                  <span className="k">{alDia}</span>
                  <Link to="/gasto-del-mes" className="lnk">
                    Ver gasto del mes
                  </Link>
                </div>
                <Skeleton kind="table" head={false} rows={3} columns={["1fr", 140]} />
              </div>
            </section>
            <section className="sec">
              <div className="sec__head">
                <h2 className="h2">Evolución del patrimonio</h2>
                <span className="k">Cierre de cada mes, contra {anio - 1}</span>
              </div>
              <Skeleton kind="chart" height={240} />
            </section>
            <section className="sec">
              <div className="sec__head">
                <h2 className="h2">Lo que se viene</h2>
                <span className="k">Próximos 30 días</span>
              </div>
              <Skeleton kind="table" rows={5} columns={["1fr", 240, 180]} />
            </section>
            <section className="sec">
              <div className="sec__head">
                <h2 className="h2">Últimos movimientos</h2>
                <Link to="/movimientos" className="lnk">
                  Ver todos
                </Link>
              </div>
              <Skeleton kind="table" rows={6} columns={["1fr", 160, 240, 180]} />
            </section>
          </div>
        </Loading>
      ) : (
        <div className="pagina">
          <section className="dash-arriba">
            <Patrimonio p={patrimonio} mes={n} />
            <div className="dash-mes">
              <div className="sec__head dash-mes__head">
                <span className="k">{alDia}</span>
                <Link to="/gasto-del-mes" className="lnk">
                  Ver gasto del mes
                </Link>
              </div>
              <div className="dash-fila">
                <span className="dash-fila__nombre">Ingresos</span>
                <Amount money={delMes.totalIngresos} size="sm" tabular currency={sim} />
              </div>
              <div className="dash-fila">
                <span className="dash-fila__nombre">Gasto, tu parte</span>
                <Amount money={delMes.gasto} size="sm" tone="down" tabular currency={sim} />
              </div>
              <div className="dash-fila dash-fila--total">
                <span className="dash-fila__nombre">Resto</span>
                {ahorro !== null && (
                  <span className="k dash-fila__nota">
                    {ahorro >= 0 ? `ahorrás el ${ahorro} %` : `gastás un ${-ahorro} % más`}
                  </span>
                )}
                <Amount
                  money={delMes.resto}
                  size="sm"
                  tone={delMes.resto.amount < 0n ? "down" : "up"}
                  tabular
                  currency={sim}
                />
              </div>
            </div>
          </section>

          <EvolucionPatrimonio p={patrimonio} />

          <section className="sec">
            <div className="sec__head">
              <h2 className="h2">Lo que se viene</h2>
              <span className="k">Próximos 30 días</span>
            </div>
            {proximos.length ? (
              <Table
                caption="Pagos y cobros de los próximos 30 días"
                columns={colsProx}
                rows={proximos}
                onRowClick={abrirProximo}
                rowClickable={(r) => !!r.fijo}
              />
            ) : (
              <span className="k">
                Nada para pagar ni cobrar en los próximos 30 días.{" "}
                <Link to="/fijos" className="lnk">
                  Ver recurrentes y fijos
                </Link>
              </span>
            )}
          </section>

          <section className="sec">
            <div className="sec__head">
              <h2 className="h2">Últimos movimientos</h2>
              <Link to="/movimientos" className="lnk">
                Ver todos
              </Link>
            </div>
            {!recientes.data && recientes.isError ? (
              <EmptyState
                tone="error"
                actions={[
                  { label: "Probar de nuevo", icon: "refresh", onClick: () => recientes.refetch() },
                ]}
              >
                No se pudieron traer los últimos movimientos.
              </EmptyState>
            ) : ultimos.length ? (
              <Table
                caption="Últimos movimientos, con tu parte de cada gasto"
                columns={colsMovs}
                rows={ultimos}
                groupBy={(r) => nombreDelDia(r.fecha, hoyF)}
                groupTotal="importe"
                animateRows
                onRowClick={abrirMov}
                rowClickable={(r) => !!r.abre}
              />
            ) : (
              <span className="k">
                Nada en los últimos 30 días.{" "}
                <button type="button" className="lnk dash-lnk-boton" onClick={cargar}>
                  Cargar movimiento
                </button>
              </span>
            )}
          </section>
        </div>
      )}
      <PanelMovimiento apertura={apertura} onCerrar={() => setApertura(null)} />
      <PanelFijo apertura={aperturaFijo} onCerrar={() => setAperturaFijo(null)} />
    </>
  );
}
