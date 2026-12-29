import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { consultas } from "../../data";
import { type Currency, type Money, zero } from "../../domain";
import { type Banco, bancosAl, porMoneda, totalDeBancos } from "../bancos";
import {
  Amount,
  Button,
  EmptyState,
  Loading,
  marca,
  Skeleton,
  Table,
  type TableColumn,
} from "../ds";
import { diaReciente } from "../formato";
import { tablaDe } from "../inversiones";
import { sim } from "../inversionesUi";
import type { Cuenta } from "../panel/cuenta";
import { type AperturaCuenta, PanelCuenta } from "../panel/PanelCuenta";
import { type Apertura, PanelMovimiento } from "../panel/PanelMovimiento";
import { BANCOS, patrimonio } from "../patrimonio";
import { useCargar } from "../shell/cargar";
import { useInversiones } from "../useInversiones";
import { Encabezado } from "./Encabezado";
import { MonedaTabs } from "./MonedaTabs";
import "./bancos.css";

const SECCIONES: { moneda: Currency; nombre: string; titulo: string }[] = [
  { moneda: "ARS", nombre: "Pesos", titulo: "En pesos" },
  { moneda: "USD", nombre: "Dólares", titulo: "En dólares" },
];
const cuantas = (n: number) => (n === 1 ? "1 cuenta" : `${n} cuentas`);

interface FilaCuenta {
  id: string;
  nombre: string;
  tipo: string;
  cuando: string;
  saldo: Money | null;
  cuenta: Cuenta;
  [k: string]: unknown;
}

/** De mayor a menor; las que todavía no tienen saldo, al final. */
function porSaldo(a: Banco, b: Banco) {
  if (!a.saldo || !b.saldo) return Number(!a.saldo) - Number(!b.saldo);
  return Number(b.saldo.amount > a.saldo.amount) - Number(b.saldo.amount < a.saldo.amount);
}

let vez = 0;

