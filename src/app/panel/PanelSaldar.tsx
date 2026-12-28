import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { borrar, consultas, cuentaAl, type DatosCompartidos, type Fila, nuevaId } from "../../data";
import { cuentaDelGrupo } from "../../data/grupoCuenta";
import { type Currency, type Money, mesDe, neg } from "../../domain";
import type { Persona } from "../compartido";
import {
  Amount,
  AmountInput,
  Button,
  DatePicker,
  Details,
  Section,
  Select,
  Sheet,
  Tabs,
  TextField,
} from "../ds";
import { hoy, MESES, nombreMes } from "../formato";
import type { GrupoCon } from "../grupo";
import { useCambios } from "../useCambios";
import { useCambiosDeGrupo } from "../useCambiosDeGrupo";
import { useCompartido } from "../useCompartido";
import { useDatosDelGrupo } from "../useGrupo";
import { opcionDeMedio, simbolo, useCatalogo } from "./catalogo";
import { aFecha, CUENTAS } from "./formulario";
import {
  cambiosDeSaldar,
  erroresDe,
  type FormSaldar,
  formDeSaldar,
  type PagoGuardado,
  pagoAGuardar,
  pagoDelGrupo,
  type Sentido,
  saldoCon,
} from "./saldar";
import "./panel.css";

/** Qué abre el panel: saldar con una persona, o un pago guardado para editarlo o borrarlo. */
export interface AperturaSaldar {
  persona: Persona;
  pago?: Fila<"pagos_entre_personas">;
  moneda: Currency;
  vez: number;
  /** Un pago del grupo, que ven los dos: la cuenta y el pago salen de acá y no de `pago`. */
  grupo?: { g: GrupoCon; pago?: Fila<"pagos_de_grupo"> };
}

interface Props {
  apertura: AperturaSaldar | null;
  onCerrar: () => void;
  /** Lo compartido para «Así queda». Sin esto (Movimientos), el panel lo pide al abrirse. */
  datos?: DatosCompartidos | null;
}

/** Panel para saldar: lo que te pasó alguien o lo que le pasaste. El mismo para cargar, editar y borrar. */
export function PanelSaldar(p: Props) {
  // mientras se cierra sigue mostrando lo último que abrió
  const [ultima, setUltima] = useState(p.apertura);
  if (p.apertura && p.apertura !== ultima) setUltima(p.apertura);
  if (!ultima) return null;
  if (ultima.grupo)
    return <DelGrupo a={ultima} x={ultima.grupo} abierto={!!p.apertura} onCerrar={p.onCerrar} />;
  if (p.datos === undefined)
    return <ConSusDatos a={ultima} abierto={!!p.apertura} onCerrar={p.onCerrar} />;
  if (!p.datos) return null;
  return (
    <Solo
      key={ultima.vez}
      a={ultima}
      abierto={!!p.apertura}
      onCerrar={p.onCerrar}
      datos={p.datos}
    />
  );
}

/** Las consultas de lo compartido corren recién cuando se abre el panel, no en cada pantalla que lo usa. */
function ConSusDatos(p: { a: AperturaSaldar; abierto: boolean; onCerrar: () => void }) {
  const { datos } = useCompartido();
  if (!datos) return null;
  return <Solo key={p.a.vez} a={p.a} abierto={p.abierto} onCerrar={p.onCerrar} datos={datos} />;
}

/** Con alguien sin grupo: la cuenta la llevás solo vos. */
function Solo(p: {
  a: AperturaSaldar;
  abierto: boolean;
  onCerrar: () => void;
  datos: DatosCompartidos;
}) {
  const { persona, pago, moneda } = p.a;
  const guardar = useCambios();
  // el saldo sin este pago (al editar, sin el guardado)
  const sinEste = { ...p.datos, pagos: p.datos.pagos.filter((x) => x.id !== pago?.id) };
  return (
    <Formulario
      persona={persona}
      moneda={moneda}
      abierto={p.abierto}
      onCerrar={p.onCerrar}
      pago={pago}
      saldoAl={(mes) => cuentaAl(persona, sinEste, mes, moneda).saldo}
      onGuardar={(f) =>
        guardar(cambiosDeSaldar(f, { persona: persona.id, moneda, pago }), {
          aviso: pago
            ? "Guardaste el pago"
            : f.sentido === "me_paso"
              ? `Anotaste lo que te pasó ${persona.nombre}`
              : `Anotaste lo que le pasaste a ${persona.nombre}`,
        })
      }
      onBorrar={() => {
        if (pago) guardar([borrar("pagos_entre_personas", pago)], { aviso: "Borraste el pago" });
      }}
    />
  );
}

