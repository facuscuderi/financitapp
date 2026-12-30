import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "@tanstack/react-router";
import { memo, type ReactNode, useCallback, useMemo, useState } from "react";
import { consultas } from "../../data";
import {
  type Cantidad,
  type Currency,
  cantidad,
  DECIMALS,
  type Fecha,
  type Money,
  partesDeFecha,
  sumarDias,
  valorar,
} from "../../domain";
import {
  Amount,
  Button,
  EmptyState,
  LineChart,
  Loading,
  Skeleton,
  Table,
  type TableColumn,
  Tabs,
} from "../ds";
import { fechaCorta, MESES } from "../formato";
import {
  type ActivoF,
  cartera,
  conInteresesJuntos,
  costosDe,
  type Datos,
  decimalesDe,
  type FilaLista,
  type FilaLote,
  filasDeOps,
  formatoCantidad,
  lotesDe,
  type Mercado,
  masNuevas,
  type Periodo,
  porciento,
  precios,
  puntosDe,
  serieDeActivo,
} from "../inversiones";
import { ochos, PERIODOS, paraDibujar, pctTexto, sim, unDecimal } from "../inversionesUi";
import { type AperturaOperacion, PanelOperacion } from "../panel/PanelOperacion";
import { type AperturaPlazo, PanelPlazo } from "../panel/PanelPlazo";
import type { BasePlazo } from "../panel/plazo";
import {
  dondeEsta,
  type FilaPlazo,
  filasDePlazos,
  monedaDe,
  type PlazoF,
  tablaDePlazos,
  tasaTexto,
} from "../plazos";
import { useCargar } from "../shell/cargar";
import { useBaseDeCartera } from "../useBaseDeCartera";
import { useIntradia } from "../useIntradia";
import { type EstadoDePrecios, useInversiones } from "../useInversiones";
import { Encabezado } from "./Encabezado";
import { LineaDePrecios } from "./LineaDePrecios";
import { Molde } from "./Molde";
import { MonedaTabs } from "./MonedaTabs";
import "./daily.css";
import "./inversiones.css";

/** Cómo se cuentan las unidades de cada clase («12 CEDEARs de META», «0,0649 BTC»). */
function unidades(a: ActivoF, c: string, uno: boolean): string {
  switch (a.clase) {
    case "cedear":
      return `${c} ${uno ? "CEDEAR" : "CEDEARs"} de ${a.ticker}`;
    case "accion":
      return `${c} ${uno ? "acción" : "acciones"} de ${a.ticker}`;
    case "fci":
      return `${c} ${uno ? "cuotaparte" : "cuotapartes"} de ${a.ticker}`;
    case "bono":
      return `${c} ${uno ? "bono" : "bonos"} ${a.ticker}`;
    default:
      return `${c} ${a.ticker}`;
  }
}

const y = (xs: string[]) =>
  xs.length > 1 ? `${xs.slice(0, -1).join(", ")} y ${xs.at(-1)}` : (xs[0] ?? "");

let vez = 0;
/** Una unidad, en la escala de las cantidades. */
const UNO = 10n ** 12n;

