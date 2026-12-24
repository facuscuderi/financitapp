import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { consultas } from "../../data";
import {
  add,
  type Currency,
  DECIMALS,
  type Mes,
  type Money,
  mesDe,
  neg,
  partesDeMes,
  sub,
  sum,
} from "../../domain";
import { conOriginal } from "../cambio";
import {
  Amount,
  BarChart,
  Button,
  EmptyState,
  Loading,
  Skeleton,
  Table,
  type TableColumn,
} from "../ds";
import {
  type ContratoDelMes,
  type Contratos,
  contratoDelMes,
  contratosEn,
  esCasa,
  type FilaFijo,
  fijosDelMes,
  fijosPorMes,
  finDelContrato,
  mayorSalto,
  type ParaConvertir,
  sueldoDelMes,
  yaSePago,
} from "../fijos";
import { textoPago } from "../filas";
import { hoy, MESES, nombreMes } from "../formato";
import { porcentaje } from "../gasto";
import { marcaDeMedio, useCatalogo } from "../panel/catalogo";
import { type BaseContrato, cadaTantos, mesConAnio } from "../panel/contrato";
import { type AperturaContrato, PanelContrato } from "../panel/PanelContrato";
import { type AperturaFijo, PanelFijo } from "../panel/PanelFijo";
import { useAtajo } from "../useAtajo";
import { useCambio } from "../useCambio";
import { Encabezado } from "./Encabezado";
import { MesNav, MonedaTabs } from "./MesNav";
import "./daily.css";
import "./fijos.css";

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const CORTO = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

interface Fila extends FilaFijo {
  medio: string;
}

let vez = 0;

