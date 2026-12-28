import { useMemo, useState } from "react";
import type { DatosDelGrupo, LineaDeGrupo } from "../../data";
import {
  type Currency,
  isZero,
  type Mes,
  type Money,
  partesDeMes,
  sub,
  sumarMeses,
} from "../../domain";
import { Amount, Button, Details, Sheet, Table, type TableColumn } from "../ds";
import { fechaConAnio, finDeMes, mesConAnio, nombreMes } from "../formato";
import {
  type FilaDeGrupo,
  type GrupoCon,
  historialPorMes,
  type MesDelHistorial,
  mesViejo,
  quienDebia,
  simboloDe,
} from "../grupo";
import { useTelefono } from "../useTelefono";
import { ListaDeFilas, Pagaron, ParteDeFila, SaldoDelGrupo } from "./PiezasDeGrupo";

const SOLO_MIRAR = "Viene de Splitwise: se puede ver, no cambiar";

/** El saldo con que cerró un mes. */
function Cierre({ m }: { m: Money }) {
  if (isZero(m)) return <span className="k">A mano</span>;
  return (
    <Amount
      money={m}
      currency={simboloDe(m.currency)}
      size="sm"
      tone="auto"
      sign="always"
      tabular
    />
  );
}

/** El historial de antes del grupo: con cuánto venían y un renglón por mes. Tocar un mes lo abre. */
export function Historial(p: {
  datos: DatosDelGrupo;
  g: GrupoCon;
  moneda: Currency;
  onMes: (m: Mes) => void;
}) {
  const { datos, g, moneda, onMes } = p;
  const telefono = useTelefono();
  const meses = useMemo(() => historialPorMes(datos, g, moneda), [datos, g, moneda]);
  const [ultimo] = meses;
  const primero = meses[meses.length - 1];
  if (!ultimo || !primero) return <p className="prosa">No hay nada de antes del grupo.</p>;

  const desde = `${nombreMes(primero.id)} de ${partesDeMes(primero.id).anio}`;
  const saldo = (
    <SaldoDelGrupo
      label={`${finDeMes(ultimo.id)}, ${quienDebia(ultimo.saldo, g.nombre)}`}
      saldo={ultimo.saldo}
      pie={
        telefono
          ? "Lo que llevaban en Splitwise"
          : `Lo que llevaban en Splitwise desde ${desde}. Se puede ver, no cambiar.`
      }
      telefono={telefono}
    />
  );
  if (telefono) {
    const anios = [...new Set(meses.map((m) => m.anio))];
    return (
      <>
        {saldo}
        {anios.map((anio) => (
          <section key={anio}>
            <h2 className="grupo-anio">{anio}</h2>
            <ul className="grupo-items">
              {meses
                .filter((m) => m.anio === anio)
                .map((m) => (
                  <li key={m.id}>
                    <button type="button" className="grupo-item" onClick={() => onMes(m.id)}>
                      <span className="grupo-item__desc">{m.mes}</span>
                      <Cierre m={m.saldo} />
                    </button>
                  </li>
                ))}
            </ul>
          </section>
        ))}
      </>
    );
  }
  const currency = simboloDe(moneda);
  const cols: TableColumn<MesDelHistorial>[] = [
    { key: "mes", label: "Mes", lead: {} },
    { key: "yo", label: "Pagaste", amount: true, currency, width: 180 },
    { key: "otro", label: `Pagó ${g.nombre}`, amount: true, currency, width: 180 },
    { key: "pasaron", label: "Se pasaron", amount: true, currency, width: 180 },
    {
      key: "saldo",
      label: "Saldo al cierre",
      align: "right",
      width: 200,
      render: (_, r) => <Cierre m={r.saldo} />,
    },
  ];
  return (
    <>
      {saldo}
      <section className="lado grupo-viejo">
        <h2 className="h2">Mes a mes</h2>
        <Table
          caption={`Historial con ${g.nombre}, mes a mes`}
          columns={cols}
          rows={meses}
          groupBy={(r) => r.anio}
          groupTotal={["yo", "otro"]}
          onRowClick={(r) => onMes(r.id)}
        />
      </section>
    </>
  );
}

const COLUMNAS: TableColumn<FilaDeGrupo>[] = [
  { key: "desc", label: "Concepto", lead: { pre: (r) => r.tag } },
  { key: "pago", label: "Pagó", muted: true, width: 160 },
  {
    key: "parte",
    label: "Parte",
    align: "right",
    width: 200,
    render: (_, r) => <ParteDeFila r={r} />,
  },
];

