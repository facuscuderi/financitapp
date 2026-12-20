import { useState } from "react";
import { borrar, cuentaAl, type DatosCompartidos, type Fila } from "../../data";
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
import { useCambios } from "../useCambios";
import { useCompartido } from "../useCompartido";
import { opcionDeMedio, simbolo, useCatalogo } from "./catalogo";
import { aFecha, CUENTAS } from "./formulario";
import {
  cambiosDeSaldar,
  erroresDe,
  type FormSaldar,
  formDeSaldar,
  type Sentido,
  saldoCon,
} from "./saldar";
import "./panel.css";

/** Qué abre el panel: saldar con una persona, o un pago guardado para editarlo o borrarlo. */
export interface AperturaSaldar {
  persona: Persona;
  pago?: Fila<"pagos_entre_personas">;
  moneda: Currency;
  /** Arriba del título en un pago nuevo: «Familia», «Agos». */
  eyebrow: string;
  vez: number;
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
  if (p.datos === undefined)
    return <ConSusDatos a={ultima} abierto={!!p.apertura} onCerrar={p.onCerrar} />;
  if (!p.datos) return null;
  return (
    <Formulario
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
  return (
    <Formulario key={p.a.vez} a={p.a} abierto={p.abierto} onCerrar={p.onCerrar} datos={datos} />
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
  a: AperturaSaldar;
  abierto: boolean;
  onCerrar: () => void;
  datos: DatosCompartidos;
}) {
  const { a, datos } = p;
  const cat = useCatalogo();
  const guardar = useCambios();
  const { persona, pago, moneda } = a;
  const sim = simbolo(moneda);
  const mesHoy = mesDe(hoy());
  // el saldo sin este pago (al editar, sin el guardado), hasta el mes del pago o el de hoy si es antes
  const sinEste = { ...datos, pagos: datos.pagos.filter((x) => x.id !== pago?.id) };
  const saldoAl = (mes: string) => cuentaAl(persona, sinEste, mes, moneda).saldo;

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
  // los meses son texto ISO: el más tarde es el último al ordenar
  const mes = [mesHoy, mesPago].sort()[1] ?? mesHoy;
  const antes = saldoAl(mes);
  const despues = saldoCon(antes, form);
  const errores = erroresDe(form);
  const err = intentado ? errores : {};
  const meDio = form.sentido === "me_paso";
  const nombre = persona.nombre;
  const medio = cat.medios.find((m) => m.id === pago?.medio_id);

  function guardarTodo() {
    if (Object.keys(errores).length) {
      setIntentado(true);
      return;
    }
    const cambios = cambiosDeSaldar(form, { persona: persona.id, moneda, pago });
    guardar(cambios, {
      aviso: pago
        ? "Guardaste el pago"
        : meDio
          ? `Anotaste lo que te pasó ${nombre}`
          : `Anotaste lo que le pasaste a ${nombre}`,
    });
    p.onCerrar();
  }

  function borrarTodo() {
    if (!pago) return;
    guardar([borrar("pagos_entre_personas", pago)], { aviso: "Borraste el pago" });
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
      eyebrow={pago ? "Editar pago" : a.eyebrow}
      icon="hand-money"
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
      <div>
        <Tabs
          items={[
            { value: "me_paso", icon: "arrow-left-down", label: `${nombre} te pasó` },
            { value: "le_pase", icon: "arrow-right-up", label: `Le pasaste a ${nombre}` },
          ]}
          value={form.sentido}
          onChange={(v) => set({ sentido: v as Sentido })}
          variant="segmented"
          aria-label="Quién le pasó a quién"
        />
      </div>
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
          <DatePicker label="Fecha" defaultValue={f.fecha} onChange={(d) => set({ fecha: d })} />
          {cuentas.length > 0 && (
            <Select
              label={meDio ? "Dónde entró" : "Desde dónde"}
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
        defaultValue={f.nota}
        onChange={(e) => set({ nota: e.target.value })}
        placeholder="Opcional"
      />
    </Sheet>
  );
}
