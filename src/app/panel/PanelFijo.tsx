import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { consultas } from "../../data";
import { type Money, sum } from "../../domain";
import {
  Amount,
  AmountInput,
  Button,
  Chip,
  Details,
  Section,
  Select,
  Sheet,
  type TabItem,
  Tabs,
  TextField,
} from "../ds";
import { diaEn, esCasa, fijosDelMes, OPCIONES_GRUPO, sueldoDelMes, yaSePago } from "../fijos";
import { hoy, nombreMes } from "../formato";
import { useCambios } from "../useCambios";
import { opcionDeMedio, simbolo, useCatalogo } from "./catalogo";
import {
  type BaseFijo,
  borrarFijo,
  calcularFijo,
  cambiosDeFijo,
  esIngresoFijo,
  type FormFijo,
  formFijoDe,
  type LineaFijo,
  volverASumar,
} from "./fijo";
import { nombreDe, type Rep, VOS } from "./formulario";
import "./panel.css";

/** Qué abre el panel; `vez` cambia en cada apertura y el formulario arranca de cero. */
export interface AperturaFijo {
  base: BaseFijo;
  vez: number;
}

const DIAS = Array.from({ length: 31 }, (_, i) => ({ value: String(i + 1), label: `El ${i + 1}` }));

/** El valor de una línea de «Así queda»: plata con signo y el texto que la sigue, o solo un texto. */
export function Valor({ l, sim }: { l: LineaFijo; sim: string }) {
  if (typeof l.value === "string") return <>{l.value}</>;
  const v: Money = l.value;
  const cero = v.amount === 0n;
  return (
    <>
      <Amount
        money={v}
        currency={sim}
        size="sm"
        sign={cero ? "auto" : "always"}
        tone={cero ? "neutral" : "auto"}
      />
      {l.extra}
    </>
  );
}

/**
 * Panel de fijos: el mismo para cargar uno nuevo, cambiarle el monto y borrarlo. Un ingreso fijo (sueldo, saldo
 * app, SAC) usa el mismo panel sin grupo, medio ni reparto: el nombre, el monto, cuándo cambia y el día de cobro.
 */
