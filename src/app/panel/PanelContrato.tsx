import { useState } from "react";
import { esMoneda } from "../../data";
import {
  Amount,
  AmountInput,
  Button,
  Details,
  FieldPair,
  NumberField,
  Section,
  Select,
  Sheet,
} from "../ds";
import { finDelContrato } from "../fijos";
import { nombreMes } from "../formato";
import { useCambios } from "../useCambios";
import { simbolo } from "./catalogo";
import {
  avisoDeContrato,
  type BaseContrato,
  borrarContrato,
  type ContextoContrato,
  cadaTantos,
  calcularContrato,
  cambiosDeContrato,
  type FormContrato,
  formContratoDe,
  mesConAnio,
  mesesParaEmpezar,
} from "./contrato";
import { Valor } from "./PanelFijo";
import "./panel.css";

/** Qué abre el panel; `vez` cambia en cada apertura y el formulario arranca de cero. */
export interface AperturaContrato {
  base: BaseContrato;
  vez: number;
}

const CADA = [1, 2, 3, 4, 6, 12];
const INDICES = ["IPC", "ICL"];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

interface Props {
  apertura: AperturaContrato | null;
  onCerrar: () => void;
  /** Pasar de editar a renovar: el panel se vuelve a abrir con el nuevo modo. */
  onAbrir: (base: BaseContrato) => void;
  /** Los fijos de los que puede colgar el primer contrato (alquiler y expensas). */
  opciones: readonly { value: string; label: string }[];
  ctx: ContextoContrato;
}

/** Panel del contrato de alquiler: el mismo para cargar el primero, editarlo y renovarlo. */
export function PanelContrato(p: Props) {
  // mientras se cierra sigue mostrando lo último que abrió
  const [ultima, setUltima] = useState(p.apertura);
  if (p.apertura && p.apertura !== ultima) setUltima(p.apertura);
  if (!ultima) return null;
  return <Formulario key={ultima.vez} a={ultima} abierto={!!p.apertura} {...p} />;
}

function Formulario(p: Props & { a: AperturaContrato; abierto: boolean }) {
  const { base } = p.a;
  const { ctx } = p;
  const guardar = useCambios();
  const [f, setF] = useState<FormContrato>(() => formContratoDe(base));
  const [intentado, setIntentado] = useState(false);
  const set = (x: Partial<FormContrato>) => setF((s) => ({ ...s, ...x }));
  const x = calcularContrato(f, base, ctx);
  const moneda = x.fijo && esMoneda(x.fijo.moneda) ? x.fijo.moneda : "ARS";
  const sim = simbolo(moneda).trim();
  const contrato = base.modo === "nuevo" ? null : base.contrato;
  const editar = base.modo === "editar";
  const renovar = base.modo === "renovar";
  const yaRenovado =
    !!contrato &&
    ctx.contratos.some((c) => c.fijo_id === contrato.fijo_id && c.desde > contrato.desde);

  function guardarTodo() {
    if (!x.fijo || Object.keys(x.errores).length) {
      setIntentado(true);
      return;
    }
    guardar(cambiosDeContrato(f, x, base, ctx.montos), { aviso: avisoDeContrato(f, x, base) });
    p.onCerrar();
  }
  function borrarTodo() {
    if (!contrato) return;
    guardar(borrarContrato(contrato), { aviso: "Borraste el contrato del alquiler" });
    p.onCerrar();
  }

  const fin = contrato && finDelContrato(contrato);
  const desc =
    renovar && fin
      ? `${fin < ctx.mesHoy ? "El anterior venció" : "El actual vence"} en ${mesConAnio(fin)}`
      : undefined;
  const conElegido = <T,>(xs: T[], v: T) => (xs.includes(v) ? xs : [...xs, v]);
  const cadas = conElegido(CADA, f.cada ?? 1).sort((a, b) => a - b);

  return (
    <Sheet
      open={p.abierto}
      onClose={p.onCerrar}
      title={editar ? "Contrato del alquiler" : renovar ? "Renovar contrato" : "Nuevo contrato"}
      description={desc}
      width={480}
      footer={
        <>
          <Button
            variant="ghost"
            className={editar ? "contrato-cancelar" : undefined}
            onClick={p.onCerrar}
          >
            Cancelar
          </Button>
          {editar && !yaRenovado && (
            <Button
              variant="secondary"
              icon="refresh"
              onClick={() => p.onAbrir({ modo: "renovar", contrato: base.contrato })}
            >
              Renovar
            </Button>
          )}
          <Button variant="primary" onClick={guardarTodo}>
            {renovar ? "Renovar" : "Guardar"}
          </Button>
        </>
      }
      footerStart={
        editar ? (
          <Button variant="ghost" destructive icon="trash-bin-minimalistic" onClick={borrarTodo}>
            Borrar
          </Button>
        ) : undefined
      }
    >
      <div className="panel-form">
        {base.modo === "nuevo" && (
          <Select
            label="Qué fijo es el alquiler"
            options={p.opciones.map((o) => ({ ...o, icon: "home-smile" as const }))}
            value={f.fijo}
            onChange={(v) => set({ fijo: v })}
          />
        )}
        <div className="panel-f2">
          <Select
            label="Empieza en"
            options={mesesParaEmpezar(base, f.desde, ctx.mesHoy).map((m) => ({
              value: m,
              label: cap(mesConAnio(m)),
            }))}
            value={f.desde}
            onChange={(v) => set({ desde: v })}
            error={x.errores.desde}
          />
          <NumberField
            label="Dura"
            value={f.dura}
            onChange={(v) => set({ dura: v })}
            decimals={0}
            placeholder="24"
            suffix="meses"
            error={intentado || f.dura.trim() ? x.errores.dura : undefined}
          />
        </div>
        {x.conMonto && (
          <AmountInput
            label={`${x.compartido ? "Alquiler total" : "Alquiler"} desde ${nombreMes(f.desde)}`}
            size="md"
            currency={sim}
            defaultValue={f.monto ?? undefined}
            onChange={(v) => set({ monto: v })}
            placeholder="0"
            hint={
              x.hoy && (
                <>
                  Hoy {x.compartido ? "sale" : "pagás"}{" "}
                  <Amount money={x.hoy} currency={sim} size="sm" />
                </>
              )
            }
          />
        )}
        <div className="contrato-ajuste">
          <FieldPair>
            <Select
              label="Ajusta"
              options={[
                { value: "no", label: "No ajusta" },
                ...cadas.map((n) => ({ value: String(n), label: cadaTantos(n) })),
              ]}
              value={f.cada ? String(f.cada) : "no"}
              onChange={(v) => set({ cada: v === "no" ? null : Number(v) })}
            />
            <Select
              label="Índice"
              options={conElegido(INDICES, f.indice).map((i) => ({ value: i, label: i }))}
              value={f.cada ? f.indice : ""}
              onChange={(v) => set({ indice: v })}
              placeholder="Sin índice"
              disabled={!f.cada}
            />
          </FieldPair>
        </div>
      </div>
      <Section title="Así queda">
        <Details
          items={x.resumen.map((l) => ({ label: l.label, value: <Valor l={l} sim={sim} /> }))}
        />
      </Section>
    </Sheet>
  );
}
