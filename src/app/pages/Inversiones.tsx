import { memo, useCallback, useMemo, useState } from "react";
import { type Currency, type Fecha, type Money, partesDeFecha } from "../../domain";
import {
  Amount,
  Brand,
  EmptyState,
  LineChart,
  Loading,
  marca,
  Skeleton,
  Table,
  type TableColumn,
  Tabs,
} from "../ds";
import { MESES, nombreDelDia } from "../formato";
import {
  type Cartera,
  cartera,
  conInteresesJuntos,
  type Datos,
  evolucion,
  type FilaLista,
  filasDeOps,
  fotosDe,
  logoDe,
  type Mercado,
  masNuevas,
  type Periodo,
  porciento,
  puntosDe,
  type Vista,
} from "../inversiones";
import {
  datosDeVista,
  desdeMes,
  marcaDeActivo,
  PERIODOS,
  paraDibujar,
  sim,
  unDecimal,
} from "../inversionesUi";
import { type AperturaOperacion, PanelOperacion } from "../panel/PanelOperacion";
import { useCargar } from "../shell/cargar";
import { useBaseDeCartera } from "../useBaseDeCartera";
import { useIntradia } from "../useIntradia";
import { type EstadoDePrecios, useInversiones } from "../useInversiones";
import { Encabezado } from "./Encabezado";
import { LineaDePrecios } from "./LineaDePrecios";
import { MonedaTabs } from "./MonedaTabs";
import { Tenencias } from "./Tenencias";
import "./daily.css";
import "./inversiones.css";

const VISTAS = [
  { value: "total", label: "Total", icon: "pie-chart-2" },
  { value: "trad", label: "Tradicional", icon: "buildings-2" },
  { value: "cripto", label: "Cripto", icon: "bitcoin" },
] as const;

let vez = 0;

/** Inversiones: lo invertido hoy, dónde está, cómo viene, las tenencias y las últimas operaciones. */
export function Inversiones() {
  const inv = useInversiones({ enVivo: true });
  const [vista, setVista] = useState<Vista>("total");
  const [moneda, setMoneda] = useState<Currency>("USD");
  const [apertura, setApertura] = useState<AperturaOperacion | null>(null);

  // estables, como el encabezado de abajo: la pantalla se rehace cada 3 segundos con los precios en vivo
  const abrir = useCallback((base: AperturaOperacion["base"]) => {
    vez += 1;
    setApertura({ base, vez });
  }, []);
  const cerrar = useCallback(() => setApertura(null), []);
  const editar = useCallback(
    (op: NonNullable<FilaLista["op"]>) => abrir({ kind: "op", op }),
    [abrir],
  );
  const cargar = () => abrir({ kind: "nuevo" });

  const vacio = !!inv.datos && inv.datos.operaciones.length === 0;

  useCargar("Cargar operación", cargar, !vacio);

  const encabezado = useMemo(
    () => (
      <Encabezado
        titulo="Inversiones"
        vista={
          vacio ? null : (
            <Tabs
              items={[...VISTAS]}
              value={vista}
              onChange={(v) => setVista(v as Vista)}
              variant="segmented"
              aria-label="Vista"
            />
          )
        }
        moneda={vacio ? null : <MonedaTabs value={moneda} onChange={setMoneda} />}
      />
    ),
    [vacio, vista, moneda],
  );

  return (
    <>
      {encabezado}
      {inv.error ? (
        <div className="pagina">
          <EmptyState
            size="page"
            illustration="error"
            title="No se pudieron traer tus inversiones"
            actions={[{ label: "Probar de nuevo", icon: "refresh", onClick: inv.reintentar }]}
          >
            Revisá la conexión y probá de nuevo. Lo que ya cargaste no se perdió.
          </EmptyState>
        </div>
      ) : inv.cargando || !inv.datos ? (
        <Cargando />
      ) : vacio ? (
        <div className="pagina">
          <EmptyState
            size="page"
            illustration="cotizacion"
            title="Sin inversiones cargadas"
            actions={[
              {
                label: "Cargar una compra",
                icon: "add-circle",
                variant: "primary",
                onClick: () => abrir({ kind: "nuevo", tipo: "compra" }),
              },
            ]}
          >
            Cargá una compra y acá ves cuánto vale hoy, con el precio al día.
          </EmptyState>
        </div>
      ) : (
        <Contenido
          datos={inv.datos}
          mercado={inv.mercado}
          estado={inv.estado}
          reintentarPrecios={inv.reintentarPrecios}
          hoyF={inv.hoyF}
          vista={vista}
          moneda={moneda}
          editar={editar}
        />
      )}
      <PanelOperacion apertura={apertura} onCerrar={cerrar} />
    </>
  );
}

