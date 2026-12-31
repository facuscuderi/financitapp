import { useQuery, useQueryClient } from "@tanstack/react-query";
import { type CSSProperties, useState } from "react";
import { consultas, nuevaId } from "../../data";
import { type Currency, mesDe, sumarMeses } from "../../domain";
import { esDeLaPlanilla, filaDePlan, planesDesde } from "../cuotas";
import {
  AmountInput,
  Button,
  CheckTile,
  DatePicker,
  Details,
  Section,
  Select,
  Sheet,
  TextField,
  useToast,
} from "../ds";
import { hoy, nombreMes } from "../formato";
import { type GastoAbierto, gastoEnCache, leerGasto } from "../gastoAbierto";
import { textoDeFalla } from "../grupo";
import { useCambio } from "../useCambio";
import { useCambios } from "../useCambios";
import { avisoDeGuardado, useCambiosDeGrupo } from "../useCambiosDeGrupo";
import { useDolarDelGrupo } from "../useDolarDelGrupo";
import { useDatosDelGrupo, useGrupos } from "../useGrupo";
import { opcionDeMedio, simbolo, useCatalogo } from "./catalogo";
import { cuandoEntra, mesLargo, resumenDeCuota } from "./cuota";
import { aDondeVa, calcularEnGrupo, destinoDe, mesesParaElegir, parecidoA } from "./enGrupo";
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
  opcionesDeCuotas,
  puedeConModo,
  VOS,
} from "./formulario";
import type { AperturaCuota } from "./PanelCuota";
import { Valor } from "./PanelFijo";
import { QuienPago } from "./QuienPago";
import { Repetido } from "./Repetido";
import { ValorDeLinea } from "./ValorDeLinea";
import "./panel.css";