/** Con alguien del grupo: el pago lo ven los dos; la cuenta y la nota, cada uno las suyas. */
function DelGrupo(p: {
  a: AperturaSaldar;
  x: NonNullable<AperturaSaldar["grupo"]>;
  abierto: boolean;
  onCerrar: () => void;
}) {
  const { g, pago } = p.x;
  const { datos } = useDatosDelGrupo(g);
  const { persona } = p.a;
  const cambios = useCambiosDeGrupo();
  const mios = useQuery(consultas.misPagosDeGrupo());
  const mio = pago && mios.data?.find((m) => m.pago_id === pago.id);
  // guardar sin saber lo tuyo lo borraría
  if (!datos || (pago && !mios.data)) return null;
  const moneda = (pago?.moneda as Currency | undefined) ?? p.a.moneda;
  const sinEste = { ...datos, pagos: datos.pagos.filter((x) => x.id !== pago?.id) };
  return (
    <Formulario
      key={p.a.vez}
      persona={persona}
      moneda={moneda}
      abierto={p.abierto}
      onCerrar={p.onCerrar}
      pago={pago && pagoDelGrupo(pago, mio, g.yo)}
      saldoAl={(mes) => cuentaDelGrupo(sinEste, g.yo, mes, moneda).saldo}
      grupo={g}
      onGuardar={(f) => {
        const x = pagoAGuardar(f, g, moneda, pago?.id ?? nuevaId());
        if (x) void cambios.guardarPago(g, x, pago, mio);
      }}
      onBorrar={() => {
        if (pago) void cambios.borrarPago(g, pago);
      }}
    />
  );
}

/** «Agos te debe $ 82.310,00», «Le debés $ 7.800,00» o «Quedan a mano». */
function Frase({ nombre, saldo, sim }: { nombre: string; saldo: Money; sim: string }) {
  if (saldo.amount === 0n) return <>Quedan a mano</>;
  const teDebe = saldo.amount > 0n;
  return (
    <>
      {teDebe ? `${nombre} te debe ` : "Le debés "}
      <Amount
        money={teDebe ? saldo : neg(saldo)}
        currency={sim}
        size="sm"
        tone={teDebe ? "up" : "down"}
      />
    </>
  );
}

