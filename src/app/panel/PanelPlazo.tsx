import { useState } from "react";
import { cantidad, type Fecha, MESES_DE_PLAZO } from "../../domain";
import {
  Amount,
  Button,
  DatePicker,
  Details,
  Section,
  Sheet,
  type TabItem,
  Tabs,
  TextField,
} from "../ds";
import { hoy } from "../formato";
import type { ActivoF } from "../inversiones";
import { cantTexto, fechaLarga, type PlazoF } from "../plazos";
import { useCambios } from "../useCambios";
import { deFecha } from "./formulario";
import {
  avisoDe,
  type BasePlazo,
  borrarPlazo,
  type Contexto,
  calcular,
  cambiosDe,
  type FormPlazo,
  formDe,
  type LineaPlazo,
} from "./plazo";
import "./panel.css";

/** Qué abre el panel; `vez` cambia en cada apertura y el formulario arranca de cero. */
export interface AperturaPlazo {
  base: BasePlazo;
  vez: number;
}

function Valor({ l }: { l: LineaPlazo }) {
  if (typeof l.value === "string") return <>{l.value}</>;
  const { money, signo, antes } = l.value;
  const dolar = money.currency === "USD";
  const plata = (
    <Amount
      money={money}
      currency={dolar ? "US$" : null}
      unit={dolar ? undefined : money.currency}
      size="sm"
      sign={signo ? "always" : "auto"}
      tone={signo ? "up" : "neutral"}
    />
  );
  return antes ? (
    <>
      {antes} {plata}
    </>
  ) : (
    plata
  );
}

/** Panel del plazo fijo: el mismo para crear uno, editar el que está en curso y renovarlo. */
export function PanelPlazo(p: {
  apertura: AperturaPlazo | null;
  onCerrar: () => void;
  /** Pasar de editar a renovar: el panel se vuelve a abrir con el nuevo modo. */
  onAbrir: (base: BasePlazo) => void;
  activos: ReadonlyMap<string, ActivoF>;
  /** Dónde se bloquea («Nexo»). */
  plataforma: string;
  /** Lo que tenés del activo en esa plataforma hoy. */
  tenencia: bigint;
  plazos: readonly PlazoF[];
  ctx: Omit<Contexto, "disponible">;
}) {
  // mientras se cierra sigue mostrando lo último que abrió
  const [ultima, setUltima] = useState(p.apertura);
  if (p.apertura && p.apertura !== ultima) setUltima(p.apertura);
  if (!ultima) return null;
  return <Formulario key={ultima.vez} a={ultima} abierto={!!p.apertura} {...p} />;
}

