import { Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { type Currency, type Mes, mesDe, partesDeMes, sumarMeses } from "../../domain";
import {
  alDia,
  efectoEn,
  type Linea,
  lineasDe,
  mesConAnio,
  type Persona,
  quienPaga,
  saldoDe,
} from "../compartido";
import { Amount, Brand, Button, EmptyState, Tabs } from "../ds";
import { fechaCorta, hoy, nombreMes } from "../formato";
import { simbolo, useCatalogo } from "../panel/catalogo";
import { nombreDe } from "../panel/formulario";
import { type AperturaImagen, PanelImagen } from "../panel/PanelImagen";
import { type Apertura, PanelMovimiento } from "../panel/PanelMovimiento";
import { type AperturaSaldar, PanelSaldar } from "../panel/PanelSaldar";
import { useAtajo } from "../useAtajo";
import { useCompartido } from "../useCompartido";
import { CargandoCuenta, FilaQueViene, SaldoGrande, TablaCuenta } from "./CuentaCompartida";
import { Encabezado } from "./Encabezado";
import { MesNav, MonedaTabs } from "./MesNav";
import "./daily.css";
import "./cuentas.css";

let vez = 0;

/** Cuántos meses muestra la tabla: el elegido y los dos anteriores. */
const MESES_TABLA = 3;

/** Familia: el saldo corrido con Agustina y Yami, quién le debe a quién, la cuenta mes a mes y lo que viene. */
export function Familia() {
  const hoyF = hoy();
  const mesHoy = mesDe(hoyF);
  const [mes, setMes] = useState<Mes>(mesHoy);
  const [moneda, setMoneda] = useState<Currency>("ARS");
  const [saldar, setSaldar] = useState<AperturaSaldar | null>(null);
  const [imagen, setImagen] = useState<AperturaImagen | null>(null);
  const [mov, setMov] = useState<Apertura | null>(null);
  const cat = useCatalogo();
  const { datos, cargando, error, reintentar } = useCompartido();
  const familia = useMemo(() => cat.personas.filter((p) => p.cuenta === "familia"), [cat.personas]);

  function cargar() {
    vez += 1;
    setMov({
      base: { kind: "nuevo", moneda },
      modo: "nuevo",
      eyebrow: "Familia",
      titulo: "Nuevo gasto",
      icon: "add-circle",
      vez,
    });
  }
  useAtajo("n", cargar);

  // hasta el mes que viene: «Lo que se viene» sale de acá
  const lineas = useMemo(
    () =>
      datos && familia.length
        ? lineasDe(datos, familia, (id) => nombreDe(cat, id), sumarMeses(mes, 1), moneda)
        : [],
    [datos, familia, cat, mes, moneda],
  );
  const hastaMes = useMemo(() => lineas.filter((l) => l.mes <= mes), [lineas, mes]);

  function compartir() {
    vez += 1;
    const conSaldo = familia.find((p) => saldoDe(hastaMes, [p.id], moneda).amount !== 0n);
    setImagen({
      personas: familia,
      inicial: (conSaldo ?? familia[0])?.id ?? "",
      mes,
      moneda,
      lineas: hastaMes,
      vez,
    });
  }
  function abrirSaldar(persona: Persona, l?: Linea) {
    vez += 1;
    setSaldar({ persona, pago: l?.pagoFila, moneda, eyebrow: "Familia", vez });
  }

  const sinGente = !!cat.personas.length && !familia.length;

  return (
    <>
      <Encabezado
        titulo="Familia"
        acciones={
          <>
            <MesNav mes={mes} onChange={setMes} />
            <MonedaTabs value={moneda} onChange={setMoneda} />
            <Button
              variant="secondary"
              icon="share"
              onClick={compartir}
              disabled={!datos || !familia.length}
            >
              Compartir imagen
            </Button>
            <Button variant="primary" icon="add-circle" kbd="N" onClick={cargar}>
              Cargar gasto
            </Button>
          </>
        }
      />
      {error ? (
        <div className="pagina">
          <EmptyState
            size="page"
            illustration="error"
            title="No se pudo traer la cuenta con la familia"
            actions={[{ label: "Probar de nuevo", icon: "refresh", onClick: reintentar }]}
          >
            Revisá la conexión y probá de nuevo. Lo que ya cargaste no se perdió.
          </EmptyState>
        </div>
      ) : sinGente ? (
        <div className="pagina">
          <EmptyState
            size="page"
            illustration="movimiento"
            title="Todavía no hay nadie en Familia"
            actions={[
              {
                label: "Ir a Configuración",
                icon: "settings",
                variant: "primary",
                to: "/configuracion",
              },
            ]}
          >
            Sumá a tus hermanas en Configuración, en Personas, con la cuenta Familia.
          </EmptyState>
        </div>
      ) : cargando || !datos ? (
        <CargandoCuenta />
      ) : (
        <Cuenta
          familia={familia}
          lineas={lineas}
          hastaMes={hastaMes}
          mes={mes}
          hoyF={hoyF}
          moneda={moneda}
          onSaldar={(p) => abrirSaldar(p)}
          onPago={(l) => {
            const p = familia.find((x) => x.id === l.pagoFila?.persona_id);
            if (p) abrirSaldar(p, l);
          }}
        />
      )}
      <PanelSaldar apertura={saldar} onCerrar={() => setSaldar(null)} datos={datos} />
      <PanelImagen apertura={imagen} onCerrar={() => setImagen(null)} />
      <PanelMovimiento apertura={mov} onCerrar={() => setMov(null)} />
    </>
  );
}

function Cuenta(p: {
  familia: readonly Persona[];
  lineas: readonly Linea[];
  hastaMes: readonly Linea[];
  mes: Mes;
  hoyF: string;
  moneda: Currency;
  onSaldar: (p: Persona) => void;
  onPago: (l: Linea) => void;
}) {
  const { familia, lineas, hastaMes, mes, moneda } = p;
  const mesHoy = mesDe(p.hoyF);
  const sim = simbolo(moneda).trim();
  const ids = familia.map((x) => x.id);
  const [filtro, setFiltro] = useState<string>("todo");
  const total = saldoDe(hastaMes, ids, moneda);
  const desde = sumarMeses(mes, -(MESES_TABLA - 1));
  const enTabla = hastaMes.filter((l) => l.mes >= desde);
  const de = (id: string) => enTabla.filter((l) => l.efectos[id]);
  const elegido = filtro !== "todo" && familia.some((x) => x.id === filtro) ? filtro : "todo";
  const sig = sumarMeses(mes, 1);
  // de la más cercana a la más lejana
  const proximos = lineas.filter((l) => l.mes === sig && l.fuente.kind !== "pago").reverse();

  return (
    <div className="pagina cuentas">
      <section className="daily-arriba">
        <SaldoGrande
          label={
            total.amount === 0n
              ? "Con la familia están a mano"
              : total.amount > 0n
                ? "La familia te debe"
                : "Le debés a la familia"
          }
          saldo={total}
          sim={sim}
          leyenda={`${alDia(mes, p.hoyF)}, ${mes > mesHoy ? "con las cuotas y fijos que ya están" : "con lo de los meses anteriores"}`}
        />
        <div className="daily-medios">
          <div className="sec__head daily-medios__head">
            <span className="k">Con cada uno</span>
            <Link to="/gasto-del-mes" className="lnk">
              Ver gasto del mes
            </Link>
          </div>
          {familia.map((x) => {
            const s = saldoDe(hastaMes, [x.id], moneda);
            return (
              <div key={x.id} className="daily-fila">
                <span className="daily-fila__nombre cuentas-persona">
                  <Brand name={x.nombre} size={20} decorative />
                  {x.nombre}
                </span>
                <span className="k cuentas-que">
                  {s.amount === 0n ? "están a mano" : s.amount > 0n ? "te debe" : "le debés"}
                </span>
                <span className="daily-fila__monto">
                  <Amount money={s} currency={sim} size="sm" tone="auto" tabular />
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  icon="hand-money"
                  onClick={() => p.onSaldar(x)}
                  aria-label={`Saldar con ${x.nombre}`}
                >
                  Saldar
                </Button>
              </div>
            );
          })}
        </div>
      </section>

      <section className="sec">
        <div className="sec__head">
          <h2 className="h2">Movimientos de la cuenta</h2>
          <span className="k daily-nota">Tu parte también suma en Gasto del mes</span>
        </div>
        <Tabs
          items={[
            { value: "todo", label: "Todo", count: enTabla.length, icon: "list" },
            ...familia.map((x) => ({
              value: x.id,
              label: x.nombre,
              count: de(x.id).length,
              icon: "user-circle" as const,
            })),
          ]}
          value={elegido}
          onChange={setFiltro}
          variant="line"
          aria-label="Con quién"
        />
        {enTabla.length ? (
          <TablaCuenta
            lineas={elegido === "todo" ? enTabla : de(elegido)}
            ids={elegido === "todo" ? ids : [elegido]}
            moneda={moneda}
            sim={sim}
            anioHoy={partesDeMes(mesHoy).anio}
            caption="Movimientos de la cuenta con la familia por mes, con tu parte y cuánto mueve el saldo"
            onPago={p.onPago}
          />
        ) : (
          <span className="k">
            Sin movimientos de {nombreMes(desde)} a {nombreMes(mes)}. Lo que compartas se carga en{" "}
            <Link to="/movimientos" className="lnk">
              Movimientos
            </Link>
            .
          </span>
        )}
      </section>

      <section className="sec cuentas-abajo">
        <div className="sec__head">
          <h2 className="h2">Lo que se viene</h2>
          <span className="k">{mesConAnio(sig)}</span>
        </div>
        {proximos.length ? (
          <div className="daily-filas">
            {proximos.map((l) => (
              <FilaQueViene
                key={l.id}
                pre={fechaCorta(l.fecha)}
                desc={l.pre ? `${l.pre} ${l.desc}` : l.desc}
                que={quienPaga(l)}
                monto={efectoEn(l, ids, moneda)}
                sim={sim}
              />
            ))}
          </div>
        ) : (
          <span className="k">
            Todavía no hay cuotas ni fijos con la familia en {nombreMes(sig)}.
          </span>
        )}
      </section>
    </div>
  );
}
