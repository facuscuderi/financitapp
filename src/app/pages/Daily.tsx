import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { consultas, dinero, miParteDe } from "../../data";
import {
  type Currency,
  DECIMALS,
  diasDelMes,
  type Fecha,
  type Mes,
  type Money,
  mesDe,
  neg,
  partesDeFecha,
  partesDeMes,
  sub,
  sum,
  sumarMeses,
} from "../../domain";
import { conOriginal, type Dolar, enVista } from "../cambio";
import {
  Amount,
  BarChart,
  Button,
  ButtonLink,
  EmptyState,
  Loading,
  Skeleton,
  Table,
  type TableColumn,
  Tabs,
} from "../ds";
import { textoMedio, textoPago, textoReparto } from "../filas";
import { diaCorto, horaCorta, hoy, nombreDelDia, nombreMes } from "../formato";
import { porcentaje } from "../gasto";
import { marcaDeMedio, useCatalogo } from "../panel/catalogo";
import type { Catalogo, Mov } from "../panel/formulario";
import { type Apertura, PanelMovimiento } from "../panel/PanelMovimiento";
import { useAtajo } from "../useAtajo";
import { useCambio } from "../useCambio";
import { Encabezado } from "./Encabezado";
import { MesNav, MonedaTabs } from "./MesNav";
import "./daily.css";

interface Compra {
  id: string;
  fecha: Fecha;
  desc: string;
  hora: string;
  /** De dónde salió la plata (agrupa «Por medio de pago»). */
  medio: string;
  /** El medio con su canal («Santander con MODO»), para la tabla. */
  pago: string;
  reparto: string;
  /** Tu parte, en negativo. */
  parte: Money;
  /** Si la compra es con la persona del botón rápido (Agos). */
  conRapido: boolean;
  fila: Mov;
}
type Filtro = "todo" | "tuyas" | "con";

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Redondea a la decena de mil más cercana («cerca de $ 1.310.000»). */
function redondo(m: Money): Money {
  const paso = 10000n * 10n ** BigInt(DECIMALS[m.currency]);
  return { ...m, amount: ((m.amount + (m.amount >= 0n ? paso / 2n : -paso / 2n)) / paso) * paso };
}

/** Las compras del daily de un mes, con tu parte en la moneda de la vista. */
function dailyDe(
  movs: readonly Mov[] | undefined,
  moneda: Currency,
  cat: Catalogo,
  cambio: Dolar | null,
): { m: Mov; original: Money; parte: Money }[] {
  return (movs ?? []).flatMap((m) => {
    if (!m.es_daily || m.tipo !== "gasto") return [];
    const original = dinero(m.monto, m.moneda);
    const total = enVista(original, moneda, m, m.mes_impacto, m.fecha, cat, cambio);
    return total ? [{ m, original, parte: miParteDe(m, total) }] : [];
  });
}

let vez = 0;

