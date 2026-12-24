import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import type { Cambio } from "../../data";
import { aTexto, consultas, miParteDe } from "../../data";
import { type Currency, mesDe, neg } from "../../domain";
import { enVista } from "../cambio";
import {
  Amount,
  AmountInput,
  Button,
  CheckTile,
  DatePicker,
  Details,
  Section,
  Select,
  Sheet,
  SuggestField,
  Tabs,
  TextField,
} from "../ds";
import { hoy } from "../formato";
import { useCambio } from "../useCambio";
import { useCambios } from "../useCambios";
import { MONEDAS, opcionDeMedio, simbolo, useCatalogo } from "./catalogo";
import {
  aFecha,
  type Base,
  type Calculo,
  CUENTAS,
  calcular,
  cambiosDe,
  cambiosDeBorrar,
  DAILY,
  type Form,
  formDe,
  guardadoDe,
  type Linea,
  medioDelDaily,
  monedaDe,
  nombreDe,
  opcionesDeCuotas,
  puedeConModo,
  VOS,
} from "./formulario";
import { NuevoEnCatalogo } from "./NuevoEnCatalogo";
import { QuienPago } from "./QuienPago";
import { nombresUsados, sugerir } from "./sugerencias";
import "./panel.css";

/** Qué abre el panel y cómo se presenta. `vez` cambia en cada apertura: el formulario arranca de cero. */
export interface Apertura {
  base: Base;
  modo: "nuevo" | "editar" | "confirmar";
  titulo: string;
  desc?: string;
  vez: number;
  /**
   * Desde Daily: lo que pagás en el momento con tu saldo. Sin cuotas, recurrente ni crédito, y una carga nueva
   * arranca con el saldo del banco y MODO.
   */
  daily?: boolean;
}

interface Props {
  apertura: Apertura | null;
  onCerrar: () => void;
  /** Confirmar desde Confirmaciones: la pantalla hace el gesto de la fila y guarda. Sin esto, guarda el panel. */
  onConfirmar?: (cambios: Cambio[], c: Calculo, f: Form) => void;
}

/** Panel de carga y edición: el mismo para cargar, editar y confirmar. */
export function PanelMovimiento(p: Props) {
  // mientras se cierra sigue mostrando lo último que abrió
  const [ultima, setUltima] = useState(p.apertura);
  if (p.apertura && p.apertura !== ultima) setUltima(p.apertura);
  if (!ultima) return null;
  return <Formulario key={ultima.vez} {...p} a={ultima} abierto={!!p.apertura} />;
}

