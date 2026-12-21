import { useState } from "react";
import { type Cambio, crear, nuevaId } from "../../data";
import type { Money } from "../../domain";
import {
  Amount,
  AmountInput,
  Button,
  Chip,
  DatePicker,
  Details,
  type IconName,
  Modal,
  Section,
  Select,
  Sheet,
  Switch,
  type TabItem,
  Tabs,
  TextField,
} from "../ds";
import { useCambios } from "../useCambios";
import { opcionDeMedio, simbolo, useCatalogo } from "./catalogo";
import {
  type Base,
  type Calculo,
  type Catalogo,
  CUENTAS,
  calcular,
  cambiosDe,
  cambiosDeBorrar,
  type Form,
  formDe,
  guardadoDe,
  monedaDe,
  nombreDe,
  OPCIONES_CUOTAS,
  pistaDeModo,
  puedeConModo,
  type Rep,
  VOS,
} from "./formulario";
import "./panel.css";

/** Qué abre el panel y cómo se presenta. `vez` cambia en cada apertura: el formulario arranca de cero. */
export interface Apertura {
  base: Base;
  modo: "nuevo" | "editar" | "confirmar";
  eyebrow: string;
  titulo: string;
  icon: IconName;
  desc?: string;
  vez: number;
}

interface Props {
  apertura: Apertura | null;
  onCerrar: () => void;
  /** Confirmar desde A confirmar: la pantalla hace el gesto de la fila y guarda. Sin esto, guarda el panel. */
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
  const guardar = useCambios();
  const moneda = monedaDe(a.base);
  const guardado = guardadoDe(a.base);
  // una fila sin medio (vino de la planilla) sigue sin medio hasta que elijas uno
  const [f, setF] = useState<Form>(() => ({
    ...formDe(a.base, cat),
    ...(guardado?.sinMedio ? { medio: null } : {}),
  }));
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
  const cuentas = activos.filter((m) => CUENTAS.has(m.tipo) || m.id === f.medio);
  // si el catálogo llegó después de abrir, el medio sale del primero de la lista
  const sinMedio = !!guardado?.sinMedio && !f.medio && !tocado;
  const form: Form = {
    ...f,
    medio: sinMedio
      ? null
      : (f.medio ?? (f.tipo === "ingreso" ? cuentas[0]?.id : activos[0]?.id) ?? null),
  };
  const c = calcular(form, cat, moneda, tocado ? undefined : guardado);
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

  // sumar una persona o un medio sin salir de la carga (se editan y borran en Configuración)
  const [modal, setModal] = useState<null | {
    que: "persona" | "medio";
    desde?: "quien" | "chips";
  }>(null);

  const single = form.rep === "mitad" || form.rep === "otro";
  const otras = cat.personas.filter((x) => x.id !== form.quien);
  const elegida = form.con[0] ?? otras[0]?.id;
  const conChips = gasto && ((form.quien === VOS && form.rep !== "mio") || form.rep === "varios");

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

  const valor = (v: Money | string) => {
    if (typeof v === "string") return v;
    const cero = v.amount === 0n;
    return (
      <Amount
        money={v}
        currency={simbolo(moneda).trim()}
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
        eyebrow={a.eyebrow}
        icon={a.icon}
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
          <div>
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
                  frec: v === "ingreso" && s.frec === "cuotas" ? "una" : s.frec,
                }));
              }}
              variant="segmented"
              aria-label="Qué cargás"
            />
          </div>
        )}
        <div className="panel-form">
          <AmountInput
            label={gasto ? "Monto total" : "Monto"}
            size="md"
            currency={simbolo(moneda).trim()}
            defaultValue={f.monto ?? undefined}
            onChange={(v) => set({ monto: v })}
            placeholder="0"
            error={err.monto}
          />
          <TextField
            label="Qué fue"
            defaultValue={f.nombre}
            onChange={(e) => set({ nombre: e.target.value })}
            placeholder={gasto ? "Ej. Verdulería Don Tito" : "Ej. Sueldo"}
            error={err.nombre}
          />
          <div className="panel-f2">
            <DatePicker label="Fecha" time value={form.fecha} onChange={(d) => set({ fecha: d })} />
            {gasto ? (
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
                action={{
                  label: "Agregar persona",
                  icon: "add-circle",
                  onClick: () => setModal({ que: "persona", desde: "quien" }),
                }}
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
          </div>
          {gasto && form.quien === VOS && (
            <Select
              label="Con qué pagaste"
              options={activos.map(opcionDeMedio)}
              value={form.medio ?? undefined}
              onChange={(v) => set({ medio: v })}
              error={err.medio}
              action={{
                label: "Agregar medio de pago",
                icon: "add-circle",
                onClick: () => setModal({ que: "medio" }),
              }}
            />
          )}
          {puedeConModo(c, form.frec) && (
            <Switch
              label="Con MODO"
              hint={pistaDeModo(c.medio)}
              checked={form.conModo}
              onChange={(on) => set({ conModo: on })}
            />
          )}
          <div className="panel-campo">
            <span className="fa-field__label">Cada cuánto</span>
            <div>
              <Tabs
                items={[
                  { value: "una", icon: "calendar-mark", label: "Una vez" },
                  { value: "mensual", icon: "refresh", label: "Todos los meses" },
                  ...(gasto
                    ? [{ value: "cuotas", icon: "calendar" as const, label: "En cuotas" }]
                    : []),
                ]}
                value={form.frec}
                onChange={(v) => set({ frec: v as Form["frec"] })}
                variant="segmented"
                aria-label="Cada cuánto"
              />
            </div>
          </div>
          {gasto && form.frec === "cuotas" && (
            <div className="panel-f2">
              <Select
                label="Cuántas cuotas"
                options={OPCIONES_CUOTAS}
                value={String(form.cuotas)}
                onChange={(v) => set({ cuotas: Number(v) })}
              />
            </div>
          )}
        </div>
        {gasto && (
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
                        con: single
                          ? [x.id]
                          : on
                            ? [...s.con, x.id]
                            : s.con.filter((q) => q !== x.id),
                      }))
                    }
                  />
                ))}
                <Chip
                  label="Agregar"
                  icon="add-circle"
                  selected={false}
                  onToggle={() => setModal({ que: "persona", desde: "chips" })}
                />
                {err.con && <span className="panel-error">{err.con}</span>}
              </div>
            )}
          </Section>
        )}
        <Section title="Así queda">
          <Details items={c.resumen.map((l) => ({ label: l.label, value: valor(l.value) }))} />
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
        que={modal?.que ?? null}
        cat={cat}
        onCerrar={() => setModal(null)}
        onAgregado={(id) => {
          const desde = modal?.desde;
          setModal(null);
          if (modal?.que === "medio") set({ medio: id });
          else if (desde === "quien") set({ quien: id });
          else setF((s) => ({ ...s, con: single ? [id] : [...s.con, id] }));
        }}
      />
    </>
  );
}