/** Daily: lo que pagás en el momento con tu saldo en el mes, por día, con lo que llevás y a qué ritmo. */
export function Daily() {
  const hoyF = hoy();
  const mesHoy = mesDe(hoyF);
  const [mes, setMes] = useState<Mes>(mesHoy);
  const [moneda, setMoneda] = useState<Currency>("ARS");
  const [filtro, setFiltro] = useState<Filtro>("todo");
  const [apertura, setApertura] = useState<Apertura | null>(null);

  const movs = useQuery(consultas.movimientosDelMes(mes));
  const antes = useQuery(consultas.movimientosDelMes(sumarMeses(mes, -1)));
  const pendientes = useQuery(consultas.aConfirmar());
  const cat = useCatalogo();
  const { cambio, esperando, error: sinDolar } = useCambio(sumarMeses(mes, -1), moneda);
  const rapido = cat.personas.find((p) => p.boton_rapido) ?? cat.personas[0];

  const compras = useMemo<Compra[]>(
    () =>
      dailyDe(movs.data, moneda, cat, cambio)
        .map(({ m, original, parte }) => ({
          id: m.id,
          fecha: m.fecha,
          desc: m.descripcion,
          hora: horaCorta(m.hora),
          medio: textoMedio(m, cat),
          pago: conOriginal(textoPago(m, cat), m, original, moneda),
          reparto: textoReparto(m, cat),
          parte: neg(parte),
          conRapido: !!rapido && (m.reparto_con.includes(rapido.id) || m.pagado_por === rapido.id),
          fila: m,
        }))
        // lo que es entero de otra persona no es tu daily
        .filter((c) => c.parte.amount !== 0n),
    [movs.data, moneda, cat, cambio, rapido],
  );

  function cargar() {
    vez += 1;
    setApertura({
      base: { kind: "nuevo", moneda },
      modo: "nuevo",
      titulo: "Nuevo movimiento",
      vez,
      daily: true,
    });
  }
  useAtajo("n", cargar);
  function abrir(c: Compra) {
    vez += 1;
    setApertura({
      base: { kind: "mov", fila: c.fila },
      modo: "editar",
      titulo: c.desc,
      vez,
      daily: true,
    });
  }

  const nombre = nombreMes(mes);
  const sim = moneda === "ARS" ? "$" : "US$";
  const cargando = (!movs.data && movs.isPending) || esperando;
  const error = (!movs.data && movs.isError) || sinDolar;
  const cuantosPendientes = pendientes.data?.length ?? 0;

  return (
    <>
      <Encabezado
        titulo="Daily"
        acciones={
          <>
            <MesNav mes={mes} onChange={setMes} />
            <MonedaTabs value={moneda} onChange={setMoneda} />
            {cuantosPendientes > 0 && (
              <ButtonLink
                to="/confirmaciones"
                variant="secondary"
                icon="check-circle"
                className="solo-compu"
              >
                Confirmaciones{" "}
                <span className="fa-tag daily-confirmar__n">{cuantosPendientes}</span>
              </ButtonLink>
            )}
            <Button variant="primary" icon="add-circle" kbd="N" onClick={cargar}>
              Cargar gasto
            </Button>
          </>
        }
      />
      {error ? (
        <div className="pagina">
          <EmptyState
            size="page"
            illustration="error"
            title={`No se pudo traer el daily de ${nombre}`}
            actions={[{ label: "Probar de nuevo", icon: "refresh", onClick: () => movs.refetch() }]}
          >
            Revisá la conexión y probá de nuevo. Lo que ya cargaste no se perdió.
          </EmptyState>
        </div>
      ) : cargando ? (
        <Loading label="Cargando el daily">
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
            <Skeleton kind="table" rows={8} columns={["1fr", 96, 200, 200, 180]} />
          </div>
        </Loading>
      ) : !compras.length ? (
        <div className="pagina">
          <EmptyState
            size="page"
            illustration="daily"
            title={`Todavía no hay compras del daily en ${nombre}`}
            actions={[
              { label: "Cargar gasto", icon: "add-circle", variant: "primary", onClick: cargar },
            ]}
          >
            Lo que pagues en el momento con tu saldo entra acá; lo de crédito va al mes que viene.
          </EmptyState>
        </div>
      ) : (
        <DelMes
          compras={compras}
          antes={dailyDe(antes.data, moneda, cat, cambio).map((x) => x.parte)}
          mes={mes}
          mesHoy={mesHoy}
          hoyF={hoyF}
          sim={sim}
          filtro={filtro}
          setFiltro={setFiltro}
          rapido={rapido?.nombre}
          abrir={abrir}
          moneda={moneda}
        />
      )}
      <PanelMovimiento apertura={apertura} onCerrar={() => setApertura(null)} />
    </>
  );
}

