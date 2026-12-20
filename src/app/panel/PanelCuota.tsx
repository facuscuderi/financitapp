import { useQuery } from "@tanstack/react-query";
import { type CSSProperties, useState } from "react";
import { consultas } from "../../data";
import { type Currency, type Mes, sumarMeses } from "../../domain";
import { esDeLaPlanilla, filaDePlan, planesDesde } from "../cuotas";
import {
  AmountInput,
  Button,
  Chip,
  DatePicker,
  Details,
  Section,
  Select,
  Sheet,
  type TabItem,
  Tabs,
  TextField,
} from "../ds";
import { nombreMes } from "../formato";
import { useCambios } from "../useCambios";
import { opcionDeMedio, simbolo, useCatalogo } from "./catalogo";
import { cuandoEntra, mesLargo, resumenDeCuota } from "./cuota";
import {
  aFecha,
  type Base,
  calcular,
  cambiosDe,
  cambiosDeBorrar,
  type Form,
  formDe,
  guardadoDe,
  nombreDe,
  OPCIONES_CUOTAS,
  type Plan,
  type Rep,
  VOS,
} from "./formulario";
import { Valor } from "./PanelFijo";
import "./panel.css";

/** Qué abre el panel: una compra nueva o un plan, visto desde el mes `vista`. `vez` cambia en cada apertura. */
export interface AperturaCuota {
  base: { kind: "nuevo"; moneda: Currency } | { kind: "plan"; fila: Plan };
  vista: Mes;
  vez: number;
}

/** Panel de cuotas: el mismo para cargar una compra en cuotas, cambiarla y borrarla. */
export function PanelCuota(p: { apertura: AperturaCuota | null; onCerrar: () => void }) {
  // mientras se cierra sigue mostrando lo último que abrió
  const [ultima, setUltima] = useState(p.apertura);
  if (p.apertura && p.apertura !== ultima) setUltima(p.apertura);
  if (!ultima) return null;
  return <Formulario key={ultima.vez} a={ultima} abierto={!!p.apertura} onCerrar={p.onCerrar} />;
}

