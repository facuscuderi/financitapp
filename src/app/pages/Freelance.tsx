import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { consultas, type Fila, montoDelFijo } from "../../data";
import { type Currency, DECIMALS, type Money, mesDe, neg, partesDeFecha, sum } from "../../domain";
import {
  Amount,
  BarChart,
  Button,
  EmptyState,
  Loading,
  Skeleton,
  Table,
  type TableColumn,
  Tabs,
} from "../ds";
import { useLector } from "../factura/contexto";
import {
  type Categoria,
  cambioDeCategoria,
  categoriaPara,
  enMoneda,
  esCategoria,
  mesDeRecategorizar,
  tope,
  ultimos12,
  usoDelTope,
} from "../factura/factura";
import { diaEn } from "../fijos";
import { fechaCorta, hoy, MESES } from "../formato";
import { useAtajo } from "../useAtajo";
import { Encabezado } from "./Encabezado";
import { MonedaTabs } from "./MesNav";
import "./daily.css";
import "./freelance.css";

const CORTO = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const TRIMESTRES = [
  "Primer trimestre",
  "Segundo trimestre",
  "Tercer trimestre",
  "Cuarto trimestre",
];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

interface FilaFactura {
  id: string;
  pre: string;
  desc: string;
  cliente: string;
  fecha: string;
  cobrada: string;
  trimestre: string;
  mes: number;
  monto: Money;
  usd: Money | null;
  fila: Fila<"facturas">;
}

/** Freelance: lo facturado en el año, el monotributo, las facturas y cómo viene el año. */
export function Freelance() {
  const hoyF = hoy();
  const anioHoy = partesDeFecha(hoyF).anio;
  const [anio, setAnio] = useState(anioHoy);
  const [moneda, setMoneda] = useState<Currency>("ARS");
  const lector = useLector();
  const facturas = useQuery(consultas.facturas());
  const clientes = useQuery(consultas.clientes());
  // el monotributo y su cuota no frenan la pantalla: aparecen cuando llegan
  const perfil = useQuery(consultas.perfil());
  const fijos = useQuery(consultas.fijos());
  const montos = useQuery(consultas.fijoMontos());

  const cargar = () => lector.abrir({ kind: "nueva" });
  useAtajo("n", cargar);

  const nombres = useMemo(
    () => new Map((clientes.data ?? []).map((c) => [c.id, c.nombre])),
    [clientes.data],
  );
  const filas = useMemo<FilaFactura[]>(() => {
    const out: FilaFactura[] = [];
    for (const f of facturas.data ?? []) {
      const { anio: a, mes } = partesDeFecha(f.fecha);
      if (a !== anio) continue;
      const monto = enMoneda(f, moneda);
      if (!monto) continue;
      out.push({
        id: f.id,
        pre: `${f.tipo} ${f.numero}`,
        desc: f.descripcion ?? "",
        cliente: nombres.get(f.cliente_id) ?? f.razon_social ?? "",
        fecha: fechaCorta(f.fecha),
        cobrada: f.fecha_cobro ? fechaCorta(f.fecha_cobro) : "Sin cobrar",
        trimestre: TRIMESTRES[Math.floor((mes - 1) / 3)] ?? "",
        mes,
        monto,
        usd: moneda === "ARS" && f.moneda === "USD" ? enMoneda(f, "USD") : null,
        fila: f,
      });
    }
    return out;
  }, [facturas.data, anio, moneda, nombres]);

  const cargando = !facturas.data && facturas.isPending;
  const error = !facturas.data && facturas.isError;

  return (
    <>
      <Encabezado
        titulo="Freelance"
        acciones={
          <>
            <div className="mes-nav">
              <Button
                variant="ghost"
                icon="alt-arrow-left"
                iconOnly
                aria-label={String(anio - 1)}
                onClick={() => setAnio(anio - 1)}
              />
              <span className="mes-nav__label" aria-live="polite">
                {anio}
              </span>
              <Button
                variant="ghost"
                icon="alt-arrow-right"
                iconOnly
                aria-label={String(anio + 1)}
                onClick={() => setAnio(anio + 1)}
              />
            </div>
            <MonedaTabs value={moneda} onChange={setMoneda} />
            <Button variant="primary" icon="add-circle" kbd="N" onClick={cargar}>
              Cargar factura
            </Button>
          </>
        }
      />
      {error ? (
        <div className="pagina">
          <EmptyState
            size="page"
            illustration="error"
            title="No se pudieron traer tus facturas"
            actions={[
              { label: "Probar de nuevo", icon: "refresh", onClick: () => void facturas.refetch() },
            ]}
          >
            Revisá la conexión y probá de nuevo. Lo que ya cargaste no se perdió.
          </EmptyState>
        </div>
      ) : cargando ? (
        <Loading label="Cargando tus facturas">
          <div className="pagina daily-cargando">
            <div className="daily-arriba">
              <div className="daily-total">
                <Skeleton width={180} height={14} />
                <Skeleton width={260} height={48} />
                <Skeleton width={220} height={14} />
              </div>
              <div className="daily-total">
                <Skeleton width="100%" height={40} />
                <Skeleton width="100%" height={40} />
                <Skeleton width="100%" height={40} />
              </div>
            </div>
            <Skeleton kind="table" rows={8} columns={["1fr", 220, 100, 100, 160]} />
          </div>
        </Loading>
      ) : !filas.length ? (
        <div className="pagina">
          <EmptyState
            size="page"
            illustration="factura"
            title={`No facturaste en ${anio}${moneda === "USD" ? " en dólares" : ""}`}
            actions={[
              { label: "Cargar factura", icon: "add-circle", variant: "primary", onClick: cargar },
            ]}
          >
            Soltá el PDF de ARCA en cualquier pantalla y se carga solo, con su cliente y el mes en
            que la cobraste.
          </EmptyState>
        </div>
      ) : (
        <DelAnio
          filas={filas}
          anio={anio}
          moneda={moneda}
          facturas={facturas.data ?? []}
          categoria={perfil.data?.[0]?.monotributo_categoria ?? null}
          cuota={cuotaDelMonotributo(fijos.data ?? [], montos.data ?? [], mesDe(hoyF))}
          editar={(r) => lector.abrir({ kind: "factura", fila: r.fila })}
        />
      )}
    </>
  );
}