function Formulario(p: {
  persona: Persona;
  moneda: Currency;
  abierto: boolean;
  onCerrar: () => void;
  /** El que se edita. */
  pago?: PagoGuardado;
  /** El saldo a fin de un mes, sin este pago. */
  saldoAl: (mes: string) => Money;
  /** Si lo ven los dos: dice qué es solo tuyo y desde cuándo se puede anotar. */
  grupo?: GrupoCon;
  onGuardar: (f: FormSaldar) => void;
  onBorrar: () => void;
}) {
  const { persona, pago, moneda, saldoAl, grupo } = p;
  const cat = useCatalogo();
  const sim = simbolo(moneda);
  const mesHoy = mesDe(hoy());

  const cuentas = cat.medios.filter(
    (m) => CUENTAS.has(m.tipo) && (!m.borrado_at || m.id === pago?.medio_id),
  );
  const [f, setF] = useState<FormSaldar>(() =>
    formDeSaldar(saldoAl(mesHoy), pago, cuentas[0]?.id ?? null),
  );
  const [intentado, setIntentado] = useState(false);
  const set = (x: Partial<FormSaldar>) => setF((s) => ({ ...s, ...x }));
  // si el catálogo llegó después de abrir, la cuenta sale de la primera
  const form: FormSaldar = { ...f, medio: f.medio ?? (pago ? null : (cuentas[0]?.id ?? null)) };

  const mesPago = mesDe(aFecha(form.fecha));
  // hasta el mes del pago o el de hoy si es antes. Los meses son texto ISO: el más tarde es el último al ordenar
  const mes = [mesHoy, mesPago].sort()[1] ?? mesHoy;
  const antes = saldoAl(mes);
  const despues = saldoCon(antes, form);
  const errores = erroresDe(form, grupo?.desde);
  const err = intentado ? errores : {};
  const meDio = form.sentido === "me_paso";
  const nombre = persona.nombre;
  const medio = cat.medios.find((m) => m.id === pago?.medio_id);

  function guardarTodo() {
    if (Object.keys(errores).length) {
      setIntentado(true);
      return;
    }
    p.onGuardar(form);
    p.onCerrar();
  }

  function borrarTodo() {
    p.onBorrar();
    p.onCerrar();
  }

  const fechaGuardada = pago ? pago.fecha.split("-").map(Number) : null;
  const desc =
    pago && fechaGuardada
      ? `${fechaGuardada[2]} de ${MESES[(fechaGuardada[1] ?? 1) - 1]}${medio ? `, en ${medio.nombre}` : ""}`
      : undefined;

  return (
    <Sheet
      open={p.abierto}
      onClose={p.onCerrar}
      title={
        pago
          ? pago.sentido === "me_paso"
            ? `${nombre} te pasó`
            : `Le pasaste a ${nombre}`
          : `Saldar con ${nombre}`
      }
      description={desc}
      width={480}
      footer={
        <>
          <Button variant="ghost" onClick={p.onCerrar}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={guardarTodo}>
            Guardar
          </Button>
        </>
      }
      footerStart={
        pago ? (
          <Button variant="ghost" destructive icon="trash-bin-minimalistic" onClick={borrarTodo}>
            Borrar
          </Button>
        ) : undefined
      }
    >
      <Tabs
        items={[
          { value: "me_paso", icon: "arrow-left-down", label: `${nombre} te pasó` },
          { value: "le_pase", icon: "arrow-right-up", label: `Le pasaste a ${nombre}` },
        ]}
        value={form.sentido}
        onChange={(v) => set({ sentido: v as Sentido })}
        aria-label="Quién le pasó a quién"
      />
      <div className="panel-form">
        <AmountInput
          label="Monto"
          size="md"
          currency={sim}
          defaultValue={f.monto ?? undefined}
          onChange={(v) => set({ monto: v })}
          placeholder="0"
          error={err.monto}
        />
        {/* sin cuentas (débito, saldo, efectivo) cargadas, no hay dónde elegir: solo la fecha */}
        <div className={cuentas.length ? "panel-f2" : undefined}>
          <DatePicker
            label="Fecha"
            defaultValue={f.fecha}
            onChange={(d) => set({ fecha: d })}
            error={err.fecha}
          />
          {cuentas.length > 0 && (
            <Select
              label={meDio ? "Dónde entró" : "Desde dónde"}
              hint={grupo && "Solo lo ves vos"}
              options={cuentas.map(opcionDeMedio)}
              value={form.medio ?? undefined}
              onChange={(v) => set({ medio: v })}
            />
          )}
        </div>
      </div>
      <Section title="Así queda">
        <Details
          items={[
            {
              label: mes === mesHoy ? "Hoy" : `A fin de ${nombreMes(mes)}`,
              value: <Frase nombre={nombre} saldo={antes} sim={sim} />,
            },
            {
              label: "Con este pago",
              value: <Frase nombre={nombre} saldo={despues} sim={sim} />,
            },
            { label: "Gasto del mes", value: "No cambia: tu parte ya está contada" },
          ]}
        />
      </Section>
      <TextField
        label="Nota"
        hint={grupo && "Solo la ves vos"}
        defaultValue={f.nota}
        onChange={(e) => set({ nota: e.target.value })}
        placeholder="Opcional"
      />
    </Sheet>
  );
}