function Formulario({
  a,
  abierto,
  onCerrar,
}: {
  a: AperturaCuota;
  abierto: boolean;
  onCerrar: () => void;
}) {
  const base: Base = a.base;
  const cat = useCatalogo();
  const guardar = useCambios();
  const planes = useQuery(consultas.planes());
  const [f, setF] = useState<Form>(() => ({
    ...formDe(base, cat),
    frec: "cuotas",
    cuotas: a.base.kind === "plan" ? a.base.fila.cantidad : 6,
    // una compra nueva arranca con la primera tarjeta; un plan sin medio (vino de la planilla) sigue sin medio
    ...(a.base.kind === "plan"
      ? a.base.fila.medio_id
        ? {}
        : { medio: null }
      : { medio: cat.medios.find((m) => !m.borrado_at && m.tipo === "credito")?.id ?? null }),
  }));
  const [intentado, setIntentado] = useState(false);
  // si no tocás la fecha, el medio ni quién pagó, la primera cuota es la guardada
  const [tocado, setTocado] = useState(false);
  const set = (x: Partial<Form>) => {
    if ("fecha" in x || "medio" in x || "quien" in x) setTocado(true);
    setF((s) => ({ ...s, ...x }));
  };
  const editando = a.base.kind === "plan" ? a.base.fila : null;
  const moneda = (editando?.moneda ??
    (a.base.kind === "nuevo" ? a.base.moneda : "ARS")) as Currency;

  const activos = cat.medios.filter((m) => !m.borrado_at || m.id === f.medio);
  const tarjetas = activos.filter((m) => m.tipo === "credito" || m.id === f.medio);
  const lista = tarjetas.length ? tarjetas : activos;
  const guardado = guardadoDe(base);
  const sinMedio = !!guardado?.sinMedio && !f.medio && !tocado;
  const form: Form = {
    ...f,
    medio: sinMedio
      ? null
      : f.medio && lista.some((m) => m.id === f.medio)
        ? f.medio
        : (lista[0]?.id ?? null),
  };
  const c = calcular(form, cat, moneda, tocado ? undefined : guardado);
  const otros = planesDesde(
    (planes.data ?? []).filter((x) => x.id !== editando?.id),
    a.vista,
    moneda,
    cat,
  );
  const resumen = resumenDeCuota(c, a.vista, otros);
  // lo de la planilla tiene solo el mes de compra mientras no cambies la fecha, el medio ni quién pagó
  const planilla = !tocado && !!editando && (sinMedio || esDeLaPlanilla(editando));
  const entra = cuandoEntra(c, aFecha(form.fecha), cat, planilla);
  const err = intentado ? c.errores : {};
  const sim = simbolo(moneda).trim();
  const vista = nombreMes(a.vista);

  function guardarTodo() {
    if (Object.keys(c.errores).length) {
      setIntentado(true);
      return;
    }
    const nombre = form.nombre.trim();
    const fin = sumarMeses(c.mes, c.cuotas - 1);
    const cuando =
      fin < a.vista
        ? `: ya terminó, no suma en ${vista}`
        : c.mes > a.vista
          ? `: la primera cuota es en ${nombreMes(c.mes)}`
          : "";
    guardar(cambiosDe(form, c, base), {
      aviso: editando
        ? `Guardaste ${nombre}${cuando}`
        : `Cargaste ${nombre} en ${c.cuotas} cuotas${cuando}`,
    });
    onCerrar();
  }
  function borrarTodo() {
    guardar(cambiosDeBorrar(base), {
      aviso: `Borraste ${editando?.descripcion ?? form.nombre.trim()}`,
    });
    onCerrar();
  }

  const fila = editando ? filaDePlan(editando, a.vista, cat) : null;
  const desc = !fila
    ? undefined
    : fila.numero < 1
      ? `Empieza en ${mesLargo(fila.desde).toLowerCase()}`
      : `En ${vista} va la ${fila.numero} de ${fila.de}, termina en ${mesLargo(fila.hasta).toLowerCase()}`;

  const single = form.rep === "mitad" || form.rep === "otro";
  const otras = cat.personas.filter((x) => x.id !== form.quien);
  const elegida = form.con[0] ?? otras[0]?.id;
  const conChips = (form.quien === VOS && form.rep !== "mio") || form.rep === "varios";
  const repartos: TabItem[] =
    form.quien === VOS
      ? [
          { value: "mio", icon: "user-circle", label: "Todo mío" },
          { value: "mitad", icon: "users-group-two-rounded", label: "Mitad" },
          { value: "otro", icon: "user-hand-up", label: "Todo de otro" },
          { value: "varios", icon: "users-group-rounded", label: "Entre varios" },
        ]
      : [
          { value: "mio", icon: "user-circle", label: "Todo mío" },
          {
            value: "mitad",
            icon: "users-group-two-rounded",
            label: `Mitad con ${nombreDe(cat, form.quien)}`,
          },
          { value: "varios", icon: "users-group-rounded", label: "Entre varios" },
        ];

  return (
    <Sheet
      open={abierto}
      onClose={onCerrar}
      eyebrow={editando ? "Editar cuota" : "Cuotas"}
      icon="calendar"
      title={editando ? editando.descripcion : "Nueva compra en cuotas"}
      description={desc}
      width={480}
      footer={
        <>
          <Button variant="ghost" onClick={onCerrar}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={guardarTodo}>
            Guardar
          </Button>
        </>
      }
      footerStart={
        editando ? (
          <Button variant="ghost" destructive icon="trash-bin-minimalistic" onClick={borrarTodo}>
            Borrar
          </Button>
        ) : undefined
      }
    >
      <div className="panel-form">
        <div className="panel-f2">
          <AmountInput
            label="Monto total"
            size="md"
            currency={sim}
            defaultValue={f.monto ?? undefined}
            onChange={(v) => set({ monto: v })}
            placeholder="0"
            error={err.monto}
          />
          <Select
            label="Cuántas cuotas"
            options={OPCIONES_CUOTAS}
            value={String(form.cuotas)}
            onChange={(v) => set({ cuotas: Number(v) })}
          />
        </div>
        <TextField
          label="Qué compraste"
          defaultValue={f.nombre}
          onChange={(e) => set({ nombre: e.target.value })}
          placeholder="Ej. Heladera"
          error={err.nombre ? "Poné qué compraste" : undefined}
        />
        <div className="panel-f2">
          <DatePicker
            label="Fecha de compra"
            value={form.fecha}
            onChange={(d) => set({ fecha: d })}
          />
          <Select
            label="Quién pagó"
            options={[
              { value: VOS, label: "Vos" },
              ...cat.personas.map((x) => ({ value: x.id, label: x.nombre })),
            ]}
            value={form.quien}
            onChange={(v) => {
              setTocado(true);
              setF((s) => ({
                ...s,
                quien: v,
                rep: v !== VOS && s.rep === "otro" ? "mio" : s.rep,
                con: s.con.filter((x) => x !== v),
              }));
            }}
          />
        </div>
        {form.quien === VOS && (
          <Select
            label="Con qué pagaste"
            options={lista.map(opcionDeMedio)}
            value={form.medio ?? undefined}
            onChange={(v) => set({ medio: v })}
            error={err.medio}
          />
        )}
      </div>
      <Section title="De quién es">
        <div>
          <Tabs
            items={repartos}
            value={form.rep}
            onChange={(v) => set({ rep: v as Rep })}
            variant="segmented"
            aria-label="De quién es"
          />
        </div>
        {conChips && (
          <div className="panel-chips">
            <span className="k">{form.rep === "otro" ? "De" : "Con"}</span>
            {otras.map((x) => (
              <Chip
                key={x.id}
                label={x.nombre}
                selected={single ? elegida === x.id : form.con.includes(x.id)}
                onToggle={(on) =>
                  setF((s) => ({
                    ...s,
                    con: single ? [x.id] : on ? [...s.con, x.id] : s.con.filter((q) => q !== x.id),
                  }))
                }
              />
            ))}
            {err.con && <span className="panel-error">{err.con}</span>}
          </div>
        )}
      </Section>
      <Section title="Cuándo entra">
        <ol
          className="panel-pasos"
          style={{ "--n": entra.pasos.length } as CSSProperties}
          aria-label="De la compra al mes en que suma"
        >
          {entra.pasos.map((x) => (
            <li key={x.label} className={x.fin ? "panel-paso es-fin" : "panel-paso"}>
              <span className="panel-paso__k">{x.label}</span>
              <span className="panel-paso__v">{x.value}</span>
            </li>
          ))}
        </ol>
        {entra.nota && <p className="panel-pasos__nota">{entra.nota}</p>}
      </Section>
      <Section title="Así queda">
        <Details
          items={resumen.map((l) => ({ label: l.label, value: <Valor l={l} sim={sim} /> }))}
        />
      </Section>
    </Sheet>
  );
}
