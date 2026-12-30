import { useNavigate } from "@tanstack/react-router";
import { memo, useMemo } from "react";
import { type Currency, cantidad, type Fecha, type Money } from "../../domain";
import { Amount, Brand, marca, Table, type TableColumn } from "../ds";
import {
  decimalesDe,
  type FilaTenencia,
  formatoCantidad,
  juntasPorActivo,
  type PorUnidad,
  TABLAS,
} from "../inversiones";
import {
  decimalesDePrecio,
  diaDe,
  marcaDeActivo,
  ochos,
  pctDosDecimales,
  sim,
  unitario,
} from "../inversionesUi";
import { useEstable } from "../useEstable";
import { Molde } from "./Molde";

interface Fila {
  id: string;
  f: FilaTenencia;
  ticker: string;
  plataforma: string;
  cantidad: number;
  precio: PorUnidad | null;
  ppc: PorUnidad | null;
  valor: Money;
  inicial: Money | null;
  rendimiento: Money | null;
  cambio: number | null;
  pct: number | null;
}

const filaDe = (f: FilaTenencia): Fila => ({
  id: f.id,
  f,
  ticker: f.activoId ? f.ticker : f.nombre,
  plataforma: f.plataforma,
  cantidad: Number(f.cantidad),
  precio: f.tabla?.precio ?? null,
  ppc: f.tabla?.ppc ?? null,
  valor: f.valor,
  inicial: f.tabla?.inicial ?? null,
  rendimiento: f.tabla?.rendimiento ?? null,
  cambio: f.tabla?.cambioPct ?? null,
  pct: f.tabla?.pct ?? null,
});

const suma = (filas: readonly Fila[], de: (f: Fila) => Money | null, moneda: Currency): Money => ({
  amount: filas.reduce((s, f) => s + (de(f)?.amount ?? 0n), 0n),
  currency: moneda,
});

/** De 100 para arriba, 2 decimales alcanzan (2.875,49 NEXO); menos, los de su clase (0,09548484 BTC). */
const cantidadDe = (f: FilaTenencia) =>
  formatoCantidad(f.cantidad, f.cantidad >= cantidad("100") ? 2 : decimalesDe(f.clase));

/** El PPC de un fondo va con 2, como en Balanz, salvo en dólares (US$ 0,006522). */
const decimalesDePpc = (r: Fila) =>
  r.f.clase === "fci" && r.ppc?.currency === "ARS" ? 2 : decimalesDePrecio(r.f.clase, r.ppc);

/** Una variación con una cifra menos que el precio (± US$ 8.888,88 para un BTC de US$ 50.000). */
const moldeDe = (precio: PorUnidad | null) => -Number(ochos((precio ? unitario(precio) : 0) / 10));

/** Con cifras parejas y la coma en su ancho natural, como en `Amount`. */
const pctParejo = (pct: string | null) => {
  const [entero, dec] = (pct ?? "").split(",");
  return (
    <>
      {entero}
      {dec && <span className="fa-sep">,</span>}
      {dec}
    </>
  );
};

/** Las columnas de la cartera de Balanz, en su orden (sin la fecha). */
function columnas(unidades: string, moneda: Currency): TableColumn<Fila>[] {
  const s = sim(moneda);
  const porUnidad = (v: PorUnidad | null, decimals: number) =>
    v && <Amount value={unitario(v)} decimals={decimals} currency={s} size="sm" tabular />;
  return [
    {
      key: "ticker",
      label: "Ticker",
      sortable: true,
      lead: { brand: (r) => marcaDeActivo(r.f), icon: () => "graph-up" },
    },
    {
      key: "cantidad",
      label: unidades,
      sortable: true,
      align: "right",
      width: 104,
      mobile: false,
      render: (_, r) => cantidadDe(r.f),
    },
    {
      key: "precio",
      label: "Precio",
      sortable: true,
      align: "right",
      width: 120,
      mobile: false,
      render: (_, r) => porUnidad(r.precio, decimalesDePrecio(r.f.clase, r.precio)),
    },
    {
      key: "ppc",
      label: "PPC",
      sortable: true,
      align: "right",
      width: 116,
      mobile: false,
      render: (_, r) => porUnidad(r.ppc, decimalesDePpc(r)),
    },
    { key: "valor", label: "V. actual", sortable: true, amount: true, width: 128, currency: s },
    {
      key: "inicial",
      label: "V. inicial",
      sortable: true,
      amount: true,
      width: 128,
      currency: s,
      mobile: false,
    },
    {
      key: "rendimiento",
      label: "Rendimiento",
      sortable: true,
      amount: true,
      tone: "auto",
      width: 136,
      currency: s,
      mobile: false,
    },
    {
      key: "cambio",
      label: "Variación (%)",
      sortable: true,
      align: "right",
      width: 168,
      mobile: false,
      render: (_, r) => {
        const cambio = r.f.tabla?.cambio;
        if (!cambio) return null;
        const decimals = r.f.clase === "fci" ? 2 : decimalesDePrecio(r.f.clase, r.precio);
        return (
          <Molde
            molde={
              <>
                <Amount
                  value={moldeDe(r.precio)}
                  decimals={decimals}
                  currency={s}
                  size="sm"
                  tabular
                />
                <span className="k">({pctParejo("− 88,88 %")})</span>
              </>
            }
          >
            <Amount
              value={unitario(cambio)}
              decimals={decimals}
              currency={s}
              size="sm"
              tone="auto"
              sign="always"
              tabular
            />
            <span className="k">({pctParejo(pctDosDecimales(r.cambio))})</span>
          </Molde>
        );
      },
    },
    {
      key: "pct",
      label: "% de R.",
      sortable: true,
      align: "right",
      width: 88,
      render: (_, r) =>
        r.pct === null ? null : (
          <Molde molde={pctParejo(`− ${ochos(Math.abs(r.pct), 2)},88 %`)}>
            {pctParejo(pctDosDecimales(r.pct))}
          </Molde>
        ),
    },
  ];
}