function Formulario(p: Props & { a: Apertura; abierto: boolean }) {
  const { a } = p;
  const cat = useCatalogo();
  const { cambio } = useCambio(mesDe(hoy()), "ARS");
  const guardar = useCambios();
  const [moneda, setMoneda] = useState<Currency>(() => monedaDe(a.base));
  const guardado = guardadoDe(a.base);
  // una fila sin medio (vino de la planilla) sigue sin medio hasta que elijas uno
  const [f, setF] = useState<Form>(() => ({
    ...formDe(a.base, cat),
    ...(guardado?.sinMedio ? { medio: null } : {}),
    // el medio sale del catálogo, que puede llegar después
    ...(a.daily && a.modo === "nuevo" ? { medio: null, conModo: true } : {}),
  }));
  // en Daily se repiten los mismos lugares: el Concepto sugiere los que ya cargaste
  const usados = useQuery({ ...consultas.ultimosDelDaily(), enabled: !!a.daily });
  const nombres = useMemo(
    () => (a.daily ? nombresUsados(usados.data ?? [], hoy()) : []),
    [a.daily, usados.data],
  );
  const [intentado, setIntentado] = useState(false);
  // mientras no toques la fecha, el medio, quién pagó, el tipo ni cada cuánto, se respeta lo guardado
  const [tocado, setTocado] = useState(false);
  const marcar = (x: Partial<Form>) => {
    if ("fecha" in x || "medio" in x || "quien" in x || "frec" in x || "tipo" in x) setTocado(true);
  };
  const set = (x: Partial<Form>) => {
    marcar(x);
    setF((s) => ({ ...s, ...x }));
  };

  const activos = cat.medios.filter((m) => !m.borrado_at || m.id === f.medio);
  const paraPagar = a.daily
    ? activos.filter((m) => DAILY.has(m.tipo) || m.id === f.medio)
    : activos;
  const cuentas = activos.filter((m) => CUENTAS.has(m.tipo) || m.id === f.medio);
  // sin elegir (o si el catálogo llegó después de abrir), el primero de la lista; en Daily, el saldo del banco
  const primero = a.daily ? medioDelDaily(activos) : f.tipo === "ingreso" ? cuentas[0] : activos[0];
  const sinMedio = !!guardado?.sinMedio && !f.medio && !tocado;
  const form: Form = {
    ...f,
    medio: sinMedio ? null : (f.medio ?? primero?.id ?? null),
  };
  // lo que ya era del daily sigue ahí aunque lo pases a efectivo
  const enDaily = a.daily || guardado?.esDaily;
  const c = calcular(form, cat, moneda, tocado ? undefined : guardado, enDaily);
  // lo que está en dólares, cuánto es en pesos el día que se paga (o al dólar de hoy, si todavía falta)
  const pesos =
    moneda === "USD" && c.total
      ? enVista(
          c.total,
          "ARS",
          { medio_id: form.medio, pagado_por: c.pagadoPor },
          c.mes,
          aFecha(form.fecha),
          cat,
          cambio,
        )
      : null;
  const enPesos =
    pesos &&
    miParteDe(
      {
        pagado_por: c.pagadoPor,
        ...c.reparto,
        solo_mio: c.soloMio && aTexto(c.soloMio),
        monto: c.total ? aTexto(c.total) : undefined,
        moneda,
      },
      pesos,
    );
  const resumen: Linea[] =
    enPesos && enPesos.amount !== 0n
      ? [...c.resumen, { label: "En pesos", value: form.tipo === "gasto" ? neg(enPesos) : enPesos }]
      : c.resumen;
  const err = intentado ? c.errores : {};
  const gasto = form.tipo === "gasto";
  const nombre = form.nombre.trim() || a.titulo;

  function guardarTodo() {
    if (Object.keys(c.errores).length) {
      setIntentado(true);
      return;
    }
    const cambios = cambiosDe(form, c, a.base);
    if (a.modo === "confirmar" && p.onConfirmar) p.onConfirmar(cambios, c, form);
    else
      guardar(cambios, {
        aviso: `${a.modo === "nuevo" ? "Cargaste" : "Guardaste"} ${form.nombre.trim()}`,
      });
    p.onCerrar();
  }

  function borrarTodo() {
    guardar(cambiosDeBorrar(a.base), { aviso: `Borraste ${nombre}` });
    p.onCerrar();
  }

  // sumar un medio sin salir de la carga (se edita y borra en Configuración)
  const [nuevoMedio, setNuevoMedio] = useState(false);
  const mensual = form.frec === "mensual";
  const conModo = puedeConModo(c);

  const valor = ({ value: v, sinSigno }: Linea) => {
    if (typeof v === "string") return v;
    const cero = sinSigno || v.amount === 0n;
    return (
      <Amount
        money={v}
        currency={simbolo(v.currency).trim()}
        size="sm"
        sign={cero ? "auto" : "always"}
        tone={cero ? "neutral" : "auto"}
      />
    );
  };

  return (
    <>
      <Sheet
        open={p.abierto}
        onClose={p.onCerrar}
        title={a.titulo}
        description={a.desc}
        width={480}
        footer={
          <>
            <Button variant="ghost" onClick={p.onCerrar}>
              Cancelar
            </Button>
            <Button variant="primary" onClick={guardarTodo}>
              {a.modo === "confirmar" ? "Confirmar" : "Guardar"}
            </Button>
          </>
        }
        footerStart={
          a.modo === "editar" ? (
            <Button variant="ghost" destructive icon="trash-bin-minimalistic" onClick={borrarTodo}>
              Borrar
            </Button>
          ) : undefined
        }
      >
        {a.modo === "nuevo" && (
          <Tabs
            items={[
              { value: "gasto", icon: "arrow-right-up", label: "Gasto" },
              { value: "ingreso", icon: "arrow-left-down", label: "Ingreso" },
            ]}
            value={form.tipo}
            onChange={(v) => {
              setTocado(true);
              setF((s) => ({
                ...s,
                tipo: v as Form["tipo"],
                medio: null,
                // un ingreso no va en cuotas
                ...(v === "ingreso" && s.frec === "cuotas" ? { frec: "una", cuotas: 1 } : {}),
              }));
            }}
            aria-label="Qué cargás"
          />
        )}
        <div className="panel-form">
          <SuggestField
            label="Concepto"
            value={f.nombre}
            onChange={(v) => set({ nombre: v })}
            suggestions={gasto ? sugerir(nombres, f.nombre) : []}
            placeholder={gasto ? "Ej. Verdulería Don Tito" : "Ej. Sueldo"}
            error={err.nombre}
          />
          <div className={a.daily ? undefined : "panel-f2"}>
            <AmountInput
              label={gasto ? "Monto total" : "Monto"}
              size="md"
              currency={simbolo(moneda).trim()}
              defaultValue={f.monto ?? undefined}
              onChange={(v) => set({ monto: v })}
              placeholder="0"
              error={err.monto}
            />
            {/* el daily sale de tu saldo en pesos */}
            {!a.daily && (
              <Select
                label="Moneda"
                options={MONEDAS}
                value={moneda}
                onChange={(v) => setMoneda(v as Currency)}
              />
            )}
          </div>
          {gasto && !a.daily && (
            <Select
              label="Cuotas"
              options={opcionesDeCuotas(c.total, simbolo(moneda).trim(), true)}
              // un gasto recurrente no va en cuotas: el campo queda en su lugar, apagado
              value={mensual ? "" : String(c.cuotas)}
              placeholder="Todos los meses"
              disabled={mensual}
              showHint
              onChange={(v) =>
                set(v === "1" ? { frec: "una", cuotas: 1 } : { frec: "cuotas", cuotas: Number(v) })
              }
            />
          )}
          {!a.daily && (
            <CheckTile
              icon="refresh"
              label="Recurrente"
              checked={mensual}
              // al sacarlo vuelven las cuotas que habías elegido
              onChange={(on) => set({ frec: on ? "mensual" : form.cuotas > 1 ? "cuotas" : "una" })}
            />
          )}
          {gasto ? (
            <Select
              label="Con qué pagaste"
              options={paraPagar.map(opcionDeMedio)}
              // si pagó otra persona no hay medio tuyo: el campo queda en su lugar, apagado
              value={form.quien === VOS ? (form.medio ?? undefined) : ""}
              placeholder={form.quien === VOS ? undefined : `Pagó ${nombreDe(cat, form.quien)}`}
              disabled={form.quien !== VOS}
              onChange={(v) => set({ medio: v })}
              error={err.medio}
              action={
                a.daily
                  ? undefined
                  : {
                      label: "Agregar medio de pago",
                      icon: "add-circle",
                      onClick: () => setNuevoMedio(true),
                    }
              }
            />
          ) : (
            <Select
              label="Dónde entró"
              options={cuentas.map(opcionDeMedio)}
              value={form.medio ?? undefined}
              onChange={(v) => set({ medio: v })}
              error={err.medio}
            />
          )}
          {gasto && (
            <CheckTile
              brand="modo"
              label="Con MODO"
              checked={conModo && form.conModo}
              disabled={!conModo}
              onChange={(on) => set({ conModo: on })}
            />
          )}
          <DatePicker label="Fecha" time value={form.fecha} onChange={(d) => set({ fecha: d })} />
          {gasto && <QuienPago valor={form} cat={cat} onChange={set} />}
          {/* lo que no se divide: en lo del daily, o si ya lo tenía cargado */}
          {gasto &&
            form.frec === "una" &&
            (c.reparto.reparto === "mitad" || c.reparto.reparto === "varios") &&
            (a.daily || c.esDaily || f.soloMio != null) && (
              <AmountInput
                label="Solo mío"
                size="md"
                currency={simbolo(moneda).trim()}
                defaultValue={f.soloMio ?? undefined}
                onChange={(v) => set({ soloMio: v })}
                placeholder="0"
                error={err.soloMio}
              />
            )}
        </div>
        <Section title="Así queda">
          <Details items={resumen.map((l) => ({ label: l.label, value: valor(l) }))} />
        </Section>
        {/* los fijos no llevan nota */}
        {form.frec !== "mensual" && (
          <TextField
            label="Nota"
            defaultValue={f.nota}
            onChange={(e) => set({ nota: e.target.value })}
            placeholder="Opcional"
          />
        )}
      </Sheet>
      <NuevoEnCatalogo
        que={nuevoMedio ? "medio" : null}
        cat={cat}
        onCerrar={() => setNuevoMedio(false)}
        onAgregado={(id) => {
          setNuevoMedio(false);
          set({ medio: id });
        }}
      />
    </>
  );
}