function Cargando() {
  return (
    <Loading label="Cargando inversiones">
      <div className="pagina daily-cargando">
        <section className="daily-arriba">
          <div className="daily-total">
            <span className="k">Invertido hoy</span>
            <Skeleton kind="amount-xl" />
            <Skeleton kind="text" width={240} />
          </div>
          <div className="daily-medios">
            <div className="sec__head daily-medios__head">
              <span className="k">Dónde está</span>
            </div>
            <Skeleton kind="table" head={false} rows={3} columns={["1fr", 120, 56, 150]} />
          </div>
        </section>
        <section className="sec">
          <div className="sec__head">
            <h2 className="h2">Evolución</h2>
          </div>
          <Skeleton kind="chart" height={240} />
        </section>
        <section className="sec">
          <div className="sec__head">
            <h2 className="h2">Tenencias</h2>
          </div>
          <Skeleton kind="table" rows={7} columns={["1fr", 120, 150, 150, 150]} />
        </section>
      </div>
    </Loading>
  );
}

const LEYENDA: Record<Periodo, string> = {
  "24h": "Invertido cada media hora, últimas 24 horas",
  "7d": "Invertido cada día, última semana",
  "1m": "Invertido cada día, último mes",
  "6m": "Invertido cada semana, últimos 6 meses",
  "1a": "Invertido al cierre de cada mes, último año",
  historico: "Invertido al cierre de cada mes, desde la primera operación",
};

const MAS = 25;

interface FilaO extends FilaLista {
  dia: string;
}

