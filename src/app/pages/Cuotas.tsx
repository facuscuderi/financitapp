import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { consultas } from "../../data";
import {
  type Currency,
  DECIMALS,
  type Mes,
  mesDe,
  neg,
  partesDeMes,
  sum,
  sumarMeses,
} from "../../domain";
import type { Dolar } from "../cambio";
import { comprometido, type FilaPlan, MES_CORTO, planesDesde } from "../cuotas";
import {
  Amount,
  BarChart,
  Button,
  EmptyState,
  Loading,
  marca,
  Skeleton,
  Table,
  type TableColumn,
} from "../ds";
import { hoy, nombreMes } from "../formato";
import { porcentaje } from "../gasto";
import { useCatalogo } from "../panel/catalogo";
import { mesLargo } from "../panel/cuota";
import type { Catalogo } from "../panel/formulario";
import { type AperturaCuota, PanelCuota } from "../panel/PanelCuota";
import { useAtajo } from "../useAtajo";
import { useCambio } from "../useCambio";
import { Encabezado } from "./Encabezado";
import { MesNav, MonedaTabs } from "./MesNav";
import "./daily.css";
import "./fijos.css";

let vez = 0;

/** Cuotas: lo de este mes, lo que se libera, cada plan por tarjeta y cómo bajan si no entra ninguna nueva. */
export function Cuotas() {
  const mesHoy = mesDe(hoy());
  const [mes, setMes] = useState<Mes>(mesHoy);
  const [moneda, setMoneda] = useState<Currency>("ARS");
  const [apertura, setApertura] = useState<AperturaCuota | null>(null);
  const planes = useQuery(consultas.planes());
  const cat = useCatalogo();
  const { cambio, esperando, error: sinDolar } = useCambio(mes, moneda);

  const todos = useMemo(
    () => planesDesde(planes.data ?? [], mes, moneda, cat, cambio),
    [planes.data, mes, moneda, cat, cambio],
  );
  const enCurso = todos.filter((r) => r.desde <= mes);

  function cargar() {
    vez += 1;
    setApertura({ base: { kind: "nuevo", moneda }, vista: mes, vez });
  }
  useAtajo("n", cargar);
  function editar(r: FilaPlan) {
    vez += 1;
    setApertura({ base: { kind: "plan", fila: r.plan }, vista: mes, vez });
  }

  const nombre = nombreMes(mes);
  const cargando = (!planes.data && planes.isPending) || esperando;
  const error = (!planes.data && planes.isError) || sinDolar;

  return (
    <>
      <Encabezado
        titulo="Cuotas"
        acciones={
          <>
            <MesNav mes={mes} onChange={setMes} />
            <MonedaTabs value={moneda} onChange={setMoneda} />
            <Button variant="primary" icon="add-circle" kbd="N" onClick={cargar}>
              Cargar cuota
            </Button>
          </>
        }
      />
      {error ? (
        <div className="pagina">
          <EmptyState
            size="page"
            illustration="error"
            title="No se pudieron traer tus cuotas"
            actions={[
              { label: "Probar de nuevo", icon: "refresh", onClick: () => planes.refetch() },
            ]}
          >
            Revisá la conexión y probá de nuevo. Lo que ya cargaste no se perdió.
          </EmptyState>
        </div>
      ) : cargando ? (
        <Loading label="Cargando tus cuotas">
          <div className="pagina daily-cargando">
            <div className="daily-arriba">
              <div className="daily-total">
                <Skeleton width={180} height={14} />
                <Skeleton width={260} height={48} />
                <Skeleton width={160} height={14} />
              </div>
              <div className="daily-total">
                <Skeleton width="100%" height={40} />
                <Skeleton width="100%" height={40} />
                <Skeleton width="100%" height={40} />
              </div>
            </div>
            <Skeleton kind="table" rows={8} columns={["1fr", 140, 140, 180, 170, 170]} />
          </div>
        </Loading>
      ) : !enCurso.length ? (
        <div className="pagina">
          <EmptyState
            size="page"
            illustration="cuotas"
            title={`No tenés cuotas en ${nombre} de ${partesDeMes(mes).anio}`}
            actions={[
              { label: "Cargar cuota", icon: "add-circle", variant: "primary", onClick: cargar },
            ]}
          >
            Lo que compres en cuotas aparece en el mes de la primera, según el cierre de la tarjeta.
          </EmptyState>
        </div>
      ) : (
        <DelMes
          todos={todos}
          enCurso={enCurso}
          mes={mes}
          moneda={moneda}
          con={{ cat, cambio }}
          editar={editar}
        />
      )}
      <PanelCuota apertura={apertura} onCerrar={() => setApertura(null)} />
    </>
  );
}

