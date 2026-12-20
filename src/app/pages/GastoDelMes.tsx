import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { type CSSProperties, useEffect, useMemo, useState } from "react";
import { consultas } from "../../data";
import {
  add,
  type Currency,
  DECIMALS,
  diasDelMes,
  type Mes,
  type Money,
  mesDe,
  neg,
  partesDeFecha,
  partesDeMes,
  sub,
  sumarMeses,
} from "../../domain";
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
  Tabs,
  type Tone,
} from "../ds";
import { hoy, MESES, nombreMes } from "../formato";
import {
  type Clase,
  type Concepto,
  gastoDelMes,
  type MesDeGasto,
  porcentaje,
  type Tipo,
} from "../gasto";
import { useCatalogo } from "../panel/catalogo";
import { diaDePago } from "../panel/formulario";
import { type AperturaCuota, PanelCuota } from "../panel/PanelCuota";
import { type AperturaFijo, PanelFijo } from "../panel/PanelFijo";
import { type Apertura, PanelMovimiento } from "../panel/PanelMovimiento";
import { useAtajo } from "../useAtajo";
import { Encabezado } from "./Encabezado";
import { MesNav, MonedaTabs } from "./MesNav";
import "./gasto.css";

type Vista = "mes" | "cinco";
type Filtro = "todo" | Tipo;

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const CLASES: [Clase, string][] = [
  ["vivir", "Vivir solo"],
  ["daily", "Daily"],
  ["cuotas", "Cuotas"],
  ["unicos", "Únicos del mes"],
  ["recurrentes", "Recurrentes"],
];
const GRISES = [
  "var(--gray-800)",
  "var(--gray-600)",
  "var(--gray-400)",
  "var(--gray-300)",
  "var(--gray-200)",
];
const DESC_DE: Record<Tipo, string | undefined> = {
  Fijos: "Se repite todos los meses",
  Cuotas: undefined,
  "Únicos del mes": undefined,
};

/** Redondea a la decena de mil más cercana («cerca de $ 3.170.000»). */
function redondo(m: Money): Money {
  const paso = 10000n * 10n ** BigInt(DECIMALS[m.currency]);
  const r = ((m.amount + (m.amount >= 0n ? paso / 2n : -paso / 2n)) / paso) * paso;
  return { ...m, amount: r };
}

/** «un 9 % más que noviembre», «igual que noviembre»; vacío si noviembre no tiene gasto. */
function contra(actual: Money, antes: Money, mesAntes: Mes): string {
  if (antes.amount === 0n) return "";
  const pct = porcentaje(sub(actual, antes), antes);
  if (pct === 0) return `, igual que ${nombreMes(mesAntes)}`;
  return `, un ${Math.abs(pct)} % ${pct > 0 ? "más" : "menos"} que ${nombreMes(mesAntes)}`;
}

let vez = 0;