/** La cuota del monotributo de este mes: el fijo que se llama así (grupo Impuestos), con su día de pago. */
function cuotaDelMonotributo(
  fijos: readonly Fila<"fijos">[],
  montos: readonly Fila<"fijo_montos">[],
  mes: string,
): { monto: Money; dia: number | null } | null {
  const f = fijos.find((x) => /monotributo/i.test(x.descripcion));
  const m = f ? montoDelFijo(f, montos, mes) : null;
  return f && m ? { monto: m, dia: diaEn(f, mes) } : null;
}

function DelAnio(p: {
  filas: FilaFactura[];
  anio: number;
  moneda: Currency;
  facturas: readonly Fila<"facturas">[];
  categoria: string | null;
  cuota: { monto: Money; dia: number | null } | null;
  editar: (r: FilaFactura) => void;
}) {
  const { filas, anio, moneda } = p;
  const sim = moneda === "ARS" ? "$" : "US$";
  const [filtro, setFiltro] = useState("todo");
  const hoyF = hoy();
  const { anio: anioHoy, mes: mesHoy } = partesDeFecha(hoyF);

  const bruto = sum(
    filas.map((r) => r.monto),
    moneda,
  );
  const ultima = filas[0];
  // el monotributo mira los últimos 12 meses en pesos, hasta hoy
  const ult12 = ultimos12(p.facturas, mesDe(hoyF));
  const anotada: Categoria | null = esCategoria(p.categoria) ? p.categoria : null;
  const categoria = anotada ?? categoriaPara(ult12);
  const uso = categoria ? usoDelTope(ult12, categoria) : null;
  const recategoriza = mesDeRecategorizar(mesHoy);
  const proxima = categoria ? cambioDeCategoria(ult12, categoria) : null;

  const porCliente = new Map<string, FilaFactura[]>();
  for (const r of filas) porCliente.set(r.cliente, [...(porCliente.get(r.cliente) ?? []), r]);
  const deCliente = (c: string) => porCliente.get(c) ?? [];
  const clientes = [...porCliente.keys()];
  const elegido = filtro === "todo" || porCliente.has(filtro) ? filtro : "todo";
  const visibles = elegido === "todo" ? filas : deCliente(elegido);

  const porMes = Array.from({ length: 12 }, (_, i) =>
    sum(
      filas.filter((r) => r.mes === i + 1).map((r) => r.monto),
      moneda,
    ),
  );
  const conFactura = porMes.filter((m) => m.amount > 0n).length;
  const mesesCorridos = anio === anioHoy ? mesHoy : anio < anioHoy ? 12 : 0;
  const mejor = clientes
    .map((c) => ({
      nombre: c,
      cuantas: deCliente(c).length,
      monto: sum(
        deCliente(c).map((r) => r.monto),
        moneda,
      ),
    }))
    .sort((a, b) =>
      b.monto.amount > a.monto.amount ? 1 : b.monto.amount < a.monto.amount ? -1 : 0,
    )[0];
  const promedio: Money = { ...bruto, amount: bruto.amount / BigInt(filas.length) };

  const cols: TableColumn<FilaFactura>[] = [
    { key: "desc", label: "Concepto", lead: { pre: (r) => r.pre } },
    { key: "cliente", label: "Cliente", muted: true, width: 220, mobile: false },
    { key: "fecha", label: "Fecha", muted: true, width: 100, mobile: false },
    { key: "cobrada", label: "Cobrada", muted: true, width: 100, mobile: false },
    // las E en dólares, como dicen, solo si hay alguna a la vista
    ...(visibles.some((r) => r.usd)
      ? [
          {
            key: "usd",
            label: "En dólares",
            muted: true,
            align: "right" as const,
            width: 140,
            mobile: false,
            render: (v: unknown) =>
              v ? <Amount money={v as Money} currency="US$" size="sm" tabular /> : null,
          },
        ]
      : []),
    { key: "monto", label: "Monto", amount: true, width: 160, currency: sim },
  ];

  return (
    <div className="pagina freelance">
      {/* lo facturado en el año: el número grande; y el monotributo, que va como gasto fijo */}
      <section className="daily-arriba">
        <div className="daily-total" data-blanco="bruto">
          <span className="k">Facturado en {anio}</span>
          <Amount money={bruto} currency={sim} size="xl" />
          <span className="k">
            {filas.length === 1 ? "Una factura" : `${filas.length} facturas`}
            {ultima ? `, la última en ${MESES[ultima.mes - 1]}.` : "."} Entra como ingreso en Gasto
            del mes.
          </span>
        </div>
        <div className="daily-medios">
          <div className="sec__head daily-medios__head">
            <span className="k">
              {categoria
                ? anotada
                  ? `Monotributo, categoría ${categoria}`
                  : `Monotributo, te toca la ${categoria}`
                : "Monotributo"}
            </span>
            <Link to="/fijos" className="lnk">
              Ver recurrentes y fijos
            </Link>
          </div>
          {p.cuota && (
            <div className="daily-fila">
              <span className="daily-fila__nombre">Cuota del mes</span>
              <span className="k freelance-k">
                Gasto fijo{p.cuota.dia ? `, vence el ${p.cuota.dia}` : ""}
              </span>
              <span className="daily-fila__monto">
                <Amount money={neg(p.cuota.monto)} size="sm" tone="down" tabular />
              </span>
            </div>
          )}
          <div className="daily-fila">
            <span className="daily-fila__nombre">Facturado en los últimos 12 meses</span>
            {uso !== null && <span className="k freelance-k">El {uso} % del tope</span>}
            <span className="daily-fila__monto">
              <Amount money={ult12} size="sm" tabular />
            </span>
          </div>
          {categoria && (
            <div className="daily-fila">
              <span className="daily-fila__nombre">Tope anual de la categoría {categoria}</span>
              <span className="k freelance-k">
                {proxima?.cambio === "baja" && proxima.a
                  ? `En ${recategoriza} podés bajar a la ${proxima.a}`
                  : `Recategorizás en ${recategoriza}`}
              </span>
              <span className="daily-fila__monto">
                <Amount money={tope(categoria)} size="sm" tabular />
              </span>
            </div>
          )}
        </div>
      </section>

      {/* las facturas del año */}
      <section className="sec">
        <div className="sec__head">
          <h2 className="h2">Facturas de {anio}</h2>
          <span className="k daily-nota">
            {moneda === "ARS" ? "Las E, en pesos al dólar del cobro" : "Solo las E, en dólares"}
          </span>
        </div>
        {clientes.length > 1 && (
          <Tabs
            items={[
              { value: "todo", label: "Todos", count: filas.length, icon: "list" },
              ...clientes.map((c) => ({
                value: c,
                label: c,
                count: deCliente(c).length,
                icon: "case-minimalistic" as const,
              })),
            ]}
            value={elegido}
            onChange={setFiltro}
            variant="line"
            aria-label="Cliente"
          />
        )}
        <div data-blanco="tabla">
          <Table
            caption={`Facturas emitidas en ${anio}`}
            columns={cols}
            rows={visibles}
            groupBy={(r) => r.trimestre}
            groupTotal="monto"
            groupTone={() => "up"}
            onRowClick={p.editar}
            animateRows
          />
        </div>
        <span className="k">Tocá una factura para editarla o borrarla.</span>
      </section>

      {/* por mes y el tope de la categoría, abajo */}
      <section className="sec daily-abajo">
        <div className="daily-como">
          <h2 className="h2">Cómo viene el año</h2>
          <p className="daily-prosa">
            {mesesCorridos
              ? `Facturaste en ${conFactura} de los ${mesesCorridos} meses.`
              : `Facturaste en ${conFactura} ${conFactura === 1 ? "mes" : "meses"}.`}{" "}
            {categoria && uso !== null && proxima
              ? proxima.cambio === "baja"
                ? `Con lo de los últimos 12 meses usás el ${uso} % del tope de la ${categoria} y te alcanza la ${proxima.a}: en ${recategoriza} podés bajar.`
                : proxima.cambio === "sube"
                  ? proxima.a
                    ? `Con lo de los últimos 12 meses te pasás del tope de la ${categoria}: en ${recategoriza} pasás a la ${proxima.a}.`
                    : `Con lo de los últimos 12 meses te pasás del tope de la última categoría del monotributo.`
                  : `Con lo de los últimos 12 meses usás el ${uso} % del tope, así que en ${recategoriza} seguís en la categoría ${categoria}.`
              : ""}
          </p>
          {categoria && uso !== null && (
            <div
              className="freelance-tope"
              role="img"
              aria-label={`Usás el ${uso} % del tope anual de la categoría ${categoria}`}
            >
              <span style={{ width: `${Math.min(uso, 100)}%` }} />
            </div>
          )}
          <div className="daily-filas">
            <div className="daily-fila">
              <span className="daily-fila__nombre">Promedio por factura</span>
              <Amount money={promedio} currency={sim} size="sm" tabular />
            </div>
            {mejor && clientes.length > 1 && (
              <div className="daily-fila">
                <span className="daily-fila__nombre">Mejor cliente, {mejor.nombre}</span>
                <span className="k freelance-k">
                  {mejor.cuantas === 1 ? "Una factura" : `${mejor.cuantas} facturas`}
                </span>
                <span className="daily-fila__monto">
                  <Amount money={mejor.monto} currency={sim} size="sm" tabular />
                </span>
              </div>
            )}
            {ultima && (
              <div className="daily-fila">
                <span className="daily-fila__nombre">Última factura</span>
                <span className="k freelance-k">
                  {ultima.cliente}, {ultima.fecha}
                </span>
                <span className="daily-fila__monto">
                  <Amount money={ultima.monto} currency={sim} size="sm" tabular />
                </span>
              </div>
            )}
          </div>
        </div>
        <div className="daily-grafico">
          <div className="sec__head">
            <span className="k">Facturado por mes</span>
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
            highlight={anio === anioHoy ? mesHoy - 1 : undefined}
            currency={sim}
            label={`Facturado por mes en ${anio}`}
          />
        </div>
      </section>
    </div>
  );
}
