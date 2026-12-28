import { Link } from "@tanstack/react-router";
import { type Currency, type Mes, type Money, sum, sumarMeses, zero } from "../../domain";
import {
  alDia,
  equiparacion,
  type Linea,
  type Persona,
  type Serie,
  saldoDe,
  seriesDesde,
} from "../compartido";
import { Button, Table, type TableColumn } from "../ds";
import { nombreMes } from "../formato";
import { simbolo } from "../panel/catalogo";
import { FilaQueViene, SaldoGrande, TablaCuenta } from "./CuentaCompartida";
import "./daily.css";
import "./cuentas.css";

/** Cuántos meses muestra la tabla de próximos meses. */
const MESES_PROXIMOS = 5;

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

interface FilaMeses extends Record<string, unknown> {
  id: string;
  desc: string;
  strong?: boolean;
}

/** La cuenta con una persona hasta un mes: el saldo, cómo se equiparan las cuotas, los movimientos y lo que viene. */
export function CuentaConPersona(p: {
  persona: Persona;
  lineas: readonly Linea[];
  hastaMes: readonly Linea[];
  mes: Mes;
  hoyF: string;
  moneda: Currency;
  onPago: (l: Linea) => void;
  onSaldar: () => void;
}) {
  const { persona, lineas, hastaMes, mes, moneda } = p;
  const sim = simbolo(moneda).trim();
  const nombre = persona.nombre;
  const total = saldoDe(hastaMes, [persona.id], moneda);
  const enTabla = hastaMes.filter((l) => l.mes === mes);
  const antes = saldoDe(
    hastaMes.filter((l) => l.mes < mes),
    [persona.id],
    moneda,
  );
  const series = seriesDesde(lineas, persona.id, mes, moneda);
  const eq = equiparacion(series, mes, moneda);
  const meses = Array.from({ length: MESES_PROXIMOS }, (_, k) => sumarMeses(mes, k));
  const enProximos = series.filter((s) => meses.some((m) => s.porMes.has(m)));
  const deuda = (m: Money) =>
    m.amount === 0n ? "Quedan a mano" : m.amount > 0n ? `${nombre} te debe` : "Le debés";

  const colsMeses: TableColumn<FilaMeses>[] = [
    { key: "desc", label: "Concepto", lead: {} },
    ...meses.map((m, k) => ({
      key: m,
      label: cap(nombreMes(m)),
      amount: true,
      tone: "auto" as const,
      sign: "always" as const,
      width: 150,
      currency: sim,
      highlight: k === 0,
      mobile: k === 0,
    })),
  ];
  const filaDe = (s: Serie): FilaMeses => {
    const r: FilaMeses = {
      id: s.id,
      desc: `${s.desc}, ${s.que.startsWith("Pagás") ? "pagás vos" : `paga ${nombre}`}`,
    };
    for (const m of meses) r[m] = s.porMes.get(m) ?? null;
    return r;
  };
  const saldoDelMes: FilaMeses = { id: "saldo", desc: "Saldo del mes", strong: true };
  for (const m of meses)
    saldoDelMes[m] = sum(
      enProximos.map((s) => s.porMes.get(m) ?? zero(moneda)),
      moneda,
    );

  return (
    <div className="pagina cuentas">
      <section className="daily-arriba">
        <SaldoGrande
          label={
            total.amount === 0n
              ? `Con ${nombre} están a mano`
              : total.amount > 0n
                ? `${nombre} te debe`
                : `Le debés a ${nombre}`
          }
          saldo={total}
          sim={sim}
          leyenda={
            persona.daily_suma_a_cuenta
              ? alDia(mes, p.hoyF)
              : `${alDia(mes, p.hoyF)}. El daily compartido no suma acá.`
          }
          accion={
            <Button variant="secondary" size="lg" icon="hand-money" onClick={p.onSaldar}>
              Saldar
            </Button>
          }
        />
        <div className="daily-medios">
          <div className="sec__head daily-medios__head">
            <span className="k">Cuotas y fijos de cada uno, por mes</span>
            <Link to="/cuotas" className="lnk">
              Ver cuotas
            </Link>
          </div>
          {series.length ? (
            <>
              {series.map((s) => (
                <FilaQueViene
                  key={s.id}
                  pre=""
                  desc={s.desc}
                  que={s.que}
                  monto={s.monto}
                  sim={sim}
                />
              ))}
              {eq && (
                <FilaQueViene
                  pre=""
                  desc={
                    eq.desde === eq.hasta
                      ? `En ${nombreMes(eq.desde)}`
                      : `De ${nombreMes(eq.desde)} a ${nombreMes(eq.hasta)}, por mes`
                  }
                  que={deuda(eq.neto)}
                  monto={eq.neto}
                  sim={sim}
                  fuerte
                />
              )}
            </>
          ) : (
            <div className="daily-fila">
              <span className="daily-fila__nombre k">
                No hay cuotas ni fijos compartidos con {nombre} desde {nombreMes(mes)}.
              </span>
            </div>
          )}
        </div>
      </section>

      <section className="sec">
        <div className="sec__head">
          <h2 className="h2">Movimientos de la cuenta</h2>
          <Link to="/daily" className="lnk">
            Ver daily
          </Link>
        </div>
        {enTabla.length || antes.amount !== 0n ? (
          <TablaCuenta
            lineas={enTabla}
            antes={antes}
            mes={mes}
            ids={[persona.id]}
            moneda={moneda}
            sim={sim}
            caption={`Gastos compartidos con ${nombre} en ${nombreMes(mes)}, con tu parte y cuánto mueve el saldo`}
            onPago={p.onPago}
          />
        ) : (
          <span className="k">
            Sin movimientos en {nombreMes(mes)}.{" "}
            {persona.daily_suma_a_cuenta ? "Lo que compartas" : "Lo de crédito que compartas"} se
            carga en{" "}
            <Link to="/movimientos" className="lnk">
              Movimientos
            </Link>
            .
          </span>
        )}
      </section>

      <section className="sec cuentas-abajo">
        <div className="sec__head">
          <h2 className="h2">Próximos meses</h2>
          <span className="k daily-nota">
            Lo que ya está en cuotas y fijos. Lo que se pasan cada mes cancela el anterior.
          </span>
        </div>
        {enProximos.length ? (
          <Table
            caption={`Saldo con ${nombre} por cuotas, de ${nombreMes(mes)} a ${nombreMes(meses[meses.length - 1] ?? mes)}`}
            columns={colsMeses}
            rows={[...enProximos.map(filaDe), saldoDelMes]}
          />
        ) : (
          <span className="k">
            No hay cuotas ni fijos con {nombre} de {nombreMes(mes)} a{" "}
            {nombreMes(meses[meses.length - 1] ?? mes)}.
          </span>
        )}
      </section>
    </div>
  );
}