export function PanelFijo(p: { apertura: AperturaFijo | null; onCerrar: () => void }) {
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
  a: AperturaFijo;
  abierto: boolean;
  onCerrar: () => void;
}) {
  const { base } = a;
  const hoyF = hoy();
  const cat = useCatalogo();
  const guardar = useCambios();
  const fijos = useQuery(consultas.fijos());
  const montos = useQuery(consultas.fijoMontos());
  const [f, setF] = useState<FormFijo>(() => formFijoDe(base, cat, hoyF));
  const [intentado, setIntentado] = useState(false);
  const set = (x: Partial<FormFijo>) => setF((s) => ({ ...s, ...x }));
  const editando = base.kind === "fijo" ? base.fila : null;
  const ingreso = esIngresoFijo(base);

  const activos = cat.medios.filter((m) => !m.borrado_at || m.id === f.medio);
  const sinMedio = !!editando && !editando.medio_id && !f.medio;
  const form: FormFijo = { ...f, medio: sinMedio ? null : (f.medio ?? activos[0]?.id ?? null) };
  // el resto de los fijos del mes, para «Fijos de diciembre»
  const delMes = fijosDelMes(fijos.data ?? [], montos.data ?? [], base.mes, form.moneda, hoyF);
  const otros = sum(
    delMes.filter((r) => r.id !== editando?.id).map((r) => r.parte),
    form.moneda,
  );
  const sueldo = sueldoDelMes(fijos.data ?? [], montos.data ?? [], base.mes, form.moneda);
  const x = calcularFijo(form, base, cat, { otros, sueldo });
  const err = intentado ? x.errores : {};
  const mes = nombreMes(base.mes);
  const sim = simbolo(form.moneda).trim();

  function guardarTodo() {
    if (Object.keys(x.errores).length) {
      setIntentado(true);
      return;
    }
    const nombre = form.nombre.trim();
    guardar(cambiosDeFijo(form, x, base), {
      aviso: editando ? `Guardaste ${nombre}` : `Sumaste ${nombre} a tus fijos`,
    });
    onCerrar();
  }

  // un fijo borrado que todavía suma este mes, su último
  const deBaja = !!editando && editando.hasta === base.mes;
  function borrarTodo() {
    if (base.kind !== "fijo") return;
    const b = borrarFijo(base, hoyF);
    guardar(b.cambios, { aviso: b.aviso });
    onCerrar();
  }
  function volver() {
    if (!editando) return;
    guardar(volverASumar(editando), {
      aviso: `${editando.descripcion} vuelve a sumar todos los meses`,
    });
    onCerrar();
  }

  const dia = editando ? diaEn(editando, base.mes) : null;
  const desc = !editando
    ? undefined
    : deBaja
      ? `Lo borraste: ${mes} es el último mes`
      : dia === null
        ? undefined
        : yaSePago(base.mes, dia, hoyF)
          ? `El de ${mes} ya se ${ingreso ? "cobró" : "pagó"}, el ${dia}`
          : ingreso
            ? `El de ${mes} se cobra el ${dia}`
            : `El de ${mes} vence el ${dia}`;

  const single = form.rep === "mitad";
  const otras = cat.personas.filter((y) => y.id !== form.quien);
  const elegida = form.con[0] ?? otras[0]?.id;
  const conChips = (form.quien === VOS && form.rep !== "mio") || form.rep === "varios";
  const repartos: TabItem[] = [
    { value: "mio", icon: "user-circle", label: "Todo mío" },
    {
      value: "mitad",
      icon: "users-group-two-rounded",
      label: form.quien === VOS ? "Mitad" : `Mitad con ${nombreDe(cat, form.quien)}`,
    },
    { value: "varios", icon: "users-group-rounded", label: "Entre varios" },
  ];

  return (
    <Sheet
      open={abierto}
      onClose={onCerrar}
      eyebrow={ingreso ? "Editar ingreso" : editando ? "Editar fijo" : "Recurrentes y fijos"}
      icon={ingreso ? "wallet-2" : esCasa(form.grupo) ? "home-smile" : "refresh"}
      title={editando ? editando.descripcion : "Nuevo fijo"}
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
        !editando ? undefined : deBaja ? (
          <Button variant="ghost" icon="undo-left" onClick={volver}>
            Volver a sumar
          </Button>
        ) : (
          <Button variant="ghost" destructive icon="trash-bin-minimalistic" onClick={borrarTodo}>
            Borrar
          </Button>
        )
      }
    >
      <div className="panel-form">
        {ingreso ? (
          <TextField
            label="Qué es"
            defaultValue={f.nombre}
            onChange={(e) => set({ nombre: e.target.value })}
            placeholder="Ej. Sueldo"
            error={err.nombre}
          />
        ) : (
          <div className="panel-f2">
            <TextField
              label="Qué es"
              defaultValue={f.nombre}
              onChange={(e) => set({ nombre: e.target.value })}
              placeholder="Ej. Gimnasio"
              error={err.nombre}
            />
            <Select
              label="Grupo"
              options={OPCIONES_GRUPO}
              value={form.grupo}
              onChange={(v) => set({ grupo: v as FormFijo["grupo"] })}
            />
          </div>
        )}
        <div className="panel-f2">
          <AmountInput
            label={x.c.con.length ? "Monto total" : "Monto"}
            size="md"
            currency={sim}
            defaultValue={f.monto ?? undefined}
            onChange={(v) => set({ monto: v })}
            placeholder="0"
            error={err.monto}
          />
          <Select
            label="Se cobra en"
            options={[
              { value: "ARS", label: "Pesos" },
              { value: "USD", label: "Dólares" },
            ]}
            value={form.moneda}
            onChange={(v) => set({ moneda: v as FormFijo["moneda"] })}
          />
        </div>
        {x.cambio && (
          <div className="panel-campo">
            <span className="fa-field__label">Cuándo cambia</span>
            <div>
              <Tabs
                items={[
                  { value: "mes", icon: "calendar-mark", label: `Solo ${mes}` },
                  {
                    value: "desde",
                    icon: "double-alt-arrow-right",
                    label: `De ${mes} en adelante`,
                  },
                ]}
                value={form.rige}
                onChange={(v) => set({ rige: v as FormFijo["rige"] })}
                variant="segmented"
                aria-label="Cuándo cambia el monto"
              />
            </div>
          </div>
        )}
        {ingreso ? (
          <Select
            label="Día de cobro"
            options={
              editando?.dia_pago === null ? [{ value: "", label: "Sin día" }, ...DIAS] : DIAS
            }
            value={form.sinDia ? "" : String(form.dia)}
            onChange={(v) => set(v ? { dia: Number(v), sinDia: false } : { sinDia: true })}
          />
        ) : (
          <div className="panel-f2">
            <Select
              label="Día de pago"
              options={DIAS}
              value={String(form.dia)}
              onChange={(v) => set({ dia: Number(v) })}
            />
            <Select
              label="Quién lo paga"
              options={[
                { value: VOS, label: "Vos" },
                ...cat.personas.map((y) => ({ value: y.id, label: y.nombre })),
              ]}
              value={form.quien}
              onChange={(v) => setF((s) => ({ ...s, quien: v, con: s.con.filter((q) => q !== v) }))}
            />
          </div>
        )}
        {!ingreso && form.quien === VOS && (
          <Select
            label="Con qué pagás"
            options={activos.map(opcionDeMedio)}
            value={form.medio ?? undefined}
            onChange={(v) => set({ medio: v })}
            error={err.medio}
          />
        )}
      </div>
      {!ingreso && (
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
              <span className="k">Con</span>
              {otras.map((y) => (
                <Chip
                  key={y.id}
                  label={y.nombre}
                  selected={single ? elegida === y.id : form.con.includes(y.id)}
                  onToggle={(on) =>
                    setF((s) => ({
                      ...s,
                      con: single
                        ? [y.id]
                        : on
                          ? [...s.con, y.id]
                          : s.con.filter((q) => q !== y.id),
                    }))
                  }
                />
              ))}
              {err.con && <span className="panel-error">{err.con}</span>}
            </div>
          )}
        </Section>
      )}
      <Section title="Así queda">
        <Details
          items={x.resumen.map((l) => ({ label: l.label, value: <Valor l={l} sim={sim} /> }))}
        />
      </Section>
    </Sheet>
  );
}