/** Recurrentes y fijos: lo que se va todos los meses, lo que falta pagar, Vivir solo, Recurrentes y cómo vienen. */
export function Fijos() {
  const hoyF = hoy();
  const mesHoy = mesDe(hoyF);
  const [mes, setMes] = useState<Mes>(mesHoy);
  const [moneda, setMoneda] = useState<Currency>("ARS");
  const [apertura, setApertura] = useState<AperturaFijo | null>(null);
  const [aperturaContrato, setAperturaContrato] = useState<AperturaContrato | null>(null);
  const fijos = useQuery(consultas.fijos());
  const montos = useQuery(consultas.fijoMontos());
  // el contrato del alquiler no frena la pantalla: aparece cuando llega
  const contratos = useQuery(consultas.contratos());
  const alrededor = useMemo(
    () =>
      contratos.data
        ? contratosEn(contratos.data, fijos.data ?? [], montos.data ?? [], mes)
        : undefined,
    [contratos.data, fijos.data, montos.data, mes],
  );
  const cat = useCatalogo();
  // el año entero del mes que se mira, para «Cómo vienen»
  const { cambio, esperando, error: sinDolar } = useCambio(`${partesDeMes(mes).anio}-01`, moneda);
  const con = useMemo(() => ({ cat, cambio }), [cat, cambio]);

  const filas = useMemo<Fila[]>(
    () =>
      fijosDelMes(fijos.data ?? [], montos.data ?? [], mes, moneda, hoyF, con).map((r) => ({
        ...r,
        medio: conOriginal(textoPago(r.fijo, cat), r.fijo, r.original, moneda),
      })),
    [fijos.data, montos.data, mes, moneda, hoyF, cat, con],
  );
  const contrato = useMemo(
    () =>
      contratoDelMes(contratos.data ?? [], fijos.data ?? [], montos.data ?? [], mes, moneda, con),
    [contratos.data, fijos.data, montos.data, mes, moneda, con],
  );

  function cargar() {
    vez += 1;
    setApertura({ base: { kind: "nuevo", mes, moneda }, vez });
  }
  useAtajo("n", cargar);
  function editar(r: Fila) {
    vez += 1;
    setApertura({
      base: {
        kind: "fijo",
        fila: r.fijo,
        mes,
        montos: (montos.data ?? []).filter((m) => m.fijo_id === r.id),
      },
      vez,
    });
  }

  function abrirContrato(base: BaseContrato) {
    vez += 1;
    setAperturaContrato({ base, vez });
  }
  // de qué fijo cuelga un contrato: el que se llama alquiler va primero
  const paraContrato = filas
    .filter((r) => r.fijo.grupo === "alquiler_expensas")
    .sort((a, b) => Number(/alquiler/i.test(b.desc)) - Number(/alquiler/i.test(a.desc)))
    .map((r) => ({ value: r.id, label: r.desc }));

  const nombre = nombreMes(mes);
  const cargando =
    (!fijos.data && fijos.isPending) || (!montos.data && montos.isPending) || esperando;
  const error = (!fijos.data && fijos.isError) || (!montos.data && montos.isError) || sinDolar;

  return (
    <>
      <Encabezado
        titulo="Recurrentes y fijos"
        acciones={
          <>
            <MesNav mes={mes} onChange={setMes} />
            <MonedaTabs value={moneda} onChange={setMoneda} />
            <Button variant="primary" icon="add-circle" kbd="N" onClick={cargar}>
              Cargar fijo
            </Button>
          </>
        }
      />
      {error ? (
        <div className="pagina">
          <EmptyState
            size="page"
            illustration="error"
            title="No se pudieron traer tus fijos"
            actions={[
              {
                label: "Probar de nuevo",
                icon: "refresh",
                onClick: () => {
                  void fijos.refetch();
                  void montos.refetch();
                },
              },
            ]}
          >
            Revisá la conexión y probá de nuevo. Lo que ya cargaste no se perdió.
          </EmptyState>
        </div>
      ) : cargando ? (
        <Loading label="Cargando tus fijos">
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
            <Skeleton kind="table" rows={8} columns={["1fr", 160, 200, 220, 180]} />
          </div>
        </Loading>
      ) : !filas.length ? (
        <div className="pagina">
          <EmptyState
            size="page"
            illustration="movimiento"
            title={`No hay fijos en ${nombre}`}
            actions={[
              { label: "Cargar fijo", icon: "add-circle", variant: "primary", onClick: cargar },
            ]}
          >
            El alquiler, los servicios y las suscripciones se cargan una vez y suman solos todos los
            meses.
          </EmptyState>
        </div>
      ) : (
        <DelMes
          filas={filas}
          mes={mes}
          moneda={moneda}
          hoyF={hoyF}
          fijos={fijos.data ?? []}
          montos={montos.data ?? []}
          contrato={contrato}
          alrededor={alrededor}
          alquiler={paraContrato[0]?.value ?? null}
          con={con}
          editar={editar}
          abrirContrato={abrirContrato}
        />
      )}
      <PanelFijo apertura={apertura} onCerrar={() => setApertura(null)} />
      <PanelContrato
        apertura={aperturaContrato}
        onCerrar={() => setAperturaContrato(null)}
        onAbrir={abrirContrato}
        opciones={paraContrato}
        ctx={{
          contratos: contratos.data ?? [],
          fijos: fijos.data ?? [],
          montos: montos.data ?? [],
          mesHoy,
        }}
      />
    </>
  );
}