/** Gasto del mes: ingresos menos tu gasto da el resto; los gastos por tipo y cómo viene el mes. Vista de 5 meses. */
export function GastoDelMes() {
  const hoyF = hoy();
  const mesHoy = mesDe(hoyF);
  // «Ver los próximos meses» (desde Recurrentes y fijos) abre la vista de 5 meses
  const [vista, setVista] = useState<Vista>(() =>
    window.location.hash === "#cinco" ? "cinco" : "mes",
  );
  const [mes, setMes] = useState<Mes>(mesHoy);
  const [moneda, setMoneda] = useState<Currency>("ARS");
  const [filtro, setFiltro] = useState<Filtro>("todo");
  const [apertura, setApertura] = useState<Apertura | null>(null);
  const [aperturaFijo, setAperturaFijo] = useState<AperturaFijo | null>(null);
  const [aperturaCuota, setAperturaCuota] = useState<AperturaCuota | null>(null);
  const navegar = useNavigate();

  // una sola lista para el mes, el gráfico de 12 meses y la vista de 5
  const desde = sumarMeses(mes, -11);
  const hasta = sumarMeses(mes, 4);
  const movs = useQuery(consultas.movimientosDeMeses(desde, hasta));
  const facturas = useQuery(consultas.facturasCobradas(`${desde}-01`, diaDePago(hasta, 31)));
  const fijos = useQuery(consultas.fijos());
  const montos = useQuery(consultas.fijoMontos());
  const planes = useQuery(consultas.planes());
  const cat = useCatalogo();

  const meses = useMemo(() => {
    const datos = {
      movimientos: movs.data ?? [],
      fijos: fijos.data ?? [],
      montos: montos.data ?? [],
      planes: planes.data ?? [],
      facturas: facturas.data ?? [],
      cat,
    };
    const out = new Map<Mes, MesDeGasto>();
    for (let k = -11; k <= 4; k++) {
      const m = sumarMeses(mes, k);
      out.set(m, gastoDelMes(datos, m, moneda));
    }
    return out;
  }, [movs.data, fijos.data, montos.data, planes.data, facturas.data, cat, mes, moneda]);

  function cargar() {
    vez += 1;
    setApertura({
      base: { kind: "nuevo", moneda },
      modo: "nuevo",
      eyebrow: "Gasto del mes",
      titulo: "Nuevo movimiento",
      icon: "add-circle",
      vez,
    });
  }
  useAtajo("n", cargar);

  function abrir(c: Concepto) {
    if (!c.abre) {
      void navegar({ to: "/daily" });
      return;
    }
    vez += 1;
    if (c.abre.kind === "fijo") {
      setAperturaFijo({ base: c.abre, vez });
      return;
    }
    if (c.abre.kind === "plan") {
      setAperturaCuota({ base: c.abre, vista: mes, vez });
      return;
    }
    setApertura({
      base: c.abre,
      modo: "editar",
      eyebrow: "Gasto del mes",
      titulo: c.desc,
      icon: c.icon ?? (c.tipo === "Cuotas" ? "calendar" : "bill-list"),
      desc: DESC_DE[c.tipo],
      vez,
    });
  }

  // los ingresos fijos (sueldo, saldo app, SAC) se tocan en el resumen y abren su panel
  const ingresosFijos = useMemo(
    () => new Map((fijos.data ?? []).filter((f) => f.tipo === "ingreso").map((f) => [f.id, f])),
    [fijos.data],
  );
  function abrirIngreso(id: string, enMes: Mes) {
    const fila = ingresosFijos.get(id);
    if (!fila) return;
    vez += 1;
    setAperturaFijo({ base: { kind: "fijo", fila, mes: enMes, montos: montos.data ?? [] }, vez });
  }

  const cargando = (!movs.data && movs.isPending) || (!fijos.data && fijos.isPending);
  const error = (!movs.data && movs.isError) || (!fijos.data && fijos.isError);
  const sim = moneda === "ARS" ? "$" : "US$";

  return (
    <>
      <Encabezado
        titulo="Gasto del mes"
        acciones={
          <>
            <Tabs
              items={[
                { value: "mes", icon: "calendar-minimalistic", label: "Mes" },
                { value: "cinco", icon: "calendar-range", label: "5 meses" },
              ]}
              value={vista}
              onChange={(v) => setVista(v as Vista)}
              variant="segmented"
              aria-label="Vista"
            />
            <MesNav
              mes={mes}
              onChange={setMes}
              etiqueta={
                vista === "cinco"
                  ? (m) => `${cap(nombreMes(m))} a ${nombreMes(sumarMeses(m, 4))}`
                  : undefined
              }
            />
            <MonedaTabs value={moneda} onChange={setMoneda} />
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
            title={`No se pudo traer el gasto de ${nombreMes(mes)}`}
            actions={[
              {
                label: "Probar de nuevo",
                icon: "refresh",
                onClick: () => {
                  void movs.refetch();
                  void fijos.refetch();
                },
              },
            ]}
          >
            Revisá la conexión y probá de nuevo. Lo que ya cargaste no se perdió.
          </EmptyState>
        </div>
      ) : cargando ? (
        <Loading label="Cargando el gasto del mes">
          <div className="pagina gasto-cargando">
            <div className="gasto-resumen">
              <div className="gasto-cargando__fila">
                <Skeleton width={70} height={14} />
                <Skeleton width={180} height={28} />
              </div>
              <Skeleton height={8} radius={2} className="gasto-cargando__barra" />
              <div className="gasto-cargando__fila">
                <Skeleton width={110} height={14} />
                <Skeleton width={180} height={28} />
                <Skeleton width={260} height={14} />
              </div>
            </div>
            <Skeleton kind="table" rows={8} columns={["1fr", 240, 180]} />
          </div>
        </Loading>
      ) : vista === "mes" ? (
        <VistaMes
          meses={meses}
          mes={mes}
          mesHoy={mesHoy}
          diaHoy={partesDeFecha(hoyF).dia}
          sim={sim}
          filtro={filtro}
          setFiltro={setFiltro}
          abrir={abrir}
          cargar={cargar}
          esFijo={(id) => ingresosFijos.has(id)}
          abrirIngreso={abrirIngreso}
        />
      ) : (
        <VistaCinco
          meses={meses}
          mes={mes}
          mesHoy={mesHoy}
          diaHoy={partesDeFecha(hoyF).dia}
          sim={sim}
          abrir={abrir}
          esFijo={(id) => ingresosFijos.has(id)}
          abrirIngreso={abrirIngreso}
        />
      )}
      <PanelMovimiento apertura={apertura} onCerrar={() => setApertura(null)} />
      <PanelFijo apertura={aperturaFijo} onCerrar={() => setAperturaFijo(null)} />
      <PanelCuota apertura={aperturaCuota} onCerrar={() => setAperturaCuota(null)} />
    </>
  );
}