/** El detalle de un activo: lo que tenés, cómo te va, su precio contra tu costo, las compras y las operaciones. */
export function Activo() {
  const { ticker } = useParams({ strict: false }) as { ticker?: string };
  const inv = useInversiones({ enVivo: true });
  const [moneda, setMoneda] = useState<Currency>("USD");
  const [apertura, setApertura] = useState<AperturaOperacion | null>(null);
  const activo = inv.datos?.activos.find((a) => a.ticker === ticker) ?? null;
  const plazosQ = useQuery(consultas.plazosFijos());
  const plazos = useMemo(
    () => (plazosQ.data ?? []).filter((x) => x.activo_id === activo?.id),
    [plazosQ.data, activo?.id],
  );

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
  // cargar desde el detalle: una compra de este activo, en la plataforma donde lo tenés
  const plataforma = activo
    ? inv.datos?.operaciones.find((o) => o.activo_id === activo.id)?.plataforma_id
    : undefined;
  const cargar = () => abrir({ kind: "nuevo", tipo: "compra", activo: activo?.id, plataforma });

  useCargar("Cargar operación", cargar);

  const titulo = activo?.nombre ?? ticker ?? "Activo";
  const encabezado = useMemo(
    () => (
      <Encabezado
        titulo={titulo}
        arriba={
          <Link to="/inversiones" className="lnk">
            Inversiones
          </Link>
        }
        moneda={<MonedaTabs value={moneda} onChange={setMoneda} />}
      />
    ),
    [titulo, moneda],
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
        <Loading label="Cargando el activo">
          <div className="pagina daily-cargando">
            <section className="daily-arriba">
              <div className="daily-total">
                <span className="k">Tenés hoy</span>
                <Skeleton kind="amount-xl" />
                <Skeleton kind="text" width={240} />
              </div>
              <div className="daily-medios">
                <div className="sec__head daily-medios__head">
                  <span className="k">Cómo te va</span>
                </div>
                <Skeleton kind="table" head={false} rows={5} columns={["1fr", 200, 150]} />
              </div>
            </section>
            <section className="sec">
              <div className="sec__head">
                <h2 className="h2">Precio</h2>
              </div>
              <Skeleton kind="chart" height={240} />
            </section>
          </div>
        </Loading>
      ) : !activo ? (
        <div className="pagina">
          <EmptyState
            size="page"
            illustration="busqueda"
            title={`No tenés ${ticker ?? "ese activo"}`}
            actions={[{ label: "Ver inversiones", to: "/inversiones" }]}
          >
            No hay operaciones de ese activo en tus inversiones.
          </EmptyState>
        </div>
      ) : (
        <Detalle
          activo={activo}
          datos={inv.datos}
          mercado={inv.mercado}
          estado={inv.estado}
          reintentarPrecios={inv.reintentarPrecios}
          hoyF={inv.hoyF}
          moneda={moneda}
          plazos={plazos}
          editar={editar}
        />
      )}
      <PanelOperacion apertura={apertura} onCerrar={cerrar} />
    </>
  );
}

interface FilaO extends FilaLista {
  dia: string;
  precio: Money | null;
}