function DelMes(p: {
  filas: Fila[];
  mes: Mes;
  moneda: Currency;
  hoyF: string;
  fijos: Parameters<typeof fijosDelMes>[0];
  montos: Parameters<typeof fijosDelMes>[1];
  contrato: ContratoDelMes | null;
  /** Los contratos alrededor del mes; `undefined` mientras no llegaron. */
  alrededor: Contratos | undefined;
  /** El fijo del que colgaría el primer contrato, si hay alguno. */
  alquiler: string | null;
  con: ParaConvertir;
  editar: (r: Fila) => void;
  abrirContrato: (b: BaseContrato) => void;
}) {
  const { filas, mes, moneda } = p;
  const sim = moneda === "ARS" ? "$" : "US$";
  const nombre = nombreMes(mes);
  const total = sum(
    filas.map((r) => r.parte),
    moneda,
  );
  const sueldo = sueldoDelMes(p.fijos, p.montos, mes, moneda, p.con);
  const pctSueldo = sueldo.amount > 0n ? porcentaje(neg(total), sueldo) : null;
  const faltan = filas
    .filter((r) => r.dia !== null && !yaSePago(mes, r.dia, p.hoyF))
    .sort((a, b) => (a.dia ?? 0) - (b.dia ?? 0));
  const vivir = filas.filter((r) => esCasa(r.fijo.grupo));
  const recurrentes = filas.filter((r) => !esCasa(r.fijo.grupo));
  const mesCorto = CORTO[partesDeMes(mes).mes - 1];

  // el año del mes que se mira
  const { anio } = partesDeMes(mes);
  const meses = Array.from(
    { length: 12 },
    (_, i) => `${anio}-${String(i + 1).padStart(2, "0")}` as Mes,
  );
  const porMes = fijosPorMes(p.fijos, p.montos, meses, moneda, p.con);
  const conDatos = porMes.map((m, i) => ({ m, i })).filter((x) => x.m.amount > 0n);
  const primero = conDatos[0];
  const ultimo = conDatos.at(-1);
  const promedio: Money | null = conDatos.length
    ? {
        ...total,
        amount:
          sum(
            conDatos.map((x) => x.m),
            moneda,
          ).amount / BigInt(conDatos.length),
      }
    : null;
  const suba =
    primero && ultimo && primero.i !== ultimo.i
      ? porcentaje(sub(ultimo.m, primero.m), primero.m)
      : null;
  const salto = mayorSalto(p.fijos, p.montos, meses, moneda, p.con);
  const ajuste = p.contrato?.proximo && p.contrato.estimado ? p.contrato : null;

  const cols: TableColumn<Fila>[] = [
    { key: "desc", label: "Concepto", lead: { icon: (r) => r.icon } },
    { key: "estado", label: "Este mes", muted: true, width: 160, mobile: false },
    {
      key: "medio",
      label: "Medio",
      muted: true,
      width: 200,
      mobile: false,
      brand: (r) => marcaDeMedio(r.medio),
    },
    { key: "aumento", label: "Último aumento", muted: true, width: 220, mobile: false },
    { key: "parte", label: "Tu parte", amount: true, width: 180, currency: sim },
  ];
  const tabla = (rows: Fila[], caption: string) => (
    <Table
      caption={caption}
      columns={cols}
      rows={rows}
      groupBy={(r) => r.grupo}
      groupTotal="parte"
      groupTone={() => "down"}
      onRowClick={p.editar}
    />
  );

  return (
    <div className="pagina">
      <section className="daily-arriba">
        <div className="daily-total">
          <span className="k">Fijos de {nombre}, tu parte</span>
          <Amount money={neg(total)} currency={sim} size="xl" />
          <span className="k">
            {filas.length} {filas.length === 1 ? "concepto" : "conceptos"}
            {pctSueldo !== null ? `, el ${pctSueldo} % del sueldo` : ""}
          </span>
        </div>
        <div className="daily-medios">
          <div className="sec__head daily-medios__head">
            <span className="k">
              {faltan.length
                ? `Falta pagar en ${nombre}, ${faltan.length} de ${filas.length}`
                : `Ya se pagaron todos los de ${nombre}`}
            </span>
            <Link to="/gasto-del-mes" className="lnk">
              Ver gasto del mes
            </Link>
          </div>
          {faltan.map((r) => (
            <div key={r.id} className="daily-fila">
              <span className="fa-tag is-fixed">
                {r.dia} {mesCorto}
              </span>
              <span className="daily-fila__nombre">{r.desc}</span>
              <span className="k fijos-medio">{r.medio}</span>
              <span className="daily-fila__monto">
                <Amount money={r.parte} currency={sim} size="sm" tone="down" tabular />
              </span>
            </div>
          ))}
        </div>
      </section>

      {vivir.length > 0 && (
        <section className="sec">
          <div className="sec__head">
            <h2 className="h2">Vivir solo</h2>
            <Link to="/gasto-del-mes" hash="cinco" className="lnk">
              Ver los próximos meses
            </Link>
          </div>
          {p.contrato ? (
            <Contrato
              c={p.contrato}
              sigue={p.alrededor?.sigue ?? null}
              mes={mes}
              sim={sim}
              abrir={p.abrirContrato}
            />
          ) : (
            p.alrededor &&
            !p.alrededor.rige && (
              <SinContrato
                {...p.alrededor}
                mes={mes}
                mesHoy={mesDe(p.hoyF)}
                alquiler={p.alquiler}
                abrir={p.abrirContrato}
              />
            )
          )}
          {tabla(
            vivir,
            `Gastos de vivir solo en ${nombre}, con cuándo se pagan y su último aumento`,
          )}
        </section>
      )}

      {recurrentes.length > 0 && (
        <section className="sec">
          <div className="sec__head">
            <h2 className="h2">Recurrentes</h2>
            <span className="k daily-nota">
              Servicios, clubes, impuestos y suscripciones. De lo compartido, solo tu parte
            </span>
          </div>
          {tabla(
            recurrentes,
            `Gastos recurrentes de ${nombre}, con cuándo se pagan y su último aumento`,
          )}
          <span className="k">Tocá un fijo para cambiarle el monto o borrarlo.</span>
        </section>
      )}

      {conDatos.length > 1 && primero && promedio && (
        <section className="sec daily-abajo">
          <div className="daily-como">
            <h2 className="h2">Cómo vienen los fijos</h2>
            <p className="daily-prosa">
              {suba === null || suba === 0
                ? `En ${anio} no cambiaron.`
                : `En ${anio} ${suba > 0 ? "subieron" : "bajaron"} un ${Math.abs(suba)} %.`}
              {salto
                ? ` El salto más grande fue en ${nombreMes(salto.mes)}, con ${salto.fijo}.`
                : ""}
            </p>
            <div className="daily-filas">
              <div className="daily-fila">
                <span className="daily-fila__nombre">Promedio por mes en {anio}</span>
                <Amount money={neg(promedio)} currency={sim} size="sm" tone="down" tabular />
              </div>
              <div className="daily-fila">
                <span className="daily-fila__nombre">{cap(MESES[primero.i] ?? "")} arrancó en</span>
                <Amount money={neg(primero.m)} currency={sim} size="sm" tone="down" tabular />
              </div>
              {ajuste?.proximo && ajuste.estimado && (
                <div className="daily-fila">
                  <span className="daily-fila__nombre">
                    Desde {nombreMes(ajuste.proximo)}, con el ajuste
                  </span>
                  <Amount
                    money={add(total, sub(ajuste.estimado.alquiler, ajuste.alquiler))}
                    currency={sim}
                    size="sm"
                    tone="down"
                    tabular
                  />
                </div>
              )}
            </div>
          </div>
          <div className="daily-grafico">
            <div className="sec__head">
              <span className="k">Fijos por mes, tu parte</span>
              <span className="k">{anio}</span>
            </div>
            <BarChart
              data={porMes.map((m, i) => ({
                label: CORTO[i] ?? "",
                value: Number(m.amount) / 10 ** DECIMALS[moneda],
                money: m,
                title: `${cap(MESES[i] ?? "")} ${anio}`,
              }))}
              height={220}
              highlight={partesDeMes(mes).mes - 1}
              currency={sim}
              label={`Fijos por mes en ${anio}`}
            />
          </div>
        </section>
      )}
    </div>
  );
}