/** El formulario de una compra en cuotas (`PanelCuota` lo baja aparte). */
export function FormularioCuota({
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
  const { cambio } = useCambio(a.vista, "ARS");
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
    cambio,
  );
  const resumen = resumenDeCuota(c, a.vista, otros, { cat, cambio });

  // con alguien del grupo, se guarda en el grupo y la ven los dos
  const { grupos, fichas, listo: gruposListos, reintentar } = useGrupos();
  const alGrupo = useCambiosDeGrupo();
  const qc = useQueryClient();
  const { show } = useToast();
  const va = aDondeVa(form, c, cat, tocado ? undefined : guardado);
  const destino = destinoDe(form, c, va.mes, grupos);
  const g = destino && !destino.no ? destino.g : undefined;
  const { datos } = useDatosDelGrupo(g);
  const vistaDelSaldo = a.base.kind === "nuevo" ? a.base.moneda : "ARS";
  const dolar = useDolarDelGrupo(datos, g, moneda === "USD" ? moneda : vistaDelSaldo);
  const [id] = useState(nuevaId);
  const cg = g
    ? calcularEnGrupo({
        id,
        f: form,
        c,
        cat,
        g,
        abierto: null,
        datos,
        vista: vistaDelSaldo,
        cambio: dolar.cambio,
        guardado: tocado ? undefined : guardado,
      })
    : null;
  const [repetido, setRepetido] = useState<GastoAbierto | null>(null);
  const [preguntando, setPreguntando] = useState(false);
  // si la base avisó cuando el panel ya estaba cerrado, vuelve con todo lo que habías puesto
  const [reabierto, setReabierto] = useState(false);
  function cerrar() {
    setPreguntando(false);
    setReabierto(false);
    onCerrar();
  }
  // lo de la planilla tiene solo el mes de compra mientras no cambies la fecha, el medio ni quién pagó
  const planilla = !tocado && !!editando && (sinMedio || esDeLaPlanilla(editando));
  const entra = cuandoEntra(cg ? { ...c, mes: cg.va.mes } : c, aFecha(form.fecha), cat, planilla);
  const err = intentado ? c.errores : {};
  const sim = simbolo(moneda).trim();
  const vista = nombreMes(a.vista);

  async function preguntarPor(gastoId: string, yo: string) {
    const x =
      gastoEnCache(qc, gastoId, yo) ?? (await leerGasto(qc, gastoId, true).catch(() => null));
    if (x) setRepetido(x);
    setPreguntando(!!x);
    return !!x;
  }
  function guardarEnGrupo(seguro: boolean) {
    if (!g || !cg?.x) return;
    void alGrupo.guardar(
      g,
      cg.x,
      { yo: g.yo, fichas, desde: g.desde, mia: editando ?? undefined },
      {
        aviso: avisoDeGuardado(cg.x, g, true, mesDe(hoy())),
        repetido: seguro,
        alFallar: (falla) => {
          if (falla.codigo !== "repetido" || !falla.detalle) return false;
          void preguntarPor(falla.detalle, g.yo).then((ok) => setReabierto(ok));
          return true;
        },
      },
    );
  }

  function guardarTodo() {
    if (Object.keys(c.errores).length) {
      setIntentado(true);
      return;
    }
    // sin saber todavía si hay un grupo, algo compartido no se puede guardar en el lugar que va
    if (!gruposListos && (c.pagadoPor || c.con.length)) {
      reintentar();
      show({ icon: "close-circle", message: textoDeFalla("no_se_pudo", "") });
      return;
    }
    if (g && cg?.x) {
      const igual = parecidoA(cg.x, datos?.gastos ?? []);
      if (igual)
        void preguntarPor(igual.id, g.yo).then((ok) => {
          if (ok) return;
          guardarEnGrupo(false);
          cerrar();
        });
      else {
        guardarEnGrupo(false);
        cerrar();
      }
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
    cerrar();
  }
  function borrarTodo() {
    guardar(cambiosDeBorrar(base), {
      aviso: `Borraste ${editando?.descripcion ?? form.nombre.trim()}`,
    });
    cerrar();
  }

  const fila = editando ? filaDePlan(editando, a.vista, cat) : null;
  const desc = !fila
    ? undefined
    : fila.numero < 1
      ? `Empieza en ${mesLargo(fila.desde).toLowerCase()}`
      : `En ${vista} va la ${fila.numero} de ${fila.de}, termina en ${mesLargo(fila.hasta).toLowerCase()}`;

  const conModo = puedeConModo(c);

  return (
    <>
      <Sheet
        open={(abierto || reabierto) && !preguntando}
        onClose={cerrar}
        title={editando ? editando.descripcion : "Nueva compra en cuotas"}
        description={desc}
        width={480}
        footer={
          <>
            <Button variant="ghost" onClick={cerrar}>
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
          <TextField
            label="Concepto"
            defaultValue={f.nombre}
            onChange={(e) => set({ nombre: e.target.value })}
            placeholder="Ej. Heladera"
            error={err.nombre}
          />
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
            label="Cuotas"
            options={opcionesDeCuotas(c.total, sim, false)}
            value={String(form.cuotas)}
            showHint
            onChange={(v) => set({ cuotas: Number(v) })}
          />
          <Select
            label="Con qué pagaste"
            options={lista.map(opcionDeMedio)}
            value={form.quien === VOS ? (form.medio ?? undefined) : ""}
            placeholder={form.quien === VOS ? undefined : `Pagó ${nombreDe(cat, form.quien)}`}
            disabled={form.quien !== VOS}
            onChange={(v) => set({ medio: v })}
            error={err.medio}
          />
          <CheckTile
            brand="modo"
            label="Con MODO"
            checked={conModo && form.conModo}
            disabled={!conModo}
            onChange={(on) => set({ conModo: on })}
          />
          <DatePicker
            label="Fecha de compra"
            value={form.fecha}
            onChange={(d) => set({ fecha: d })}
          />
          <QuienPago valor={form} cat={cat} onChange={set} />
          {/* si pagó la otra persona no se sabe con qué tarjeta: se elige */}
          {cg?.va.eligeMes && (
            <Select
              label="Primera cuota"
              options={mesesParaElegir(cg.va.mes, mesDe(hoy()))}
              value={cg.va.mes}
              onChange={(v) => set({ mesVa: v })}
            />
          )}
        </div>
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
            items={
              cg
                ? cg.resumen.map((l) => ({ label: l.label, value: <ValorDeLinea l={l} /> }))
                : resumen.map((l) => ({ label: l.label, value: <Valor l={l} sim={sim} /> }))
            }
          />
        </Section>
      </Sheet>
      {repetido && g && (
        <Repetido
          abierto={preguntando}
          g={g}
          otro={repetido}
          onDistintos={() => {
            guardarEnGrupo(true);
            cerrar();
          }}
          onMismo={() => {
            const message =
              repetido.cargo?.miembro_id === g.yo
                ? "Quedó el que ya habías cargado"
                : `Quedó el que cargó ${g.nombre}`;
            // la tuya, que estaba suelta, sobra: es la misma compra
            if (editando) guardar(cambiosDeBorrar(base), { aviso: message });
            else show({ icon: "check-circle", message });
            cerrar();
          }}
          onCerrar={() => setPreguntando(false)}
        />
      )}
    </>
  );
}