/** Tenencias: una tabla por tipo de activo, con las columnas de Balanz y sus totales. */
export function Tenencias(p: { filas: readonly FilaTenencia[]; moneda: Currency; hoyF: Fecha }) {
  const porTabla = useMemo(
    () =>
      TABLAS.map((t) => p.filas.filter((f) => (t.clases as readonly string[]).includes(f.clase))),
    [p.filas],
  );
  // con un precio en vivo de cripto, los CEDEARs y los fondos quedan iguales: su tabla no se vuelve a dibujar
  const estables = useEstable(porTabla);
  return TABLAS.map((t, i) => (
    <TablaDeTipo key={t.id} t={t} deTabla={estables[i] ?? []} moneda={p.moneda} hoyF={p.hoyF} />
  ));
}

const TablaDeTipo = memo(function TablaDeTipo({
  t,
  deTabla,
  moneda,
  hoyF,
}: {
  t: (typeof TABLAS)[number];
  deTabla: readonly FilaTenencia[];
  moneda: Currency;
  hoyF: Fecha;
}) {
  const navigate = useNavigate();
  // las criptos, una fila cada una: cuánto hay en cada plataforma ya está en «Dónde está»
  const cripto = t.id === "cripto";
  const filas = (cripto ? juntasPorActivo(deTabla) : deTabla).map(filaDe);
  if (!filas.length) return null;
  // en Balanz van por ticker; el efectivo, de mayor a menor (como viene)
  if (t.id !== "efectivo") filas.sort((a, b) => a.ticker.localeCompare(b.ticker, "es"));
  const plataformas = [...new Set(filas.map((f) => f.plataforma))];
  const unica = !cripto && plataformas.length === 1 ? plataformas[0] : null;
  const cols = columnas(t.unidades, moneda);
  const viejo = filas.find((f) => f.f.clase === "fci" && (f.f.tabla?.fecha ?? hoyF) < hoyF);
  return (
    <div className="inv-tabla">
      <div className="sec__head inv-tabla__head">
        <h3 className="inv-tabla__titulo">
          {t.titulo}
          {t.id !== "efectivo" && <span className="fa-tag">{filas.length}</span>}
        </h3>
        {unica && (
          <span className="k inv-tabla__plat">
            <Brand id={marca(unica) ?? undefined} name={unica} size={18} decorative />
            {unica}
          </span>
        )}
      </div>
      <Table
        caption={`${t.titulo}: cantidad, precio, valor y rendimiento`}
        columns={
          t.id === "efectivo"
            ? [
                {
                  key: "ticker",
                  label: "Moneda",
                  lead: {
                    icon: (r) =>
                      r.f.ticker === "ARS" ? "banknote-2" : ("dollar-minimalistic" as const),
                  },
                },
                ...cols.filter((c) => c.key === "valor").map((c) => ({ ...c, sortable: false })),
              ]
            : cols
        }
        rows={filas}
        holdOrder
        groupBy={unica || cripto ? undefined : (r) => r.plataforma}
        groupBrand={(k) => marca(k)}
        groupTotal="valor"
        footer={
          filas.length > 1 && t.id !== "efectivo"
            ? {
                ticker: "Total",
                valor: suma(filas, (f) => f.valor, moneda),
                inicial: suma(filas, (f) => f.inicial, moneda),
                rendimiento: suma(filas, (f) => f.rendimiento, moneda),
              }
            : undefined
        }
        onRowClick={(r) =>
          void navigate({ to: "/inversiones/$ticker", params: { ticker: r.f.ticker } })
        }
        rowClickable={(r) => !!r.f.activoId}
      />
      {viejo?.f.tabla?.fecha && (
        <span className="k">
          Valor de la cuotaparte del {diaDe(viejo.f.tabla.fecha)}: el de cada día se publica después
        </span>
      )}
    </div>
  );
});