/** El contrato del alquiler a la vista: cuánto es, el próximo ajuste estimado y en qué mes del contrato vas. */
function Contrato({
  c,
  sigue,
  mes,
  sim,
  abrir,
}: {
  c: ContratoDelMes;
  sigue: Contratos["sigue"];
  mes: Mes;
  sim: string;
  abrir: (b: BaseContrato) => void;
}) {
  const { contrato } = c;
  const cada = contrato.ajuste_cada;
  const renovado = sigue && `Renovado hasta ${mesConAnio(finDelContrato(sigue))}`;
  return (
    <div className="contrato">
      <div className="dato">
        <span className="k">{c.fijo.descripcion}</span>
        <Amount money={c.alquiler} currency={sim} size="md" />
        <span className="k">
          {cada ? `Ajusta por ${contrato.indice} ${cadaTantos(cada).toLowerCase()}` : "Sin ajustes"}
        </span>
      </div>
      {c.proximo && (
        <div className="dato">
          <span className="k">Próximo ajuste, en {nombreMes(c.proximo)}</span>
          {c.estimado ? (
            <>
              <Amount money={c.estimado.alquiler} currency={sim} size="md" />
              <span className="k">Estimado, un {c.estimado.pct} % más</span>
            </>
          ) : (
            <>
              <span className="dato__v">
                {cap(nombreMes(c.proximo))} {partesDeMes(c.proximo).anio}
              </span>
              <span className="k">
                Por {contrato.indice}, sin un ajuste anterior para estimarlo
              </span>
            </>
          )}
        </div>
      )}
      <div className="dato">
        <div className="sec__head">
          <span className="k">Contrato</span>
          <button
            type="button"
            className="lnk fijos-lnk"
            aria-label="Editar el contrato"
            onClick={() => abrir({ modo: "editar", contrato })}
          >
            Editar
          </button>
        </div>
        <span className="dato__v">
          Mes {c.numero} de {c.meses}
        </span>
        <div
          className="tramos"
          role="img"
          aria-label={`Contrato de alquiler: mes ${c.numero} de ${c.meses}`}
          style={{ gridTemplateColumns: `repeat(${c.meses}, minmax(0, 1fr))` }}
        >
          {Array.from({ length: c.meses }, (_, i) => (
            <span
              // biome-ignore lint/suspicious/noArrayIndexKey: los tramos son fijos, uno por mes del contrato
              key={i}
              className={
                i < c.numero - 1 ? "es-pasado" : i === c.numero - 1 ? "es-actual" : undefined
              }
            />
          ))}
        </div>
        <div className="sec__head contrato__vence">
          <span className="k">
            {c.vence === mes ? "Vence este mes" : `Vence en ${mesConAnio(c.vence)}`}
          </span>
          {/* ya renovado: el que sigue se abre desde acá, para corregirlo o borrarlo */}
          {sigue && (
            <button
              type="button"
              className="lnk fijos-lnk"
              aria-label={`Editar la renovación. ${renovado}`}
              onClick={() => abrir({ modo: "editar", contrato: sigue })}
            >
              {renovado}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/** Ningún contrato rige este mes: una línea que dice por qué, con su acción. */
function SinContrato({
  previo,
  sigue,
  mes,
  mesHoy,
  alquiler,
  abrir,
}: Contratos & {
  mes: Mes;
  mesHoy: Mes;
  alquiler: string | null;
  abrir: (b: BaseContrato) => void;
}) {
  let texto: string;
  let accion: { label: string; icon?: "refresh" | "add-circle"; base: BaseContrato };
  if (sigue) {
    texto = `El contrato ${sigue.desde <= mesHoy ? "empezó" : "empieza"} en ${mesConAnio(sigue.desde)}.`;
    accion = { label: "Editar", base: { modo: "editar", contrato: sigue } };
  } else if (previo) {
    const fin = finDelContrato(previo);
    texto = `El contrato ${fin < mesHoy ? "venció" : "vence"} en ${mesConAnio(fin)}.`;
    accion = { label: "Renovar", icon: "refresh", base: { modo: "renovar", contrato: previo } };
  } else if (alquiler) {
    texto =
      "Con el contrato cargado ves en qué mes va, cuándo vence y cuánto sería el próximo ajuste.";
    accion = {
      label: "Cargar contrato",
      icon: "add-circle",
      base: { modo: "nuevo", mes, fijo: alquiler },
    };
  } else return null;
  return (
    <div className="sin-contrato">
      <span>{texto}</span>
      <Button variant="secondary" size="sm" icon={accion.icon} onClick={() => abrir(accion.base)}>
        {accion.label}
      </Button>
    </div>
  );
}