function Detalle(p: {
  activo: ActivoF;
  datos: Datos;
  mercado: Mercado;
  estado: EstadoDePrecios;
  reintentarPrecios: () => void;
  hoyF: Fecha;
  moneda: Currency;
  /** Los plazos fijos del activo (el fixed de Nexo): con alguno, el detalle muestra dónde está y los plazos. */
  plazos: readonly PlazoF[];
  editar: (op: NonNullable<FilaLista["op"]>) => void;
}) {
  const { activo, datos, mercado, hoyF, moneda } = p;
  const [periodo, setPeriodo] = useState<Periodo>("1a");
  const s = sim(moneda);
  const dec = decimalesDe(activo.clase);

  const { dolar, tabla, base } = useBaseDeCartera(datos, mercado, "total", moneda, hoyF);
  const c = useMemo(
    () => cartera(datos, mercado, "total", moneda, hoyF, tabla, base),
    [datos, mercado, moneda, hoyF, tabla, base],
  );
  const filas = c.filas.filter((f) => f.activoId === activo.id);
  const cant = filas.reduce((t, f) => t + f.cantidad, 0n);
  const valor: Money = { amount: filas.reduce((t, f) => t + f.valor.amount, 0n), currency: moneda };
  const libro = c.libros.get(activo.id);
  const costo = libro?.costo ?? { amount: 0n, currency: moneda };
  const peso = porciento(valor.amount, c.total.amount);

  const precioDe = useMemo(() => precios(mercado, hoyF), [mercado, hoyF]);
  const pHoy = precioDe(activo.id, hoyF);
  const precioHoy = pHoy ? tabla.convertir(valorar(UNO, pHoy), moneda, hoyF) : null;
  const pAyer = precioDe(activo.id, sumarDias(hoyF, -1));
  const precioAyer = pAyer ? tabla.convertir(valorar(UNO, pAyer), moneda, hoyF) : null;
  const variacion =
    mercado.vivos.get(activo.id)?.variacion ??
    (precioHoy && precioAyer
      ? porciento(precioHoy.amount - precioAyer.amount, precioAyer.amount)
      : null);

  const costoProm: Money | null =
    libro && libro.cantidad > 0n
      ? { amount: (libro.costo.amount * UNO) / libro.cantidad, currency: moneda }
      : null;
  const sinRealizar: Money = { amount: valor.amount - costo.amount, currency: moneda };
  const ventas = libro?.ventas ?? [];
  const realizado: Money = {
    amount: ventas.reduce((t, v) => t + v.resultado.amount, 0n),
    currency: moneda,
  };
  const ultimaVenta = ventas.at(-1);
  const cobros = (libro?.cobros ?? []).filter((x) => x.tipo !== "comision");
  const cobrado: Money = {
    amount: cobros.reduce((t, x) => t + x.monto.amount, 0n),
    currency: moneda,
  };
  const anio = partesDeFecha(hoyF).anio;
  const cobrosDelAnio = cobros.filter((x) => partesDeFecha(x.fecha).anio === anio).length;
  const esInteres = cobros.length > 0 && cobros.every((x) => x.tipo === "interes");

  const fechaLarga = (f: Fecha) => {
    const { mes, dia } = partesDeFecha(f);
    return `${dia} de ${MESES[mes - 1]}`;
  };
  const datosFila: { nombre: string; hint: string; valor: Money | null; signo?: boolean }[] = [
    {
      nombre: "Precio de hoy",
      hint:
        variacion === null
          ? "Del último cierre"
          : variacion === 0
            ? "Igual que ayer"
            : `Un ${unDecimal(variacion)} % ${variacion > 0 ? "más" : "menos"} que ayer`,
      valor: precioHoy,
    },
    { nombre: "Tu costo promedio", hint: "Lo que pagaste por cada uno", valor: costoProm },
    {
      nombre: "Resultado sin realizar",
      hint: (() => {
        const pct = porciento(sinRealizar.amount, costo.amount);
        return pct === null
          ? "Contra lo que pagaste"
          : `Un ${Math.abs(Math.round(pct))} % ${pct >= 0 ? "sobre" : "menos de"} lo que pagaste`;
      })(),
      valor: sinRealizar,
      signo: true,
    },
    {
      nombre: "Realizado en ventas",
      hint: ultimaVenta
        ? `Vendiste ${formatoCantidad(ultimaVenta.cantidad, dec)} el ${fechaLarga(ultimaVenta.fecha)}`
        : "Todavía no vendiste",
      valor: realizado,
      signo: true,
    },
  ];
  if (cobros.length)
    datosFila.push({
      nombre: esInteres ? "Intereses" : "Dividendos",
      hint: `${cobrosDelAnio} ${cobrosDelAnio === 1 ? "pago" : "pagos"} en ${anio}${esInteres ? "" : ", ya sin retenciones"}`,
      valor: cobrado,
      signo: true,
    });

  const soloEste = useMemo(() => [activo], [activo]);
  const horas = useIntradia(soloEste, mercado, periodo === "24h");
  const porFecha = useMemo(
    () =>
      puntosDe(
        periodo,
        hoyF,
        datos.operaciones
          .filter((o) => o.activo_id === activo.id)
          .reduce<Fecha | null>((d, o) => (d === null || o.fecha < d ? o.fecha : d), null),
      ),
    [periodo, hoyF, datos.operaciones, activo.id],
  );
  const puntos = horas.puntos ?? porFecha;
  const costos = useMemo(
    () => costosDe(datos, activo.id, puntos, moneda, tabla),
    [datos, activo.id, puntos, moneda, tabla],
  );
  const serie = useMemo(
    () => serieDeActivo(datos, horas.mercado, activo.id, puntos, moneda, hoyF, tabla, costos),
    [datos, horas.mercado, activo.id, puntos, moneda, hoyF, tabla, costos],
  );
  // el gráfico arranca donde hay precio (un activo nuevo no tiene cierres de antes)
  const desde = Math.max(
    0,
    serie.findIndex((x) => x.precio),
  );
  const conPrecio = serie.filter((x) => x.precio).length > 1;

  const lotes = libro ? lotesDe(libro, precioHoy, dec) : [];
  interface FilaL extends FilaLote {
    pctTxt: string;
  }
  const filasLotes: FilaL[] = lotes.map((l) => ({ ...l, pctTxt: pctTexto(l.pct) }));
  const colsLotes: TableColumn<FilaL>[] = [
    { key: "desc", label: "Compra", lead: {} },
    { key: "cantidad", label: "Cantidad", muted: true, align: "right", width: 120 },
    {
      key: "precio",
      label: "Pagaste cada uno",
      amount: true,
      width: 160,
      currency: s,
      mobile: false,
    },
    { key: "costo", label: "Costo", amount: true, width: 150, currency: s, mobile: false },
    { key: "valor", label: "Valor hoy", amount: true, width: 150, currency: s, mobile: false },
    {
      key: "resultado",
      label: "Resultado",
      amount: true,
      width: 150,
      render: (_, r) => (
        <Molde
          importe
          molde={
            <Amount value={-Number(ochos(paraDibujar(r.costo)))} currency={s} size="sm" tabular />
          }
        >
          <Amount money={r.resultado} currency={s} size="sm" tone="auto" sign="always" tabular />
        </Molde>
      ),
    },
    { key: "pctTxt", label: "%", muted: true, align: "right", width: 72, mobile: false },
  ];

  const ops = useMemo(
    () =>
      conInteresesJuntos(
        filasDeOps(
          masNuevas(datos.operaciones.filter((o) => o.activo_id === activo.id)),
          datos,
          dolar,
          moneda,
          hoyF,
        ),
      ),
    [datos, dolar, moneda, hoyF, activo.id],
  );
  const plats = [...new Set(filas.map((f) => f.plataforma))];
  const cantTxt = formatoCantidad(cant, dec);

  // ---- plazos fijos (el fixed de Nexo): dónde está lo que tenés y los plazos, con su panel ----
  const conPlazos = p.plazos.length > 0;
  const activos = useMemo(() => new Map(datos.activos.map((a) => [a.id, a])), [datos.activos]);
  // recorre todos los cierres: solo si hay plazos (sin ellos nadie la usa)
  const tablaPl = useMemo(
    () => (conPlazos ? tablaDePlazos(datos, mercado, hoyF) : tabla),
    [conPlazos, datos, mercado, hoyF, tabla],
  );
  // la plataforma de los plazos: la del último (si no, donde lo tenés)
  const platPlazo =
    [...p.plazos].sort((a, b) => (a.desde > b.desde ? -1 : 1))[0]?.plataforma_id ??
    filas[0]?.plataformaId ??
    "";
  const tenenciaEn = (id: string) =>
    filas.filter((f) => f.plataformaId === id).reduce((t, f) => t + f.cantidad, 0n);
  const plazosPlat = p.plazos.filter((x) => x.plataforma_id === platPlazo);
  const unidad = monedaDe(activo.ticker) ?? "USDT";
  const enUnidad = (c: Cantidad): Money => ({
    amount: c / 10n ** BigInt(12 - DECIMALS[unidad]),
    currency: unidad,
  });
  const filasPlazos = useMemo(
    () =>
      p.plazos.length ? filasDePlazos(p.plazos, datos.operaciones, activos, hoyF, tablaPl) : [],
    [p.plazos, datos.operaciones, activos, hoyF, tablaPl],
  );
  const [apPlazo, setApPlazo] = useState<AperturaPlazo | null>(null);
  function abrirPlazo(b: Omit<BasePlazo, "activoId" | "plataformaId">) {
    vez += 1;
    setApPlazo({ base: { ...b, activoId: activo.id, plataformaId: platPlazo }, vez });
  }
  const vigente = filasPlazos.find((r) => r.grupo === "Vigente");
  const enNexo = vigente?.plazo.paga_en_id
    ? activos.get(vigente.plazo.paga_en_id)?.ticker !== activo.ticker
    : false;

  interface FilaDonde {
    nombre: string;
    hint: ReactNode;
    valor: Money;
    signo?: boolean;
  }
  const filasDonde: FilaDonde[] = [];
  if (conPlazos) {
    const d = dondeEsta(tenenciaEn(platPlazo), plazosPlat, activos, hoyF, tablaPl);
    const nombrePlat = datos.plataformas.find((x) => x.id === platPlazo)?.nombre ?? "";
    const otras = filas.filter((f) => f.plataformaId !== platPlazo && f.cantidad !== 0n);
    filasDonde.push({
      nombre: otras.length ? `Libre en ${nombrePlat}` : "Libre",
      hint: "Rinde todos los días y lo sacás cuando quieras",
      valor: enUnidad(d.libre),
    });
    if (d.bloqueado > 0n && d.plazo)
      filasDonde.push({
        nombre: "En plazo fijo",
        hint:
          d.enCurso > 1
            ? `En ${d.enCurso} plazos, el primero vence el ${fechaLarga(d.plazo.hasta)}`
            : d.plazo.tasa === null
              ? `Hasta el ${fechaLarga(d.plazo.hasta)}`
              : `Al ${tasaTexto(d.plazo.tasa, 1)} hasta el ${fechaLarga(d.plazo.hasta)}`,
        valor: enUnidad(d.bloqueado),
      });
    if (d.devengado && d.devengado.amount !== 0n)
      filasDonde.push({
        nombre: "Interés del plazo, hasta hoy",
        hint:
          d.devengadoUsd && d.devengado.currency !== unidad ? (
            <>
              <Amount money={d.devengadoUsd} currency="US$" size="sm" /> a precio de hoy
            </>
          ) : (
            "Se cobra al vencer"
          ),
        valor: d.devengado,
        signo: true,
      });
    for (const f of otras)
      filasDonde.push({ nombre: f.plataforma, hint: "Libre", valor: enUnidad(f.cantidad) });
  }

  const colsPlazos: TableColumn<FilaPlazo>[] = [
    { key: "desde", label: "Desde", lead: {} },
    { key: "hasta", label: "Hasta", muted: true, width: 130, mobile: false },
    {
      key: "bloqueado",
      label: "Bloqueado",
      muted: true,
      align: "right",
      width: 150,
      mobile: false,
    },
    { key: "tasa", label: "Tasa", muted: true, align: "right", width: 88, mobile: false },
    { key: "interes", label: "Interés", align: "right", width: 230, mobile: false },
    {
      key: "usd",
      label: "En dólares",
      amount: true,
      currency: "US$",
      tone: "auto",
      sign: "always",
      width: 140,
    },
  ];

  return (
    <div className="pagina">
      {/* 1. Lo que tenés de este activo: un solo número grande, y cómo te va */}
      <section className="daily-arriba">
        <div className="daily-total">
          <span className="k">Tenés hoy</span>
          <Amount money={valor} currency={s} size="xl" />
          <span className="k">
            {cant > 0n
              ? `${unidades(activo, cantTxt, cant === UNO)} en ${y(plats)}${peso !== null ? `, el ${unDecimal(peso)} % de lo invertido` : ""}`
              : "Ya no tenés: lo vendiste todo"}
          </span>
        </div>
        <div className="daily-medios">
          <div className="sec__head daily-medios__head inv-donde">
            <span className="k">{conPlazos ? "Dónde está" : "Cómo te va"}</span>
            <LineaDePrecios estado={p.estado} reintentar={p.reintentarPrecios} />
          </div>
          {filasDonde.map((d) => (
            <div key={d.nombre} className="daily-fila">
              <span className="daily-fila__nombre inv-plat">{d.nombre}</span>
              <span className="k inv-que">{d.hint}</span>
              <span className="daily-fila__monto">
                <Amount
                  money={d.valor}
                  currency={null}
                  unit={d.valor.currency}
                  size="sm"
                  tone={d.signo ? "up" : "neutral"}
                  sign={d.signo ? "always" : "auto"}
                  tabular
                />
              </span>
            </div>
          ))}
          {!conPlazos &&
            datosFila.map((d) => (
              <div key={d.nombre} className="daily-fila">
                <span className="daily-fila__nombre inv-plat">{d.nombre}</span>
                <span className="k inv-que">{d.hint}</span>
                <span className="daily-fila__monto">
                  {d.valor ? (
                    <Amount
                      money={d.valor}
                      currency={s}
                      size="sm"
                      tone={d.signo && d.valor.amount !== 0n ? "auto" : "neutral"}
                      sign={d.signo && d.valor.amount !== 0n ? "always" : "auto"}
                      tabular
                    />
                  ) : (
                    <span className="k">Sin precio</span>
                  )}
                </span>
              </div>
            ))}
        </div>
      </section>

      {/* 2. Plazos fijos: el vigente arriba, con lo que pagaría al vencer, y los terminados con lo que pagaron */}
      {conPlazos && (
        <section className="sec">
          <div className="sec__head inv-centro">
            <h2 className="h2">Plazos fijos</h2>
            <Button
              variant="secondary"
              size="sm"
              icon="add-circle"
              onClick={() => abrirPlazo({ modo: "nuevo", plazo: vigente?.plazo ?? null })}
            >
              Nuevo plazo fijo
            </Button>
          </div>
          <Table
            caption={`Plazos fijos de ${activo.ticker}: el vigente y los que ya terminaron`}
            columns={colsPlazos}
            rows={filasPlazos}
            groupBy={(r) => r.grupo}
            onRowClick={(r) =>
              r.grupo === "Vigente" && abrirPlazo({ modo: "editar", plazo: r.plazo })
            }
            rowClickable={(r) => r.grupo === "Vigente"}
            animateRows
          />
          {vigente && (
            <span className="k">
              {enNexo
                ? "El interés del vigente es estimado, con el NEXO al precio de hoy. Tocalo para editarlo o renovarlo."
                : "El interés del vigente es estimado. Tocalo para editarlo o renovarlo."}
            </span>
          )}
        </section>
      )}

      {/* 2. Precio contra lo que pagaste */}
      {conPrecio && !conPlazos && (
        <section className="sec">
          <div className="sec__head inv-centro">
            <h2 className="h2">Precio</h2>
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
              data={puntos.slice(desde).map((pt, j) => {
                const m = serie[desde + j]?.precio ?? null;
                return {
                  label: pt.label,
                  title: pt.title,
                  value: m ? paraDibujar(m) : 0,
                  money: m ?? undefined,
                };
              })}
              // en 24 h el costo, que suele estar lejos, aplastaría el movimiento del día
              compare={
                horas.puntos
                  ? undefined
                  : serie.slice(desde).map((x) => (x.costoProm ? paraDibujar(x.costoProm) : null))
              }
              seriesLabel="Precio"
              compareLabel="Tu costo promedio"
              currency={s}
              zero={false}
              height={240}
              vsLabel={horas.puntos ? (prev) => `vs. ${prev.label}` : undefined}
              label={
                horas.puntos
                  ? `Precio de ${activo.ticker}, últimas 24 horas`
                  : `Precio de ${activo.ticker} y tu costo promedio`
              }
            />
          )}
        </section>
      )}

      {/* 3. Las compras que seguís teniendo */}
      {filasLotes.length > 0 && !conPlazos && (
        <section className="sec">
          <div className="sec__head">
            <h2 className="h2">Compras que seguís teniendo</h2>
            <span className="k daily-nota">Cuando vendés, salen primero las más viejas</span>
          </div>
          <Table
            caption={`Compras de ${activo.nombre} que seguís teniendo, con su resultado`}
            columns={colsLotes}
            rows={filasLotes}
          />
        </section>
      )}

      {/* 4. Las operaciones del activo */}
      <OperacionesDelActivo ops={ops} nombre={activo.nombre} moneda={moneda} editar={p.editar} />
      {conPlazos && (
        <PanelPlazo
          apertura={apPlazo}
          onCerrar={() => setApPlazo(null)}
          onAbrir={(b) => abrirPlazo(b)}
          activos={activos}
          plataforma={datos.plataformas.find((x) => x.id === platPlazo)?.nombre ?? ""}
          tenencia={tenenciaEn(platPlazo)}
          plazos={plazosPlat}
          ctx={{ hoyF, activos, tabla: tablaPl }}
        />
      )}
    </div>
  );
}