interface VistaProps {
  meses: Map<Mes, MesDeGasto>;
  mes: Mes;
  mesHoy: Mes;
  diaHoy: number;
  sim: string;
  abrir: (c: Concepto) => void;
  /** Si un ingreso es un fijo (sueldo, saldo app, SAC): esos se tocan y abren su panel en `mes`. */
  esFijo: (id: string) => boolean;
  abrirIngreso: (id: string, mes: Mes) => void;
}

/** true un rato después de entrar con esta clave: hasta ahí, lo que cambia (datos que llegan) no se anima. */
function useQuietaAlEntrar(clave: string) {
  const [lista, setLista] = useState<string | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setLista(clave), 1200);
    return () => clearTimeout(t);
  }, [clave]);
  return lista === clave;
}

function VistaMes(
  p: VistaProps & {
    filtro: Filtro;
    setFiltro: (f: Filtro) => void;
    cargar: () => void;
  },
) {
  const d = p.meses.get(p.mes) as MesDeGasto;
  // la barra se corre en vivo cuando cambia el gasto, pero no mientras la pantalla carga o cambia de mes
  const animar = useQuietaAlEntrar(`${p.mes} ${p.sim}`);
  const nombre = nombreMes(p.mes);
  const { anio, mes: n } = partesDeMes(p.mes);
  const dias = diasDelMes(anio, n);
  const enCurso = p.mes === p.mesHoy;
  const futuro = p.mes > p.mesHoy;
  const mesAntes = sumarMeses(p.mes, -1);
  const antes = p.meses.get(mesAntes);
  const gastado = neg(d.gasto);

  if (!d.conceptos.length && d.totalIngresos.amount === 0n)
    return (
      <div className="pagina">
        <EmptyState
          size="page"
          illustration="movimiento"
          title={`Todavía no hay gastos en ${nombre}`}
          actions={[
            {
              label: "Cargar movimiento",
              icon: "add-circle",
              variant: "primary",
              onClick: p.cargar,
            },
          ]}
        >
          Lo que cargues, tus fijos y las cuotas de ese mes aparecen acá.
        </EmptyState>
      </div>
    );

  // proyección: el daily al ritmo de hoy hasta fin de mes
  const proyectado = enCurso
    ? add(sub(gastado, d.daily), {
        ...d.daily,
        amount: (d.daily.amount * BigInt(dias)) / BigInt(p.diaHoy),
      })
    : gastado;
  const cuenta = (() => {
    const vs = antes ? contra(proyectado, neg(antes.gasto), mesAntes) : "";
    if (enCurso)
      return (
        <>
          Si el daily sigue a este ritmo, cerrás cerca de{" "}
          <Amount
            money={redondo(proyectado)}
            currency={p.sim}
            decimals={0}
            size="sm"
            className="gasto-fuerte"
          />
          {vs}.
        </>
      );
    if (futuro)
      return (
        <>Por ahora, lo comprometido: fijos, cuotas y únicos. El daily se suma a medida que pasa.</>
      );
    return (
      <>
        {cap(nombre)} cerró en{" "}
        <Amount money={gastado} currency={p.sim} decimals={0} size="sm" className="gasto-fuerte" />
        {vs}.
      </>
    );
  })();

  const clases = CLASES.map(([c, label]) => ({ c, label, monto: d.porClase[c] }))
    .filter((x) => x.monto.amount > 0n)
    .sort(
      (a, b) =>
        Number(b.monto.amount - a.monto.amount > 0n) - Number(b.monto.amount - a.monto.amount < 0n),
    );

  const ahorro = d.totalIngresos.amount > 0n ? porcentaje(d.resto, d.totalIngresos) : null;
  // la barra mide lo que entró (o el gasto, si fue más): gasto en rojo, resto en verde
  const barra = (() => {
    const ing = Number(d.totalIngresos.amount);
    const gas = Number(gastado.amount);
    const escala = Math.max(ing, gas, 1);
    const resto = Math.max(ing - gas, 0) / escala;
    return {
      gasto: Math.round((gas / escala) * 1000),
      resto: Math.round(resto * 1000),
      // si gastaste más de lo que entró, una marca donde termina lo que entró
      tope: gas > ing && ing > 0 ? ing / escala : null,
      // con poco resto (menos de un quinto) la cifra no entra en su tramo: va contra el final de la barra
      alFinal: resto < 0.2,
      columnas:
        resto < 0.2 ? "minmax(0, 1fr) auto" : `${(1 - resto).toFixed(4)}fr ${resto.toFixed(4)}fr`,
    };
  })();
  const filas = d.conceptos.filter((c) => p.filtro === "todo" || c.tipo === p.filtro);
  const cuantos = (t: Tipo) => d.conceptos.filter((c) => c.tipo === t).length;
  const cols: TableColumn<Concepto>[] = [
    {
      key: "desc",
      label: "Concepto",
      lead: { icon: (r) => r.icon ?? null, pre: (r) => r.pre ?? null },
    },
    {
      key: "medio",
      label: "Medio",
      muted: true,
      width: 240,
      mobile: false,
      brand: (r) => (r.medio.startsWith("Paga ") ? null : marca(r.medio)),
    },
    { key: "parte", label: "Tu parte", amount: true, width: 180, currency: p.sim },
  ];
  const barras = Array.from({ length: 12 }, (_, i) => {
    const m = sumarMeses(p.mes, i - 11);
    const g = neg((p.meses.get(m) as MesDeGasto).gasto);
    const { anio: a, mes: mm } = partesDeMes(m);
    const corto = (MESES[mm - 1] ?? "").slice(0, 3);
    return {
      label: corto,
      value: Number(g.amount) / 10 ** DECIMALS[g.currency],
      money: g,
      title: m === p.mesHoy ? `${corto} ${a}, hasta hoy` : `${corto} ${a}`,
    };
  });

  return (
    <div className="pagina gasto">
      {/* Ingresos arriba; la barra mide lo que entró y se parte en gasto y resto, y cada cifra arranca
          donde arranca su tramo. Al cargar o borrar un gasto, tramos y cifras se corren (gasto.css). */}
      <section
        className={animar ? "gasto-resumen is-animada" : "gasto-resumen"}
        aria-label={`Resumen de ${nombre}`}
      >
        <div className="gasto-ing">
          <span className="k">Ingresos</span>
          <Amount money={d.totalIngresos} currency={p.sim} size="md" />
          {d.ingresos.length > 1 ? (
            <>
              <span className="gasto-ing__sep" aria-hidden="true" />
              {d.ingresos.map((i) =>
                p.esFijo(i.id) ? (
                  <button
                    key={i.id}
                    type="button"
                    className="gasto-ing__parte is-tocable"
                    onClick={() => p.abrirIngreso(i.id, p.mes)}
                  >
                    <span className="k">{i.desc}</span>
                    <Amount money={i.monto} currency={p.sim} size="sm" />
                  </button>
                ) : (
                  <div key={i.id} className="gasto-ing__parte">
                    <span className="k">{i.desc}</span>
                    <Amount money={i.monto} currency={p.sim} size="sm" />
                  </div>
                ),
              )}
            </>
          ) : d.ingresos[0] && p.esFijo(d.ingresos[0].id) ? (
            <button
              type="button"
              className="gasto-nota gasto-ing__uno is-tocable"
              onClick={() => d.ingresos[0] && p.abrirIngreso(d.ingresos[0].id, p.mes)}
            >
              {d.ingresos[0].desc}
            </button>
          ) : d.ingresos.length === 1 ? (
            <span className="gasto-nota gasto-ing__uno">{d.ingresos[0]?.desc}</span>
          ) : null}
        </div>
        <div className="gasto-barra-mes" aria-hidden="true">
          <span className="is-gasto" style={{ flexGrow: barra.gasto }} />
          <span className="is-resto" style={{ flexGrow: barra.resto }} />
          {barra.tope !== null && (
            <span className="gasto-barra-mes__tope" style={{ left: `${barra.tope * 100}%` }} />
          )}
        </div>
        <div
          className={barra.alFinal ? "gasto-pie is-al-final" : "gasto-pie"}
          style={{ "--gasto-pie-cols": barra.columnas } as CSSProperties}
        >
          <span className="k">Gasto, tu parte</span>
          <Amount money={d.gasto} currency={p.sim} size="md" tone="down" />
          <span className="gasto-nota">
            {enCurso
              ? `Al día ${p.diaHoy} de ${dias}`
              : futuro
                ? "Lo comprometido hasta hoy"
                : "Mes cerrado"}
            . De lo compartido, solo lo tuyo.
          </span>
          <span className="k gasto-pie__resto">Resto</span>
          <span className="gasto-pie__resto">
            <Amount money={d.resto} currency={p.sim} size="md" tone="auto" />
          </span>
          <span className="gasto-nota gasto-nota--2 gasto-pie__resto">
            {ahorro === null
              ? "Este mes no entró nada"
              : ahorro >= 0
                ? `Ahorrás el ${ahorro} % de lo que entró`
                : `Gastás un ${-ahorro} % más de lo que entró`}
          </span>
        </div>
      </section>

      <section className="gasto-conceptos">
        <h2 className="h2">Gastos de {nombre}</h2>
        <Tabs
          items={[
            { value: "todo", icon: "list", label: "Todo" },
            { value: "Fijos", icon: "refresh", label: "Fijos", count: cuantos("Fijos") },
            { value: "Cuotas", icon: "calendar", label: "Cuotas", count: cuantos("Cuotas") },
            {
              value: "Únicos del mes",
              icon: "bill-list",
              label: "Únicos del mes",
              count: cuantos("Únicos del mes"),
            },
          ]}
          value={p.filtro}
          onChange={(v) => p.setFiltro(v as Filtro)}
          variant="line"
          aria-label="Tipo de gasto"
          className="gasto-filtros"
        />
        {filas.length ? (
          <Table
            caption={`Gastos de ${nombre} por tipo`}
            columns={cols}
            rows={filas}
            groupBy={(r) => r.tipo}
            groupTotal="parte"
            groupTone={() => "down"}
            onRowClick={p.abrir}
          />
        ) : (
          <p className="k gasto-nada">
            {p.filtro === "todo"
              ? `No hay gastos en ${nombre}.`
              : `No hay ${p.filtro.toLowerCase()} en ${nombre}.`}{" "}
            <button type="button" className="lnk" onClick={p.cargar}>
              Cargar gasto
            </button>
          </p>
        )}
      </section>

      <section className="gasto-datos">
        <div className="gasto-como">
          <h2 className="h2">Cómo viene el mes</h2>
          <p className="gasto-texto">{cuenta}</p>
          {clases.length > 0 && (
            <>
              <div className="gasto-barra">
                {clases.map((x, i) => (
                  <span
                    key={x.c}
                    style={{ flex: `${porcentaje(x.monto, gastado)} 1 0`, background: GRISES[i] }}
                  />
                ))}
              </div>
              <div className="gasto-leyenda">
                {clases.map((x, i) => (
                  <div key={x.c} className="gasto-leyenda__item">
                    <span className="gasto-leyenda__nombre">
                      <span className="gasto-leyenda__sw" style={{ background: GRISES[i] }} />
                      {x.label}
                    </span>
                    <Amount
                      money={neg(x.monto)}
                      currency={p.sim}
                      decimals={0}
                      size="sm"
                      className="gasto-fuerte"
                    />
                    <span className="gasto-leyenda__pct">{porcentaje(x.monto, gastado)} %</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
        <div className="gasto-anio">
          <div className="gasto-anio__head">
            <span className="k">Gasto de los últimos 12 meses</span>
            {antes && (
              <span className="k">
                {nombreMes(mesAntes)} cerró en{" "}
                <Amount money={neg(antes.gasto)} currency={p.sim} decimals={0} size="sm" />
              </span>
            )}
          </div>
          <BarChart
            data={barras}
            height={220}
            highlight={11}
            currency={p.sim}
            label={`Gasto por mes, de ${nombreMes(sumarMeses(p.mes, -11))} a ${nombre}`}
          />
        </div>
      </section>
    </div>
  );
}

/** Una fila de la vista de 5 meses: un concepto (o ingreso, o el total) con su importe en cada mes. */
type FilaCinco = Record<string, unknown> & {
  id: string;
  grupo: string;
  desc: string;
  icon?: Concepto["icon"];
  pre?: string;
  strong?: boolean;
  tone?: Tone;
  concepto?: Concepto;
  /** Un ingreso fijo y el primer mes de los cinco en que suma: ahí abre su panel. */
  ingreso?: { id: string; mes: Mes };
};

function VistaCinco(p: VistaProps) {
  const ks = [0, 1, 2, 3, 4].map((i) => sumarMeses(p.mes, i));
  const ds = ks.map((m) => p.meses.get(m) as MesDeGasto);
  const clave = (i: number) => `m${i}`;

  const ingresos = new Map<string, FilaCinco>();
  const conceptos = new Map<string, FilaCinco>();
  ds.forEach((d, i) => {
    for (const ing of d.ingresos) {
      const f = ingresos.get(ing.id) ?? {
        id: `i-${ing.id}`,
        grupo: "Ingresos",
        desc: ing.desc,
        ingreso: p.esFijo(ing.id) ? { id: ing.id, mes: ks[i] as Mes } : undefined,
      };
      f[clave(i)] = ing.monto;
      ingresos.set(ing.id, f);
    }
    for (const c of d.conceptos) {
      const f = conceptos.get(c.id) ?? {
        id: c.id,
        grupo: c.tipo,
        desc: c.desc,
        icon: c.icon,
        pre: c.pre,
        concepto: c,
      };
      f[clave(i)] = c.parte;
      conceptos.set(c.id, f);
    }
  });
  const orden: Record<string, number> = { Fijos: 0, Cuotas: 1, "Únicos del mes": 2 };
  const gastos = [...conceptos.values()].sort(
    (a, b) => (orden[a.grupo] ?? 0) - (orden[b.grupo] ?? 0),
  );
  const total = (desc: string, tone: Tone, de: (d: MesDeGasto) => Money): FilaCinco => {
    const f: FilaCinco = { id: desc, grupo: "", desc, strong: true, tone };
    ds.forEach((d, i) => {
      f[clave(i)] = de(d);
    });
    return f;
  };
  const filas: FilaCinco[] = [
    ...ingresos.values(),
    total("Gasto", "down", (d) => d.gasto),
    total("Resto", "auto", (d) => d.resto),
    ...gastos,
  ];
  const cols: TableColumn<FilaCinco>[] = [
    {
      key: "desc",
      label: "Concepto",
      sticky: true,
      lead: { icon: (r) => r.icon ?? null, pre: (r) => r.pre ?? null },
    },
    ...ks.map((m, i) => ({
      key: clave(i),
      label: cap(nombreMes(m)),
      amount: true,
      width: 150,
      currency: p.sim,
      highlight: m === p.mesHoy,
    })),
  ];

  const i0 = ks.indexOf(p.mesHoy);
  const { anio, mes: n } = partesDeMes(p.mesHoy);
  const nota =
    i0 >= 0
      ? `${cap(nombreMes(p.mesHoy))} va hasta hoy, día ${p.diaHoy} de ${diasDelMes(anio, n)}.${
          i0 < 4
            ? ` De ${nombreMes(sumarMeses(p.mesHoy, 1))} en adelante, los fijos repiten el último monto y las cuotas y los únicos son lo que ya está comprometido; el daily se suma a medida que pasa.`
            : ""
        }`
      : ks[0] && ks[0] > p.mesHoy
        ? "Los fijos repiten el último monto y las cuotas y los únicos son lo que ya está comprometido; el daily se suma a medida que pasa."
        : "Meses cerrados: lo que sumó cada uno.";

  return (
    <div className="pagina gasto-cinco">
      <div className="k">{nota}</div>
      <Table
        caption={`Ingresos, gasto y resto de ${nombreMes(ks[0] ?? p.mes)} a ${nombreMes(ks[4] ?? p.mes)}, con el detalle por concepto`}
        columns={cols}
        rows={filas}
        groupBy={(r) => r.grupo}
        groupTotal={ks.map((_, i) => clave(i))}
        groupTone={(g) => (g === "Ingresos" ? "neutral" : "down")}
        onRowClick={(r) =>
          r.concepto
            ? p.abrir(r.concepto)
            : r.ingreso && p.abrirIngreso(r.ingreso.id, r.ingreso.mes)
        }
        rowClickable={(r) => !!r.concepto || !!r.ingreso}
      />
    </div>
  );
}
