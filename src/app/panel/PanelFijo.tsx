import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { consultas } from "../../data";
import { type Money, sum } from "../../domain";
import {
  Amount,
  AmountInput,
  Button,
  CheckTile,
  Details,
  Section,
  Select,
  Sheet,
  Tabs,
  TextField,
} from "../ds";
import { diaEn, fijosDelMes, OPCIONES_GRUPO, sueldoDelMes, yaSePago } from "../fijos";
import { hoy, nombreMes } from "../formato";
import { useCambio } from "../useCambio";
import { useCambios } from "../useCambios";
import { MONEDAS, opcionDeMedio, simbolo, useCatalogo } from "./catalogo";
import {
  type BaseFijo,
  borrarFijo,
  calcularFijo,
  cambiosDeFijo,
  esIngresoFijo,
  type FormFijo,
  formFijoDe,
  type LineaFijo,
  puedeSumar,
  volverASumar,
} from "./fijo";
import { nombreDe, puedeConModo, VOS } from "./formulario";
import { QuienPago } from "./QuienPago";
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
  const { cambio } = useCambio(base.mes, "ARS");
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
  const con = { cat, cambio };
  // el resto de los fijos del mes, para «Fijos de diciembre»
  const delMes = fijosDelMes(fijos.data ?? [], montos.data ?? [], base.mes, form.moneda, hoyF, con);
  const otros = sum(
    delMes.filter((r) => r.id !== editando?.id).map((r) => r.parte),
    form.moneda,
  );
  const sueldo = sueldoDelMes(fijos.data ?? [], montos.data ?? [], base.mes, form.moneda, con);
  const x = calcularFijo(form, base, cat, { otros, sueldo });
  const err = intentado ? x.errores : {};
  const mes = nombreMes(base.mes);
  const sim = simbolo(form.moneda).trim();
  const conModo = puedeConModo(x.c);
  const suma = puedeSumar(form, base);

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
      : // el que suma pagos no se paga un día
        dia === null || editando.suma_pagos
        ? undefined
        : yaSePago(base.mes, dia, hoyF)
          ? `El de ${mes} ya se ${ingreso ? "cobró" : "pagó"}, el ${dia}`
          : ingreso
            ? `El de ${mes} se cobra el ${dia}`
            : `El de ${mes} vence el ${dia}`;

  return (
    <Sheet
      open={abierto}
      onClose={onCerrar}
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
        <TextField
          label="Concepto"
          defaultValue={f.nombre}
          onChange={(e) => set({ nombre: e.target.value })}
          placeholder={ingreso ? "Ej. Sueldo" : "Ej. Gimnasio"}
          error={err.nombre}
        />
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
            options={MONEDAS}
            value={form.moneda}
            onChange={(v) => set({ moneda: v as FormFijo["moneda"] })}
          />
        </div>
        {!ingreso && (
          <CheckTile
            icon="bill-list"
            label="Sumar todos los pagos del mes"
            checked={suma && form.suma}
            disabled={!suma}
            onChange={(on) => set({ suma: on })}
          />
        )}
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
        {!ingreso && (
          <Select
            label="Con qué pagás"
            options={activos.map(opcionDeMedio)}
            value={form.quien === VOS ? (form.medio ?? undefined) : ""}
            placeholder={form.quien === VOS ? undefined : `Paga ${nombreDe(cat, form.quien)}`}
            disabled={form.quien !== VOS}
            onChange={(v) => set({ medio: v })}
            error={err.medio}
          />
        )}
        {!ingreso && (
          <CheckTile
            brand="modo"
            label="Con MODO"
            checked={conModo && form.conModo}
            disabled={!conModo}
            onChange={(on) => set({ conModo: on })}
          />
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
              label="Grupo"
              options={OPCIONES_GRUPO}
              value={form.grupo}
              onChange={(v) => set({ grupo: v as FormFijo["grupo"] })}
            />
          </div>
        )}
        {!ingreso && (
          <QuienPago valor={form} cat={cat} onChange={set} label="Quién paga" siempreYo />
        )}
      </div>
      <Section title="Así queda">
        <Details
          items={x.resumen.map((l) => ({ label: l.label, value: <Valor l={l} sim={sim} /> }))}
        />
      </Section>
    </Sheet>
  );
}