/** Las operaciones del activo. Con `memo`: no cambian con cada precio en vivo. */
const OperacionesDelActivo = memo(function OperacionesDelActivo(p: {
  ops: readonly FilaLista[];
  nombre: string;
  moneda: Currency;
  editar: (op: NonNullable<FilaLista["op"]>) => void;
}) {
  const s = sim(p.moneda);
  const filasOps: FilaO[] = p.ops.map((o) => {
    const q = o.op?.cantidad ? cantidad(o.op.cantidad) : 0n;
    const precio =
      o.op && q > 0n && o.monto && (o.op.tipo === "compra" || o.op.tipo === "venta")
        ? {
            amount: ((o.monto.amount < 0n ? -o.monto.amount : o.monto.amount) * UNO) / q,
            currency: o.monto.currency,
          }
        : null;
    return { ...o, dia: o.pagos > 1 ? o.desc : fechaCorta(o.fecha), precio };
  });
  const colsOps: TableColumn<FilaO>[] = [
    { key: "dia", label: "Fecha", lead: {} },
    { key: "tipo", label: "Operación", tag: true, width: 130 },
    { key: "cantidad", label: "Cantidad", muted: true, align: "right", width: 120, mobile: false },
    { key: "precio", label: "Precio", amount: true, width: 160, currency: s, mobile: false },
    {
      key: "monto",
      label: "Monto",
      amount: true,
      tone: "auto",
      sign: "always",
      width: 180,
      currency: s,
    },
  ];

  return (
    <section className="sec inv-ultima">
      <div className="sec__head">
        <h2 className="h2">Operaciones</h2>
        <Link to="/inversiones" className="lnk">
          Ver todas las operaciones
        </Link>
      </div>
      <Table
        caption={`Compras, ventas y cobros de ${p.nombre}`}
        columns={colsOps}
        rows={filasOps}
        onRowClick={(r) => r.op && p.editar(r.op)}
        rowClickable={(r) => !!r.op && r.op.tipo !== "comision" && r.op.tipo !== "cambio_ratio"}
        animateRows
      />
    </section>
  );
});