function Formulario(
  p: {
    a: AperturaPlazo;
    abierto: boolean;
  } & Parameters<typeof PanelPlazo>[0],
) {
  const { base } = p.a;
  const hoyF = p.ctx.hoyF;
  const guardar = useCambios();
  const activo = p.activos.get(base.activoId);
  const tick = activo?.ticker ?? "";
  const nexo = [...p.activos.values()].find((a) => a.ticker === "NEXO");
  const [f, setF] = useState<FormPlazo>(() => formDe(base, nexo?.id ?? base.activoId, hoyF));
  const [intentado, setIntentado] = useState(false);
  const set = (x: Partial<FormPlazo>) => setF((s) => ({ ...s, ...x }));

  // lo libre sin el plazo que se edita o se renueva: ese vuelve a estar disponible
  const bloqueado = p.plazos
    .filter(
      (x) =>
        !(base.modo !== "nuevo" && x.id === base.plazo?.id) && x.desde <= hoyF && hoyF < x.hasta,
    )
    .reduce((t, x) => t + cantidad(x.cantidad), 0n);
  const ctx: Contexto = { ...p.ctx, disponible: p.tenencia - bloqueado };
  const x = calcular(f, base, ctx);
  const err = intentado ? x.errores : {};
  const plazo = base.plazo;

  function guardarTodo() {
    if (Object.keys(x.errores).length) {
      setIntentado(true);
      return;
    }
    guardar(cambiosDe(f, base, x), { aviso: avisoDe(f, base, x, tick) });
    p.onCerrar();
  }
  function borrarTodo() {
    if (!plazo) return;
    guardar(borrarPlazo(plazo), {
      aviso: `Borraste el plazo fijo de ${cantTexto(cantidad(plazo.cantidad), 0)} ${tick}`,
    });
    p.onCerrar();
  }

  const libreHoy = cantTexto(ctx.disponible);
  const titulo =
    base.modo === "nuevo"
      ? "Nuevo plazo fijo"
      : base.modo === "renovar"
        ? "Renovar plazo fijo"
        : `Plazo fijo de ${cantTexto(cantidad(plazo?.cantidad ?? "0"), 0)} ${tick}`;
  const desc =
    base.modo === "nuevo"
      ? `Bloqueás ${tick} de ${p.plataforma} a una tasa fija. Siguen siendo tuyos y cuentan en lo que tenés.`
      : base.modo === "renovar"
        ? `El nuevo arranca el día que vence el actual, el ${fechaLarga(plazo?.hasta ?? hoyF)}.`
        : `Vence el ${fechaLarga(plazo?.hasta ?? hoyF)}. Si Nexo lo renueva solo, entra con el próximo export.`;
  const cantHint =
    base.modo === "nuevo"
      ? `Tenés ${libreHoy} libres`
      : base.modo === "renovar" && plazo
        ? `Los ${cantTexto(cantidad(plazo.cantidad), 0)} del que vence`
        : undefined;

  const plazos: TabItem[] = MESES_DE_PLAZO.map((m) => ({
    value: String(m),
    label: m === 1 ? "1 mes" : `${m} meses`,
    icon: "calendar-minimalistic",
  }));
  const pagos: TabItem[] = [
    ...(nexo ? [{ value: nexo.id, label: "NEXO", icon: "bitcoin" as const }] : []),
    { value: base.activoId, label: tick, icon: "dollar-minimalistic" },
  ];

  return (
    <Sheet
      open={p.abierto}
      onClose={p.onCerrar}
      eyebrow="Plazo fijo"
      icon="lock-keyhole-minimalistic"
      title={titulo}
      description={desc}
      width={480}
      footer={
        <>
          <Button variant="ghost" onClick={p.onCerrar}>
            Cancelar
          </Button>
          {base.modo === "editar" && plazo && (
            <Button
              variant="secondary"
              icon="refresh"
              onClick={() => p.onAbrir({ ...base, modo: "renovar" })}
            >
              Renovar
            </Button>
          )}
          <Button variant="primary" onClick={guardarTodo}>
            {base.modo === "renovar" ? "Renovar" : "Guardar"}
          </Button>
        </>
      }
      footerStart={
        base.modo === "editar" && plazo ? (
          <Button variant="ghost" destructive icon="trash-bin-minimalistic" onClick={borrarTodo}>
            Borrar
          </Button>
        ) : undefined
      }
    >
      <div className="panel-form">
        <div className="panel-f2">
          <TextField
            label="Cantidad"
            defaultValue={f.cantidad}
            onChange={(e) => set({ cantidad: e.target.value })}
            placeholder="0"
            inputMode="decimal"
            suffix={tick}
            hint={cantHint}
            error={err.cantidad}
          />
          <DatePicker
            label="Desde"
            defaultValue={deFecha(f.desde)}
            onChange={(d) => set({ desde: hoy(d) as Fecha })}
          />
        </div>
        <div className="panel-campo">
          <span className="fa-field__label">Plazo</span>
          <div>
            <Tabs
              items={plazos}
              value={String(f.meses)}
              onChange={(v) => set({ meses: Number(v) })}
              variant="segmented"
              aria-label="Plazo"
            />
          </div>
        </div>
        <div className="panel-f2">
          <TextField
            label="Tasa anual"
            defaultValue={f.tasa}
            onChange={(e) => set({ tasa: e.target.value })}
            placeholder="0"
            inputMode="decimal"
            suffix="%"
            error={err.tasa}
          />
          <div className="panel-campo">
            <span className="fa-field__label">Paga en</span>
            <div>
              <Tabs
                items={pagos}
                value={f.pagaEn}
                onChange={(v) => set({ pagaEn: v })}
                variant="segmented"
                aria-label="En qué paga el interés"
              />
            </div>
          </div>
        </div>
      </div>
      <Section title="Así queda">
        <Details items={x.resumen.map((l) => ({ label: l.label, value: <Valor l={l} /> }))} />
      </Section>
    </Sheet>
  );
}