/** Cuentas: lo que hay en bancos y billeteras, por moneda, con el último saldo que cargaste de cada una. */
export function Cuentas() {
  const [moneda, setMoneda] = useState<Currency>("ARS");
  const [apertura, setApertura] = useState<AperturaCuenta | null>(null);
  const [mov, setMov] = useState<Apertura | null>(null);
  const cuentas = useQuery(consultas.cuentas());
  const saldos = useQuery(consultas.saldos());
  // de Inversiones salen el MEP de cada día y el resto del patrimonio; no frenan la pantalla
  const inv = useInversiones();
  const { hoyF } = inv;

  const cambio = useMemo(() => tablaDe(inv.mercado, hoyF), [inv.mercado, hoyF]);
  const bancos = useMemo(
    () => bancosAl(cuentas.data ?? [], saldos.data ?? [], hoyF),
    [cuentas.data, saldos.data, hoyF],
  );
  const pct = useMemo(() => {
    if (!inv.datos || inv.cargando || inv.error || !cuentas.data || !saldos.data) return null;
    const d = {
      inversiones: { datos: inv.datos, mercado: inv.mercado },
      cuentas: cuentas.data,
      saldos: saldos.data,
    };
    // sin el dólar de algún día la cartera no se puede calcular: es solo la nota, la pantalla sigue
    try {
      return patrimonio(d, moneda, hoyF).partes.find((x) => x.nombre === BANCOS)?.pct ?? null;
    } catch {
      return null;
    }
  }, [inv.datos, inv.mercado, inv.cargando, inv.error, cuentas.data, saldos.data, moneda, hoyF]);

  const abrir = (cuenta: Cuenta | null) => {
    vez += 1;
    setApertura({ cuenta, vez });
  };

  const listas = [cuentas, saldos];
  const cargando = listas.some((l) => !l.data && l.isPending);
  const error = listas.some((l) => !l.data && l.isError);
  const vacio = !cargando && !error && !bancos.length;

  const conSaldo = bancos.some((b) => b.saldo);
  const hayOtra = bancos.some((b) => b.saldo && b.saldo.currency !== moneda);
  const total = totalDeBancos(bancos, moneda, hoyF, cambio);
  // sin el dólar del día, solo lo que está en la moneda, y se dice
  const propios = totalDeBancos(
    bancos.filter((b) => b.saldo?.currency === moneda),
    moneda,
    hoyF,
    null,
  );
  const otra = moneda === "ARS" ? "Los dólares" : "Los pesos";
  const nota = !conSaldo
    ? "Cargá el saldo de cada cuenta y entra en tu patrimonio."
    : !total
      ? `Falta el dólar del día: ${otra.toLowerCase()} no están sumados.`
      : [
          pct === null
            ? null
            : `${pct > 0 && pct < 1 ? "Menos del 1 %" : `El ${Math.round(pct)} %`} de tu patrimonio.`,
          hayOtra ? `${otra}, al MEP del día.` : null,
        ]
          .filter(Boolean)
          .join(" ");
  const sumas = new Map(porMoneda(bancos).map((m) => [m.currency, m]));
  const grupos = SECCIONES.map((s) => ({
    ...s,
    suma: sumas.get(s.moneda) ?? zero(s.moneda),
    bancos: bancos.filter((b) => b.cuenta.moneda === s.moneda).sort(porSaldo),
  })).filter((g) => g.bancos.length);

  const cols = (m: Currency): TableColumn<FilaCuenta>[] => [
    { key: "nombre", label: "Cuenta", lead: { brand: (r) => marca(r.nombre) } },
    { key: "tipo", label: "Tipo", tag: true, width: 140, mobile: false },
    { key: "cuando", label: "Actualizado", muted: true, width: 200, mobile: false },
    { key: "saldo", label: "Saldo", amount: true, currency: sim(m), width: 180 },
  ];

  // el flotante carga un movimiento, como en toda la app: una cuenta se agrega muy de vez en cuando
  useCargar("Cargar movimiento", () => {
    vez += 1;
    setMov({ base: { kind: "nuevo", moneda }, modo: "nuevo", titulo: "Nuevo movimiento", vez });
  });

  return (
    <>
      <Encabezado
        titulo="Cuentas"
        moneda={vacio || error ? undefined : <MonedaTabs value={moneda} onChange={setMoneda} />}
        acciones={
          vacio || error ? undefined : (
            <Button
              variant="secondary"
              icon="add-circle"
              onClick={() => abrir(null)}
              disabled={cargando}
            >
              Agregar cuenta
            </Button>
          )
        }
      />
      {error ? (
        <div className="pagina">
          <EmptyState
            size="page"
            illustration="error"
            title="No se pudieron traer tus cuentas"
            actions={[
              {
                label: "Probar de nuevo",
                icon: "refresh",
                onClick: () => {
                  for (const l of listas) if (l.isError) void l.refetch();
                },
              },
            ]}
          >
            Revisá la conexión y probá de nuevo. Los saldos que cargaste no se perdieron.
          </EmptyState>
        </div>
      ) : cargando ? (
        <Loading label="Cargando tus cuentas">
          <div className="pagina bancos">
            <section className="daily-arriba">
              <div className="daily-total">
                <span className="k">En bancos y billeteras</span>
                <Skeleton kind="amount-xl" />
                <Skeleton kind="text" width={240} />
              </div>
              <div className="daily-medios">
                <div className="sec__head daily-medios__head">
                  <span className="k">Por moneda</span>
                </div>
                <Skeleton kind="table" head={false} rows={2} columns={["1fr", 140]} />
              </div>
            </section>
            {SECCIONES.map((s) => (
              <section key={s.moneda} className="sec">
                <div className="sec__head">
                  <h2 className="h2">{s.titulo}</h2>
                </div>
                <Skeleton
                  kind="table"
                  rows={s.moneda === "ARS" ? 4 : 1}
                  columns={["1fr", 140, 200, 180]}
                />
              </section>
            ))}
          </div>
        </Loading>
      ) : vacio ? (
        <div className="pagina">
          <EmptyState
            size="page"
            illustration="cuentas"
            title="Sumá tus bancos y billeteras"
            actions={[
              {
                label: "Agregar cuenta",
                icon: "add-circle",
                variant: "primary",
                onClick: () => abrir(null),
              },
            ]}
          >
            Cargá el saldo de cada cuenta y entra en tu patrimonio. Lo actualizás cuando quieras.
          </EmptyState>
        </div>
      ) : (
        <div className="pagina bancos">
          <section className="daily-arriba">
            <div className="daily-total">
              <span className="k">En bancos y billeteras</span>
              {!total && inv.cargando ? (
                <Skeleton kind="amount-xl" />
              ) : (
                <Amount money={total ?? propios ?? zero(moneda)} currency={sim(moneda)} size="xl" />
              )}
              {!total && inv.cargando ? (
                <Skeleton kind="text" width={240} />
              ) : (
                nota && <span className="k">{nota}</span>
              )}
            </div>
            <div className="daily-medios">
              <div className="sec__head daily-medios__head">
                <span className="k">Por moneda</span>
                <Link to="/" className="lnk">
                  Ver patrimonio
                </Link>
              </div>
              {grupos.map((g) => (
                <div key={g.moneda} className="daily-fila">
                  <span className="daily-fila__nombre">{g.nombre}</span>
                  <span className="k">{cuantas(g.bancos.length)}</span>
                  <span className="daily-fila__monto">
                    <Amount money={g.suma} currency={sim(g.moneda)} size="sm" tabular />
                  </span>
                </div>
              ))}
            </div>
          </section>

          {grupos.map((g, i) => (
            <section key={g.moneda} className="sec">
              <div className="sec__head">
                <h2 className="h2">{g.titulo}</h2>
                {/* en el teléfono, cuántas son ya está arriba, en «Por moneda» */}
                <span className="k solo-compu">{cuantas(g.bancos.length)}</span>
                {i === 0 && (
                  <Button
                    variant="secondary"
                    size="sm"
                    icon="add-circle"
                    className="solo-celu"
                    onClick={() => abrir(null)}
                  >
                    Agregar cuenta
                  </Button>
                )}
              </div>
              <Table
                caption={`Cuentas ${g.titulo.toLowerCase()}, con su saldo`}
                columns={cols(g.moneda)}
                rows={g.bancos.map((b) => ({
                  id: b.cuenta.id,
                  nombre: b.cuenta.nombre,
                  tipo: b.cuenta.tipo === "banco" ? "Banco" : "Billetera",
                  cuando: b.al ? diaReciente(b.al, hoyF) : "Sin saldo",
                  saldo: b.saldo,
                  cuenta: b.cuenta,
                }))}
                footer={{ nombre: "Total", saldo: g.suma }}
                onRowClick={(r) => abrir(r.cuenta)}
                animateRows
              />
              {i === grupos.length - 1 && (
                <span className="k">
                  Tocá una cuenta para cargar su saldo de hoy o corregir uno. Cada saldo queda
                  guardado y arma la evolución de tu patrimonio.
                </span>
              )}
            </section>
          ))}
        </div>
      )}
      <PanelMovimiento apertura={mov} onCerrar={() => setMov(null)} />
      <PanelCuenta
        apertura={apertura}
        onCerrar={() => setApertura(null)}
        ctx={{ cuentas: cuentas.data ?? [], saldos: saldos.data ?? [], hoyF, cambio }}
      />
    </>
  );
}
