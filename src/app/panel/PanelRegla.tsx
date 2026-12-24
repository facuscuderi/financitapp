import { useState } from "react";
import { type Money, toDecimalString } from "../../domain";
import {
  Amount,
  Button,
  CheckTile,
  Details,
  formatAmount,
  marca,
  Section,
  Select,
  Sheet,
  type TabItem,
  Tabs,
  TextField,
} from "../ds";
import { diaReciente, hoy } from "../formato";
import { useCambios } from "../useCambios";
import {
  alternarFijo,
  borrarRegla,
  cambiosDeEdicion,
  cambiosDeNueva,
  conPago,
  type DatosDeReglas,
  erroresDe,
  type FormRegla,
  fijosParaElegir,
  formDeRegla,
  type GrupoDeRegla,
  iconoDeFijo,
  importeDe,
  pagosSinRegla,
  resumenDe,
  textoFijos,
  tituloDe,
} from "./regla";
import "./panel.css";

/** Qué abre el panel: una regla nueva (null) o la de un destinatario. `vez` cambia en cada apertura. */
export interface AperturaRegla {
  grupo: GrupoDeRegla | null;
  datos: DatosDeReglas;
  vez: number;
}

const TIPOS: TabItem[] = [
  { value: "fijo", label: "Va a un fijo", icon: "refresh" },
  { value: "nombre", label: "Solo el nombre", icon: "pen" },
  { value: "nada", label: "No se anota", icon: "minus-circle" },
];

const simbolo = (m: Money) => (m.currency === "ARS" ? "$" : "US$");
/** «− $ 40.700», para la lista de un `Select`. El number es solo para escribirlo. */
const plata = (m: Money) =>
  formatAmount(Number(toDecimalString(m)), { decimals: 0, currency: simbolo(m) });

/** Panel de una regla de pagos: qué se hace con lo que le pagás a alguien, para agregarla, cambiarla o borrarla. */
export function PanelRegla(p: { apertura: AperturaRegla | null; onCerrar: () => void }) {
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
  a: AperturaRegla;
  abierto: boolean;
  onCerrar: () => void;
}) {
  // los datos de cuando se abrió: si llega un pago mientras tanto, nada se mueve abajo del dedo
  const { grupo, datos } = a;
  const hoyF = hoy();
  const guardar = useCambios();
  const [form, setForm] = useState<FormRegla>(() => formDeRegla(grupo));
  const [intentado, setIntentado] = useState(false);
  const set = (x: Partial<FormRegla>) => setForm((f) => ({ ...f, ...x }));

  const pagos = pagosSinRegla(datos);
  const pago = pagos.find((x) => x.id === form.pago) ?? null;
  const moneda = pago?.pago.moneda ?? grupo?.ultimo?.moneda ?? grupo?.fijos[0]?.moneda ?? null;
  const err = intentado ? erroresDe(form, !grupo) : {};

  function guardarTodo() {
    if (Object.keys(erroresDe(form, !grupo)).length) {
      setIntentado(true);
      return;
    }
    if (grupo) {
      const cambios = cambiosDeEdicion(form, grupo);
      const titulo = tituloDe(form, datos, grupo.nombre || grupo.titulo);
      if (cambios.length) void guardar(cambios, { aviso: `Guardaste la regla de ${titulo}` });
    } else if (pago) {
      const titulo = tituloDe(form, datos, pago.nombre);
      void guardar(cambiosDeNueva(form, pago, datos), { aviso: `Agregaste la regla de ${titulo}` });
    }
    onCerrar();
  }
  function borrarTodo() {
    if (!grupo) return;
    // con solo el nombre ya pasaban por Confirmaciones: ahí no cambia adónde van
    const sigue = grupo.tipo === "nombre" ? "" : ". Sus pagos vuelven a pasar por Confirmaciones";
    void guardar(borrarRegla(grupo), { aviso: `Borraste la regla de ${grupo.titulo}${sigue}` });
    onCerrar();
  }

  const ultimo = grupo?.ultimo;
  const enPlata = (m: Money) => <Amount money={m} currency={simbolo(m)} size="sm" />;

  return (
    <Sheet
      open={abierto}
      onClose={onCerrar}
      title={grupo ? grupo.titulo : "Nueva regla"}
      width={480}
      footer={
        <>
          <Button variant="ghost" onClick={onCerrar}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={guardarTodo}>
            {grupo ? "Guardar" : "Agregar regla"}
          </Button>
        </>
      }
      footerStart={
        grupo ? (
          <Button variant="ghost" destructive icon="trash-bin-minimalistic" onClick={borrarTodo}>
            Borrar
          </Button>
        ) : undefined
      }
    >
      <Tabs
        items={TIPOS}
        value={form.tipo}
        onChange={(v) => {
          setIntentado(false);
          set({ tipo: v as FormRegla["tipo"] });
        }}
        variant="line"
        aria-label="Qué se hace con el pago"
      />
      {grupo && (
        <Details
          items={[
            { label: "A quién le pagás", value: grupo.quien },
            ...(ultimo
              ? [
                  {
                    label: "Último pago",
                    value: (
                      <>
                        {diaReciente(ultimo.fecha, hoyF)}, {enPlata(importeDe(ultimo))}
                      </>
                    ),
                  },
                ]
              : []),
          ]}
        />
      )}
      {(!grupo || form.tipo !== "nada") && (
        <div className="panel-form">
          {!grupo && (
            <Select
              label="A quién le pagás"
              options={pagos.map((x) => ({
                value: x.id,
                label: x.nombre,
                brand: marca(x.nombre) ?? undefined,
                hint: `${diaReciente(x.pago.fecha, hoyF)}, ${plata(importeDe(x.pago))}`,
              }))}
              value={form.pago ?? ""}
              onChange={(v) => setForm((f) => conPago(f, v, datos, hoyF))}
              placeholder={
                pagos.length ? "Elegí un pago que ya llegó" : "No hay pagos sin regla todavía"
              }
              disabled={!pagos.length}
              search="Buscar un pago"
              showHint
              hint="Si no está, aparece cuando llegue su primer pago."
              error={err.pago}
            />
          )}
          {form.tipo === "fijo" && (
            <>
              <Select
                label="Fijo"
                options={fijosParaElegir(datos, moneda, hoyF, form.fijos).map((x) => ({
                  value: x.fijo.id,
                  label: x.fijo.descripcion,
                  brand: marca(x.fijo.descripcion) ?? undefined,
                  icon: iconoDeFijo(x.fijo),
                  hint: x.monto ? plata(x.monto) : undefined,
                }))}
                values={form.fijos}
                text={textoFijos(form, datos)}
                onChange={(v) => setForm((f) => alternarFijo(f, v))}
                search="Buscar un fijo"
                error={err.fijo}
              />
              <CheckTile
                label="Actualizar el importe del fijo"
                icon="banknote-2"
                checked={form.actualiza}
                onChange={(on) => set({ actualiza: on })}
              />
            </>
          )}
          {form.tipo === "nombre" && (
            <TextField
              label="Concepto"
              defaultValue={form.nombre}
              onChange={(e) => set({ nombre: e.target.value })}
              placeholder="Ej. Clases de inglés"
              error={err.nombre}
            />
          )}
        </div>
      )}
      <Section title="Así queda">
        <Details
          items={resumenDe(form, pago, datos, hoyF).map((l) => ({
            label: l.label,
            value: typeof l.value === "string" ? l.value : enPlata(l.value),
          }))}
        />
      </Section>
    </Sheet>
  );
}