function Contenido(p: {
  datos: Datos;
  mercado: Mercado;
  estado: EstadoDePrecios;
  reintentarPrecios: () => void;
  hoyF: Fecha;
  vista: Vista;
  moneda: Currency;
  editar: (op: NonNullable<FilaLista["op"]>) => void;
}) {
  const { datos, mercado, hoyF, vista, moneda } = p;
  const [periodo, setPeriodo] = useState<Periodo>("1a");
  const s = sim(moneda);

  const { dolar, tabla, base } = useBaseDeCartera(datos, mercado, vista, moneda, hoyF);
  const c: Cartera = useMemo(
    () => cartera(datos, mercado, vista, moneda, hoyF, tabla, base),
    [datos, mercado, vista, moneda, hoyF, tabla, base],
  );
  const deVista = useMemo(() => datosDeVista(datos, vista), [datos, vista]);
  const tenidos = useMemo(() => {
    const ids = new Set(c.filas.map((f) => f.activoId));
    return datos.activos.filter((a) => ids.has(a.id));
  }, [c.filas, datos.activos]);
  const horas = useIntradia(tenidos, mercado, periodo === "24h");
  const porFecha = useMemo(() => puntosDe(periodo, hoyF, c.desde), [periodo, hoyF, c.desde]);
  const puntos = horas.puntos ?? porFecha;
  const fotos = useMemo(() => fotosDe(deVista, puntos), [deVista, puntos]);
  const serie = useMemo(
    () => evolucion(deVista, horas.mercado, puntos, moneda, hoyF, tabla, fotos),
    [deVista, horas.mercado, puntos, moneda, hoyF, tabla, fotos],
  );
  const ops = useMemo(
    () =>
      conInteresesJuntos(filasDeOps(masNuevas(deVista.operaciones), datos, dolar, moneda, hoyF)),
    [deVista, datos, dolar, moneda, hoyF],
  );

  const mesHoy = MESES[partesDeFecha(hoyF).mes - 1];
  const sube = c.delMes.amount >= 0n;
  const pctHist = porciento(c.historica.amount, c.costo.amount);

  // de dónde salen los intereses y los dividendos, para la línea de abajo
  const conIntereses = [
    ...new Set(
      deVista.operaciones
        .filter((o) => o.tipo === "interes")
        .map((o) => datos.plataformas.find((x) => x.id === o.plataforma_id)?.nombre ?? ""),
    ),
  ].filter(Boolean);
  const partes = [
    conIntereses.length
      ? `Intereses de ${conIntereses.length > 1 ? `${conIntereses.slice(0, -1).join(", ")} y ${conIntereses.at(-1)}` : conIntereses[0]}`
      : null,
    c.dividendos.amount !== 0n ? "dividendos" : null,
  ].filter(Boolean);
  const dePremios = partes.length ? partes.join(" y ") : "Todavía no cobraste";
  const premios: Money = { amount: c.dividendos.amount + c.intereses.amount, currency: moneda };

  // las tradicionales que se ven: sus tablas cuentan el valor inicial como Balanz
  const tradicionales = c.plataformas
    .filter((x) => datos.plataformas.find((y) => y.id === x.id)?.tipo === "tradicional")
    .map((x) => x.nombre);

  const ganancias = [
    {
      nombre: "Ganancia histórica",
      valor: c.historica,
      hint:
        pctHist === null
          ? "Sobre lo que pusiste"
          : pctHist >= 0
            ? `Un ${Math.round(pctHist)} % sobre lo que pusiste`
            : `Un ${Math.round(-pctHist)} % menos de lo que pusiste`,
    },
    {
      nombre: "Sin realizar",
      valor: c.sinRealizar,
      hint: "Lo que tenés hoy contra lo que pagaste",
    },
    {
      nombre: "Realizada en ventas",
      valor: c.realizada,
      hint: c.desde ? `Desde ${desdeMes(c.desde)}` : "Todavía no vendiste",
    },
    { nombre: "Dividendos e intereses", valor: premios, hint: dePremios },
  ];

  return (
    <div className="pagina">
      {/* 1. Lo invertido: un solo número grande, y dónde está */}
      <section className="daily-arriba">
        <div className="daily-total">
          <span className="k">Invertido hoy</span>
          <Amount money={c.total} currency={s} size="xl" />
          {c.delMesPct !== null && c.delMes.amount !== 0n && (
            <span className="k inv-delta">
              <Amount
                money={c.delMes}
                currency={s}
                size="sm"
                tabular
                tone={sube ? "up" : "down"}
                sign="always"
              />
              en {mesHoy}, un {unDecimal(c.delMesPct)} % {sube ? "más" : "menos"}
            </span>
          )}
        </div>
        <div className="daily-medios">
          <div className="sec__head daily-medios__head inv-donde">
            <span className="k">Dónde está</span>
            <LineaDePrecios estado={p.estado} reintentar={p.reintentarPrecios} />
          </div>
          {c.plataformas.map((pl) => (
            <div key={pl.id} className="daily-fila">
              <span className="daily-fila__nombre inv-plat">
                <Brand id={marca(pl.nombre) ?? undefined} name={pl.nombre} size={20} decorative />
                {pl.nombre}
              </span>
              <span className="k inv-que">{pl.que}</span>
              <span className="k inv-pct">{String(Math.round(pl.pct))} %</span>
              <span className="daily-fila__monto">
                <Amount money={pl.valor} currency={s} size="sm" tabular />
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* 2. Evolución y ganancia histórica */}
      <section className="sec">
        <div className="sec__head inv-centro">
          <h2 className="h2">Evolución</h2>
          <Tabs
            items={[...PERIODOS]}
            value={periodo}
            onChange={(v) => setPeriodo(v as Periodo)}
            variant="segmented"
            aria-label="Período"
          />
        </div>
        {horas.cargando ? (
          <Loading label="Cargando las últimas 24 horas">
            <Skeleton kind="chart" height={240} />
          </Loading>
        ) : (
          <LineChart
            data={puntos.map((pt, i) => {
              const m: Money = { amount: serie[i] ?? 0n, currency: moneda };
              return { label: pt.label, title: pt.title, value: paraDibujar(m), money: m };
            })}
            currency={s}
            height={240}
            vsLabel={horas.puntos ? (prev) => `vs. ${prev.label}` : undefined}
            label={periodo === "24h" && !horas.puntos ? "Invertido ayer y hoy" : LEYENDA[periodo]}
          />
        )}
        <div className="inv-ganancias">
          {ganancias.map((g) => (
            <div key={g.nombre} className="inv-dato">
              <span className="k">{g.nombre}</span>
              <Amount money={g.valor} currency={s} size="md" tone="auto" sign="always" />
              <span className="k">{g.hint}</span>
            </div>
          ))}
        </div>
      </section>

      {/* 3. Tenencias, una tabla por tipo de activo */}
      <section className="sec">
        <div className="sec__head">
          <h2 className="h2">Tenencias</h2>
          <span className="k daily-nota">
            {tradicionales.length > 0 &&
              `En ${tradicionales.join(" y ")}, el valor inicial va sin comisiones y menos los dividendos cobrados. `}
            Tocá un activo para ver su detalle
          </span>
        </div>
        {c.filas.length ? (
          <Tenencias filas={c.filas} moneda={moneda} hoyF={hoyF} />
        ) : (
          <span className="k">
            No tenés nada en {vista === "trad" ? "inversiones tradicionales" : "cripto"} hoy.
          </span>
        )}
      </section>

      {/* 4. Operaciones */}
      <UltimasOperaciones ops={ops} moneda={moneda} hoyF={hoyF} editar={p.editar} />
    </div>
  );
}

/** Las últimas operaciones por día. Con `memo`: no cambian con cada precio en vivo, y son la tabla más larga. */
const UltimasOperaciones = memo(function UltimasOperaciones(p: {
  ops: readonly FilaLista[];
  moneda: Currency;
  hoyF: Fecha;
  editar: (op: NonNullable<FilaLista["op"]>) => void;
}) {
  const { ops, hoyF } = p;
  const [cuantas, setCuantas] = useState(MAS);
  const s = sim(p.moneda);
  const filasOps: FilaO[] = ops.slice(0, cuantas).map((o) => ({
    ...o,
    // los intereses juntos son de todo el mes, no del día del último
    dia:
      o.pagos > 1
        ? `Todo ${MESES[partesDeFecha(o.fecha).mes - 1]}${o.fecha.slice(0, 7) === hoyF.slice(0, 7) ? ", hasta hoy" : ""}`
        : nombreDelDia(o.fecha, hoyF, o.fecha.slice(0, 7) !== hoyF.slice(0, 7)),
  }));
  const colsOps: TableColumn<FilaO>[] = [
    {
      key: "desc",
      label: "Activo",
      lead: {
        brand: (r) => {
          const a = r.activo;
          return a && marcaDeActivo({ ticker: a.ticker, nombre: a.nombre, logo: logoDe(a) });
        },
        // sin logo (un fondo), el mismo ícono que en Tenencias; sin activo (un depósito), el de plata
        icon: (r) => (r.activo ? "graph-up" : "banknote-2"),
      },
    },
    { key: "tipo", label: "Operación", tag: true, width: 130, mobile: false },
    {
      key: "plataforma",
      label: "Plataforma",
      muted: true,
      brand: (r) => marca(r.plataforma),
      width: 160,
      mobile: false,
    },
    { key: "cantidad", label: "Cantidad", muted: true, align: "right", width: 140, mobile: false },
    {
      key: "monto",
      label: "Monto",
      amount: true,
      tone: "auto",
      sign: "always",
      width: 160,
      currency: s,
    },
  ];

  return (
    <section className="sec inv-ultima">
      <div className="sec__head">
        <h2 className="h2">Últimas operaciones</h2>
        <span className="k daily-nota">
          Vender para comprar otra cosa no es ganancia ni gasto: la plata queda en la plataforma
        </span>
      </div>
      {filasOps.length ? (
        <>
          <Table
            caption="Últimas operaciones por día"
            columns={colsOps}
            rows={filasOps}
            groupBy={(r) => r.dia}
            onRowClick={(r) => r.op && p.editar(r.op)}
            rowClickable={(r) => !!r.op && r.op.tipo !== "comision" && r.op.tipo !== "cambio_ratio"}
            animateRows
          />
          <div className="inv-pie">
            <span className="k">Tocá una operación para editarla o borrarla.</span>
            {ops.length > cuantas && (
              <button
                type="button"
                className="lnk inv-mas"
                onClick={() => setCuantas((n) => n + MAS)}
              >
                Ver más
              </button>
            )}
          </div>
        </>
      ) : (
        <span className="k">Todavía no hay operaciones.</span>
      )}
    </section>
  );
});