/** Un mes de antes del grupo, para mirar. Va todo junto: de esos gastos no se sabe con qué se pagaron. */
export function MesViejo(p: {
  datos: DatosDelGrupo;
  g: GrupoCon;
  mes: Mes;
  moneda: Currency;
  onMes: (m: Mes) => void;
}) {
  const { datos, g, mes, moneda } = p;
  const telefono = useTelefono();
  const [abierta, setAbierta] = useState<LineaDeGrupo | null>(null);
  const v = useMemo(() => mesViejo(datos, g, mes, moneda), [datos, g, mes, moneda]);

  if (!datos.historial.length)
    return (
      <p className="prosa">
        El grupo con {g.nombre} arranca en {nombreMes(g.desde)} de {partesDeMes(g.desde).anio}.
      </p>
    );

  function abrir(r: FilaDeGrupo) {
    if (r.linea) setAbierta(r.linea);
    else p.onMes(sumarMeses(mes, -1));
  }
  const otra = v.enOtra;
  const pagaron = <Pagaron {...v.pagaron} nombre={g.nombre} />;
  const vacio = `Sin gastos en ${nombreMes(mes)} de ${partesDeMes(mes).anio}.`;
  return (
    <>
      <SaldoDelGrupo
        label={`${finDeMes(mes)}, ${quienDebia(v.saldo, g.nombre)}`}
        saldo={v.saldo}
        pie={
          isZero(otra) ? (
            SOLO_MIRAR
          ) : (
            <>
              En {otra.currency === "USD" ? "dólares" : "pesos"}, {quienDebia(otra, g.nombre)}{" "}
              <Amount
                money={otra.amount < 0n ? { ...otra, amount: -otra.amount } : otra}
                currency={simboloDe(otra.currency)}
                size="sm"
              />
            </>
          )
        }
        telefono={telefono}
      />
      {telefono ? (
        <section>
          <div className="grupo-suma">
            <span className="k pagaron">{pagaron}</span>
          </div>
          {v.filas.length ? (
            <ListaDeFilas filas={v.filas} onFila={abrir} />
          ) : (
            <p className="grupo-vacio">{vacio}</p>
          )}
        </section>
      ) : (
        <section className="lado grupo-viejo">
          <div className="lado__cabeza">
            <h2 className="h2">{mesConAnio(mes)}</h2>
            <span className="k pagaron">{pagaron}</span>
          </div>
          {v.filas.length ? (
            <Table
              caption={`Gastos y pagos con ${g.nombre} en ${nombreMes(mes)} de ${partesDeMes(mes).anio}`}
              columns={COLUMNAS}
              rows={v.filas}
              onRowClick={abrir}
            />
          ) : (
            <p className="prosa">{vacio}</p>
          )}
        </section>
      )}
      <GastoViejo linea={abierta} g={g} onCerrar={() => setAbierta(null)} />
    </>
  );
}

/** Un gasto o un pago del historial, para mirar. */
function GastoViejo(p: { linea: LineaDeGrupo | null; g: GrupoCon; onCerrar: () => void }) {
  const { g } = p;
  // mientras se cierra sigue mostrando lo último que abrió
  const [ultima, setUltima] = useState(p.linea);
  if (p.linea && p.linea !== ultima) setUltima(p.linea);
  const h = ultima?.viejo;
  if (!ultima || !h) return null;
  const { monto, efecto } = ultima;
  const currency = simboloDe(monto.currency);
  const ver = (m: Money) => <Amount money={m} currency={currency} size="sm" />;
  const mio = h.pagado_por === g.yo;
  // lo que debe el otro es lo que mueve el saldo: si pagaste vos, es la parte de la otra persona
  const deuda = efecto.amount < 0n ? { ...efecto, amount: -efecto.amount } : efecto;
  const resto = sub(monto, deuda);
  const fecha = { label: "Fecha", value: fechaConAnio(h.fecha) };
  const movio = {
    label: "Movió el saldo",
    value: <Amount money={efecto} currency={currency} size="sm" tone="auto" sign="always" />,
  };
  return (
    <Sheet
      open={!!p.linea}
      onClose={p.onCerrar}
      width={480}
      title={h.es_pago ? (mio ? `Le pasaste a ${g.nombre}` : `${g.nombre} te pasó`) : h.descripcion}
      description={SOLO_MIRAR}
      footer={
        <Button variant="secondary" onClick={p.onCerrar}>
          Cerrar
        </Button>
      }
    >
      <Details
        items={
          h.es_pago
            ? [fecha, { label: "Monto", value: ver(monto) }, movio]
            : [
                fecha,
                { label: "Monto total", value: ver(monto) },
                { label: "Quién pagó", value: mio ? "Vos" : g.nombre },
                { label: "Tu parte", value: ver(mio ? resto : deuda) },
                { label: `Parte de ${g.nombre}`, value: ver(mio ? deuda : resto) },
                movio,
              ]
        }
      />
    </Sheet>
  );
}
