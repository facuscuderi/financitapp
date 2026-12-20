import { Link } from "@tanstack/react-router";
import { Amount, LineChart, Notice, Skeleton } from "../ds";
import { MESES } from "../formato";
import { paraDibujar, sim, unDecimal } from "../inversionesUi";
import type { DatosPatrimonio } from "../usePatrimonio";
import { LineaDePrecios } from "./LineaDePrecios";

export function PatrimonioCargando() {
  return (
    <div className="dash-patrimonio">
      <span className="k">Patrimonio total</span>
      <Skeleton kind="amount-xl" />
      <Skeleton kind="text" width={220} />
    </div>
  );
}

/** Patrimonio total: el único número grande de la pantalla, con lo que cambió en el mes. */
export function Patrimonio({ p, mes }: { p: DatosPatrimonio; mes: number }) {
  if (p.cargando) return <PatrimonioCargando />;
  if (p.error || !p.total)
    return (
      <div className="dash-patrimonio">
        <span className="k">Patrimonio total</span>
        <Notice action={{ label: "Probar de nuevo", onClick: p.reintentar }}>
          No cargó lo invertido o los saldos.
        </Notice>
      </div>
    );
  const s = sim(p.total.currency);
  if (p.vacio)
    return (
      <div className="dash-patrimonio">
        <span className="k">Patrimonio total</span>
        <Amount money={p.total} currency={s} size="xl" />
        <span className="k">
          Sumá tus inversiones y el saldo de tus{" "}
          <Link to="/cuentas" className="lnk">
            bancos y billeteras
          </Link>
          .
        </span>
      </div>
    );
  const sube = (p.delMes?.amount ?? 0n) >= 0n;
  return (
    <div className="dash-patrimonio">
      <span className="k">Patrimonio total</span>
      <Amount money={p.total} currency={s} size="xl" />
      {p.delMes && p.delMesPct !== null && p.delMes.amount !== 0n && (
        <span className="k dash-delta">
          <Amount
            money={p.delMes}
            currency={s}
            size="sm"
            tone={sube ? "up" : "down"}
            sign="always"
          />
          en {MESES[mes - 1]}, un {unDecimal(p.delMesPct)} % {sube ? "más" : "menos"}
        </span>
      )}
      {!p.precios.ok && <LineaDePrecios estado={p.precios} reintentar={p.reintentarPrecios} />}
    </div>
  );
}

/** Evolución del patrimonio, con dónde está la plata como leyenda. */
export function EvolucionPatrimonio({ p }: { p: DatosPatrimonio }) {
  if (p.cargando)
    return (
      <section className="sec">
        <div className="sec__head">
          <h2 className="h2">Evolución del patrimonio</h2>
        </div>
        <Skeleton kind="chart" height={240} />
      </section>
    );
  const e = p.evolucion;
  if (!e || !p.total || p.vacio || p.error) return null;
  const moneda = p.total.currency;
  const s = sim(moneda);
  const anio = e.puntos[0]?.fecha.slice(0, 4) ?? "";
  const hayAnterior = e.anterior.some((v) => v !== null);
  const dibujo = (amount: bigint) => paraDibujar({ amount, currency: moneda });
  return (
    <section className="sec">
      <div className="sec__head">
        <h2 className="h2">Evolución del patrimonio</h2>
        <span className="k">
          {hayAnterior ? `Cierre de cada mes, contra ${Number(anio) - 1}` : "Cierre de cada mes"}
        </span>
      </div>
      <LineChart
        data={e.puntos.map((pt, i) => {
          const amount = e.serie[i] ?? 0n;
          return {
            label: pt.label,
            title: pt.title,
            value: dibujo(amount),
            money: { amount, currency: moneda },
          };
        })}
        compare={hayAnterior ? e.anterior.map((v) => (v === null ? null : dibujo(v))) : undefined}
        seriesLabel={anio}
        compareLabel={String(Number(anio) - 1)}
        currency={s}
        height={240}
        label="Patrimonio por mes"
      />
      <div className="dash-partes">
        {p.partes.map((parte) => (
          <div key={parte.nombre} className="dash-parte">
            <span className="dash-parte__head">
              <span className="k">{parte.nombre}</span>
              {parte.pct !== null && <span className="k">{Math.round(parte.pct)} %</span>}
            </span>
            <Amount money={parte.valor} currency={s} size="sm" />
          </div>
        ))}
      </div>
    </section>
  );
}