function DelMes(p: {
  compras: Compra[];
  antes: Money[];
  mes: Mes;
  mesHoy: Mes;
  hoyF: Fecha;
  sim: string;
  moneda: Currency;
  filtro: Filtro;
  setFiltro: (f: Filtro) => void;
  rapido?: string;
  abrir: (c: Compra) => void;
}) {
  const { compras, mes, sim, moneda } = p;
  const nombre = nombreMes(mes);
  const { anio, mes: n } = partesDeMes(mes);
  const dias = diasDelMes(anio, n);
  const enCurso = mes === p.mesHoy;
  const hasta = enCurso ? partesDeFecha(p.hoyF).dia : dias;
  const total = neg(
    sum(
      compras.map((c) => c.parte),
      moneda,
    ),
  );
  const mesAntes = sumarMeses(mes, -1);
  const totalAntes = sum(p.antes, moneda);

  // por medio de pago, del que más gastó al que menos
  const porMedio = new Map<string, Compra[]>();
  for (const c of compras) porMedio.set(c.medio, [...(porMedio.get(c.medio) ?? []), c]);
  const medios = [...porMedio.entries()]
    .map(([nombreMedio, cs]) => ({
      nombre: nombreMedio,
      cuantas: cs.length,
      valor: sum(
        cs.map((c) => c.parte),
        moneda,
      ),
    }))
    .sort(
      (a, b) => Number(a.valor.amount > b.valor.amount) - Number(a.valor.amount < b.valor.amount),
    );

  // por día, del 1 a hoy (o al último del mes)
  const porDia = Array.from({ length: hasta }, (_, i) => {
    const dia = i + 1;
    const f = `${mes}-${String(dia).padStart(2, "0")}`;
    const v = neg(
      sum(
        compras.filter((c) => c.fecha === f).map((c) => c.parte),
        moneda,
      ),
    );
    return { dia, f, v };
  });
  const pico = porDia.reduce(
    (a, b) => (b.v.amount > a.v.amount ? b : a),
    porDia[0] ?? { dia: 1, f: `${mes}-01`, v: total },
  );
  const promedio = { ...total, amount: total.amount / BigInt(Math.max(1, hasta)) };
  const proyeccion = enCurso
    ? redondo({ ...total, amount: (total.amount * BigInt(dias)) / BigInt(hasta) })
    : total;
  const vs = (() => {
    if (totalAntes.amount === 0n) return "";
    const pct = porcentaje(sub(proyeccion, totalAntes), totalAntes);
    if (pct === 0) return `, igual que ${nombreMes(mesAntes)}`;
    return `, un ${Math.abs(pct)} % ${pct > 0 ? "más" : "menos"} que ${nombreMes(mesAntes)}`;
  })();

  const conRapido = compras.filter((c) => c.conRapido).length;
  const filas = compras.filter(
    (c) =>
      p.filtro === "todo" ||
      (p.filtro === "tuyas" ? !c.reparto : p.filtro === "con" ? c.conRapido : true),
  );
  const cols: TableColumn<Compra>[] = [
    { key: "desc", label: "Compra", lead: {} },
    {
      key: "fecha",
      label: "Día",
      muted: true,
      width: 88,
      render: (_, r) => diaCorto(r.fecha, p.hoyF),
    },
    { key: "hora", label: "Hora", muted: true, width: 96, mobile: false },
    {
      key: "pago",
      label: "Medio",
      muted: true,
      width: 200,
      mobile: false,
      brand: (r) => marcaDeMedio(r.pago),
    },
    { key: "reparto", label: "Reparto", tag: true, width: 200, mobile: false },
    { key: "parte", label: "Tu parte", amount: true, width: 180, currency: sim },
  ];

  return (
    <div className="pagina">
      <section className="daily-arriba">
        <div className="daily-total">
          <span className="k">Daily de {nombre}, tu parte</span>
          <Amount money={total} currency={sim} size="xl" />
          <span className="k">
            {compras.length} {compras.length === 1 ? "compra" : "compras"}
            {enCurso ? ` al día ${hasta} de ${dias}` : ""}
          </span>
        </div>
        <div className="daily-medios">
          <div className="sec__head daily-medios__head">
            <span className="k">Por medio de pago</span>
            <Link to="/gasto-del-mes" className="lnk">
              Ver gasto del mes
            </Link>
          </div>
          {medios.map((m) => (
            <div key={m.nombre} className="daily-fila">
              <span className="daily-fila__nombre">{m.nombre}</span>
              <span className="k">
                {m.cuantas} {m.cuantas === 1 ? "compra" : "compras"}
              </span>
              <span className="daily-fila__monto">
                <Amount money={m.valor} currency={sim} size="sm" tone="down" tabular />
              </span>
            </div>
          ))}
        </div>
      </section>

      <section className="sec">
        <div className="sec__head">
          <h2 className="h2">Compras de {nombre}</h2>
          <span className="k daily-nota">
            Lo que pagás en el momento con tu saldo. Lo de crédito entra el mes que viene.
          </span>
        </div>
        <Tabs
          items={[
            { value: "todo", icon: "list", label: "Todo", count: compras.length },
            {
              value: "tuyas",
              icon: "user-circle",
              label: "Solo tuyas",
              count: compras.filter((c) => !c.reparto).length,
            },
            ...(p.rapido && conRapido
              ? [
                  {
                    value: "con",
                    icon: "users-group-rounded" as const,
                    label: `Con ${p.rapido}`,
                    count: conRapido,
                  },
                ]
              : []),
          ]}
          value={p.filtro}
          onChange={(v) => p.setFiltro(v as Filtro)}
          variant="line"
          aria-label="Con quién"
        />
        <Table
          caption={`Compras del daily de ${nombre}, de la más nueva a la más vieja, con tu parte de cada una`}
          columns={cols}
          rows={filas}
          onRowClick={p.abrir}
        />
      </section>

      <section className="sec daily-abajo">
        <div className="daily-como">
          <h2 className="h2">Cómo viene el mes</h2>
          <p className="daily-prosa">
            {enCurso ? (
              <>
                A este ritmo, el daily cierra {nombre} cerca de{" "}
                <Amount money={neg(proyeccion)} currency={sim} decimals={0} size="sm" tone="down" />
                {vs}.
              </>
            ) : (
              <>
                El daily de {nombre} cerró en{" "}
                <Amount money={neg(total)} currency={sim} size="sm" tone="down" />
                {vs}.
              </>
            )}
          </p>
          <div className="daily-filas">
            <div className="daily-fila">
              <span className="daily-fila__nombre">Promedio por día</span>
              <Amount money={neg(promedio)} currency={sim} size="sm" tone="down" tabular />
            </div>
            <div className="daily-fila">
              <span className="daily-fila__nombre">Día más alto</span>
              <span className="k">{nombreDelDia(pico.f, p.hoyF)}</span>
              <span className="daily-fila__monto">
                <Amount money={neg(pico.v)} currency={sim} size="sm" tone="down" tabular />
              </span>
            </div>
            {totalAntes.amount !== 0n && (
              <div className="daily-fila">
                <span className="daily-fila__nombre">{cap(nombreMes(mesAntes))} cerró en</span>
                <Amount money={neg(totalAntes)} currency={sim} size="sm" tone="down" tabular />
              </div>
            )}
          </div>
        </div>
        <div className="daily-grafico">
          <div className="sec__head">
            <span className="k">Gasto por día, tu parte</span>
            <span className="k">Del 1 al {hasta}</span>
          </div>
          <BarChart
            data={porDia.map((d) => ({
              label: String(d.dia),
              value: Number(d.v.amount) / 10 ** DECIMALS[d.v.currency],
              money: d.v,
              title: `${nombreDelDia(d.f, p.hoyF)} de ${nombre}`,
            }))}
            height={220}
            highlight={hasta - 1}
            currency={sim}
            label={`Daily de ${nombre} por día, del 1 al ${hasta}`}
          />
        </div>
      </section>
    </div>
  );
}