function DelMes(p: {
  todos: FilaPlan[];
  enCurso: FilaPlan[];
  mes: Mes;
  moneda: Currency;
  con: { cat: Catalogo; cambio: Dolar | null };
  editar: (r: FilaPlan) => void;
}) {
  const { todos, enCurso, mes, moneda } = p;
  const sim = moneda === "ARS" ? "$" : "US$";
  const nombre = nombreMes(mes);
  const total = sum(
    enCurso.map((r) => r.parte),
    moneda,
  );
  const mios = todos.filter((r) => r.ultimaCuota.amount !== 0n);
  const ultimo = mios.reduce<Mes | null>((m, r) => (m === null || r.hasta > m ? r.hasta : m), null);
  const terminan = enCurso
    .filter((r) => r.hasta > mes && r.parte.amount !== 0n)
    .sort((a, b) => (a.hasta < b.hasta ? -1 : a.hasta > b.hasta ? 1 : 0))
    .slice(0, 5);
  const comp = comprometido(todos, mes, 12, moneda, p.con);
  const falta = sum(
    todos.map((r) => r.falta),
    moneda,
  );
  const mayor = enCurso
    .filter((r) => r.parte.amount !== 0n)
    .reduce<FilaPlan | null>((a, b) => (!a || b.parte.amount < a.parte.amount ? b : a), null);
  const libre = ultimo ? sumarMeses(ultimo, 1) : null;
  const libreTexto = libre
    ? `${nombreMes(libre)}${partesDeMes(libre).anio !== partesDeMes(mes).anio ? ` de ${partesDeMes(libre).anio}` : ""}`
    : "";
  const fin = sumarMeses(mes, 11);
  const rango = `${mesLargo(mes)} a ${mesLargo(fin).toLowerCase()}`;

  const cols: TableColumn<FilaPlan>[] = [
    { key: "desc", label: "Concepto", lead: { pre: (r) => r.pre } },
    { key: "compra", label: "Compra", muted: true, width: 110, mobile: false },
    { key: "cuotas", label: "Cuotas", muted: true, width: 190, mobile: false },
    { key: "reparto", label: "Reparto", tag: true, width: 180, mobile: false },
    { key: "falta", label: "Falta pagar", amount: true, width: 170, currency: sim, mobile: false },
    { key: "parte", label: "Cuota, tu parte", amount: true, width: 170, currency: sim },
  ];

  return (
    <div className="pagina">
      <section className="daily-arriba">
        <div className="daily-total">
          <span className="k">Cuotas de {nombre}, tu parte</span>
          <Amount money={neg(total)} currency={sim} size="xl" />
          <span className="k">
            {enCurso.length} {enCurso.length === 1 ? "plan en curso" : "planes en curso"}
            {ultimo ? `, el último termina en ${mesLargo(ultimo).toLowerCase()}` : ""}
          </span>
        </div>
        <div className="daily-medios">
          <div className="sec__head daily-medios__head">
            <span className="k">Cuotas que se terminan, y lo que se libera</span>
            <Link to="/gasto-del-mes" hash="cinco" className="lnk">
              Ver los próximos meses
            </Link>
          </div>
          {terminan.length ? (
            terminan.map((r) => (
              <div key={r.id} className="daily-fila">
                <span className="fa-tag is-fixed">{MES_CORTO[partesDeMes(r.hasta).mes - 1]}</span>
                <span className="daily-fila__nombre">{r.desc}</span>
                <span className="k fijos-medio">
                  Última, {r.de} de {r.de}
                </span>
                <span className="daily-fila__monto">
                  <Amount money={r.ultimaCuota} currency={sim} size="sm" tone="down" tabular />
                </span>
              </div>
            ))
          ) : (
            <div className="daily-fila">
              <span className="daily-fila__nombre k">Todas terminan en {nombre}.</span>
            </div>
          )}
        </div>
      </section>

      <section className="sec">
        <div className="sec__head">
          <h2 className="h2">Planes en curso</h2>
          <span className="k daily-nota">De lo compartido, solo tu parte</span>
        </div>
        <Table
          caption="Cuotas en curso por tarjeta, con lo que falta pagar de cada plan"
          columns={cols}
          rows={enCurso}
          groupBy={(r) => r.medio}
          groupTotal={["falta", "parte"]}
          groupTone={() => "down"}
          groupBrand={(k) => (k.startsWith("Paga ") ? null : marca(k))}
          onRowClick={p.editar}
        />
        <span className="k">Tocá una cuota para cambiarla o borrarla.</span>
      </section>

      <section className="sec daily-abajo">
        <div className="daily-como">
          <h2 className="h2">Cómo bajan</h2>
          <p className="daily-prosa">
            Sin cuotas nuevas, en {nombreMes(sumarMeses(mes, 2))} pagás{" "}
            <Amount money={neg(comp[2] ?? total)} currency={sim} size="sm" tone="down" />
            {libre ? ` y en ${libreTexto} ya no queda ninguna.` : "."}
          </p>
          <div className="daily-filas">
            <div className="daily-fila">
              <span className="daily-fila__nombre">Te queda por pagar</span>
              <Amount money={falta} currency={sim} size="sm" tone="down" tabular />
            </div>
            {mayor && (
              <div className="daily-fila">
                <span className="daily-fila__nombre">La que más pesa, {mayor.desc}</span>
                <span className="k fijos-medio">{porcentaje(mayor.parte, total)} % del mes</span>
                <span className="daily-fila__monto">
                  <Amount money={mayor.parte} currency={sim} size="sm" tone="down" tabular />
                </span>
              </div>
            )}
          </div>
        </div>
        <div className="daily-grafico">
          <div className="sec__head">
            <span className="k">Cuotas ya comprometidas, tu parte</span>
            <span className="k">{rango}</span>
          </div>
          <BarChart
            data={comp.map((m, k) => {
              const x = sumarMeses(mes, k);
              return {
                label: MES_CORTO[partesDeMes(x).mes - 1] ?? "",
                value: Number(m.amount) / 10 ** DECIMALS[moneda],
                money: m,
                title: mesLargo(x),
              };
            })}
            height={220}
            highlight={0}
            currency={sim}
            label={`Cuotas comprometidas por mes, de ${mesLargo(mes).toLowerCase()} a ${mesLargo(fin).toLowerCase()}`}
          />
        </div>
      </section>
    </div>
  );
}