/** Modal chico para sumar una persona o un medio de pago al catálogo. */
function NuevoEnCatalogo(p: {
  que: "persona" | "medio" | null;
  cat: Catalogo;
  onCerrar: () => void;
  onAgregado: (id: string) => void;
}) {
  const guardar = useCambios();
  const [nombre, setNombre] = useState("");
  const [credito, setCredito] = useState(false);
  const [cierre, setCierre] = useState("");
  const [intentado, setIntentado] = useState(false);
  const esMedio = p.que === "medio";
  const dia = Number.parseInt(cierre, 10);
  const errNombre = intentado && !nombre.trim() ? "Poné un nombre" : undefined;
  const errCierre =
    intentado && esMedio && credito && !(dia >= 1 && dia <= 31) ? "Un día del 1 al 31" : undefined;

  function cerrar() {
    setNombre("");
    setCredito(false);
    setCierre("");
    setIntentado(false);
    p.onCerrar();
  }

  function agregar() {
    const n = nombre.trim();
    if (!n || (esMedio && credito && !(dia >= 1 && dia <= 31))) {
      setIntentado(true);
      return;
    }
    const id = nuevaId();
    const ahora = new Date().toISOString();
    if (esMedio) {
      const orden = Math.max(0, ...p.cat.medios.map((m) => m.orden)) + 1;
      guardar(
        [
          crear("medios_de_pago", {
            id,
            nombre: n,
            tipo: credito ? "credito" : "debito",
            banco: null,
            dia_cierre: credito ? dia : null,
            cierre_ultimo: null,
            dia_vencimiento: null,
            orden,
            borrado_at: null,
            cuenta_id: null,
            created_at: ahora,
          }),
        ],
        { aviso: `Sumaste ${n} a tus medios de pago`, deshacer: false },
      );
    } else {
      const orden = Math.max(0, ...p.cat.personas.map((x) => x.orden)) + 1;
      guardar(
        [
          crear("personas", {
            id,
            nombre: n,
            cuenta: "familia",
            daily_suma_a_cuenta: true,
            boton_rapido: false,
            orden,
            borrada_at: null,
            origen: "manual",
            origen_ref: null,
            created_at: ahora,
          }),
        ],
        { aviso: `Sumaste a ${n}`, deshacer: false },
      );
    }
    p.onAgregado(id);
    setNombre("");
    setCredito(false);
    setCierre("");
    setIntentado(false);
  }

  return (
    <Modal
      open={!!p.que}
      onClose={cerrar}
      size="sm"
      autoFocus
      title={esMedio ? "Nuevo medio de pago" : "Nueva persona"}
      description={
        esMedio
          ? "Queda en tu lista. Lo editás o lo borrás en Configuración."
          : "Para dividir gastos y llevar su cuenta. La editás o la borrás en Configuración."
      }
      footer={
        <>
          <Button variant="ghost" onClick={cerrar}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={agregar}>
            Agregar
          </Button>
        </>
      }
    >
      <div className="panel-form">
        <TextField
          label="Nombre"
          placeholder={esMedio ? "Ej. Visa BBVA" : "Ej. Mamá"}
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          error={errNombre}
        />
        {esMedio && (
          <div className="panel-campo">
            <span className="fa-field__label">Tipo</span>
            <div>
              <Tabs
                items={[
                  { value: "debito", icon: "wallet-2", label: "Débito o saldo" },
                  { value: "credito", icon: "card", label: "Crédito" },
                ]}
                value={credito ? "credito" : "debito"}
                onChange={(v) => setCredito(v === "credito")}
                variant="segmented"
                aria-label="Tipo de medio"
              />
            </div>
          </div>
        )}
        {esMedio && credito && (
          <TextField
            label="Día de cierre"
            inputMode="numeric"
            placeholder="Ej. 25"
            value={cierre}
            onChange={(e) => setCierre(e.target.value.replace(/\D/g, "").slice(0, 2))}
            hint="Lo de después del cierre va al resumen siguiente."
            error={errCierre}
          />
        )}
      </div>
    </Modal>
  );
}
