import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { abs, add, type Currency, type Mes, type Money, sumarMeses } from "../../domain";
import { efectoEn, type Linea, saldoDe } from "../compartido";
import { Amount, Loading, Skeleton, Table, type TableColumn } from "../ds";
import { fechaCorta, nombreMes } from "../formato";

/** Mientras llega la cuenta: el número grande, lo de al lado y la tabla en gris. */
export function CargandoCuenta() {
  return (
    <Loading label="Cargando la cuenta">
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
        <Skeleton kind="table" rows={6} columns={["1fr", 100, 160, 180, 160, 160]} />
      </div>
    </Loading>
  );
}

/** El número grande de la cuenta: quién le debe a quién, sin signo, y hasta cuándo cuenta. */
export function SaldoGrande(p: {
  label: string;
  saldo: Money;
  sim: string;
  leyenda: ReactNode;
  /** Solo en el teléfono: en la compu está en el encabezado. Va abajo del monto, que con millones ocupa todo el ancho. */
  accion?: ReactNode;
}) {
  return (
    <div className="daily-total">
      <span className="k">{p.label}</span>
      <Amount money={abs(p.saldo)} currency={p.sim} size="xl" />
      <div className="cuentas-leyenda">
        <span className="k">{p.leyenda}</span>
        {p.accion && <span className="solo-celu">{p.accion}</span>}
      </div>
    </div>
  );
}

interface FilaTabla extends Record<string, unknown> {
  id: string;
  desc: string;
  pre: string | null;
  fecha: string;
  pago: string;
  reparto: string;
  parte: Money | null;
  saldo: Money;
  /** `null` en la fila de lo que venía del mes anterior. */
  linea: Linea | null;
}

/**
 * La tabla de la cuenta en `mes`: concepto (con la cuota), fecha, quién pagó, reparto, tu parte y cuánto mueve el
 * saldo con `ids`. Si quedó algo sin saldar de los meses anteriores va en una sola fila, así el pie da el saldo de
 * arriba. Los pagos se tocan para editarlos; los gastos se editan en Movimientos.
 */
export function TablaCuenta(p: {
  /** Las de `mes`. */
  lineas: readonly Linea[];
  /** El saldo con que cerró el mes anterior. */
  antes: Money;
  mes: Mes;
  ids: readonly string[];
  moneda: Currency;
  sim: string;
  caption: string;
  onPago: (l: Linea) => void;
}) {
  const { moneda, sim } = p;
  const filas: FilaTabla[] = p.lineas.map((l) => ({
    id: l.id,
    desc: l.desc,
    pre: l.pre,
    fecha: fechaCorta(l.fecha),
    pago: l.pago,
    reparto: l.reparto,
    parte: l.parte,
    saldo: efectoEn(l, p.ids, moneda),
    linea: l,
  }));
  if (p.antes.amount !== 0n)
    filas.push({
      id: "antes",
      desc: `Lo que venía de ${nombreMes(sumarMeses(p.mes, -1))}`,
      pre: null,
      fecha: "",
      pago: "",
      reparto: "",
      parte: null,
      saldo: p.antes,
      linea: null,
    });
  const cols: TableColumn<FilaTabla>[] = [
    { key: "desc", label: "Concepto", lead: { pre: (r) => r.pre } },
    { key: "fecha", label: "Fecha", muted: true, width: 100, mobile: false },
    { key: "pago", label: "Pagó", muted: true, width: 160, mobile: false },
    { key: "reparto", label: "Reparto", tag: true, width: 180, mobile: false },
    { key: "parte", label: "Tu parte", amount: true, width: 160, currency: sim, mobile: false },
    {
      key: "saldo",
      label: "Saldo",
      amount: true,
      tone: "auto",
      sign: "always",
      width: 160,
      currency: sim,
    },
  ];
  return (
    <>
      <Table
        caption={p.caption}
        columns={cols}
        rows={filas}
        footer={{ desc: "Saldo", saldo: add(p.antes, saldoDe(p.lineas, p.ids, moneda)) }}
        onRowClick={(r) => r.linea && p.onPago(r.linea)}
        rowClickable={(r) => !!r.linea?.pagoFila}
        animateRows
      />
      <span className="k">
        Tocá un pago para editarlo o borrarlo. Los gastos se editan en{" "}
        <Link to="/movimientos" className="lnk">
          Movimientos
        </Link>
        .
      </span>
    </>
  );
}

/** Una fila de lista con etiqueta de fecha o cuota, nombre, quién paga y el monto con signo. */
export function FilaQueViene(p: {
  pre: string;
  desc: string;
  que: string;
  monto: Money;
  sim: string;
  fuerte?: boolean;
}) {
  return (
    <div className={p.fuerte ? "daily-fila cuentas-total" : "daily-fila"}>
      {p.pre && <span className="fa-tag is-fixed">{p.pre}</span>}
      <span className="daily-fila__nombre">{p.desc}</span>
      <span className="k cuentas-que">{p.que}</span>
      <span className="daily-fila__monto">
        <Amount money={p.monto} currency={p.sim} size="sm" tone="auto" sign="always" tabular />
      </span>
    </div>
  );
}
