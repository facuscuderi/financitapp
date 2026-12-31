import { useQuery } from "@tanstack/react-query";
import { type ReactNode, useState } from "react";
import { borrar, consultas, cuentaAl, type DatosCompartidos, type Fila, nuevaId } from "../../data";
import { cuentaDelGrupo } from "../../data/grupoCuenta";
import { type Currency, type Money, mesDe, neg } from "../../domain";
import type { Persona } from "../compartido";
import {
  Amount,
  AmountInput,
  DatePicker,
  Details,
  Section,
  Select,
  Tabs,
  type TabsProps,
  TextField,
} from "../ds";
import { hoy, nombreMes } from "../formato";
import type { GrupoCon } from "../grupo";
import { useCambios } from "../useCambios";
import { useCambiosDeGrupo } from "../useCambiosDeGrupo";
import { useCompartido } from "../useCompartido";
import { useDolarDelGrupo } from "../useDolarDelGrupo";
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

/** De quién es el pago: uno nuevo con una persona, o uno guardado para editarlo o borrarlo. */
export interface DeQuienEsElPago {
  persona: Persona;
  pago?: Fila<"pagos_entre_personas">;
  moneda: Currency;
  /** Un pago del grupo, que ven los dos: la cuenta y el pago salen de acá y no de `pago`. */
  grupo?: { g: GrupoCon; pago?: Fila<"pagos_de_grupo"> };
}

/** Lo que necesita el formulario de un pago, sea del grupo o de la cuenta que llevás solo vos. */
export interface DatosDelPago {
  persona: Persona;
  moneda: Currency;
  /** El que se edita. */
  pago?: PagoGuardado;
  /** El saldo a fin de un mes, sin este pago. */
  saldoAl: (mes: string) => Money;
  /** Si lo ven los dos: dice qué es solo tuyo y desde cuándo se puede anotar. */
  grupo?: GrupoCon;
  onGuardar: (f: FormSaldar) => void;
  onBorrar: () => void;
}

/** Junta lo que hace falta para cargar o editar un pago, y dibuja cuando está. */
export function ConSuCuenta(p: {
  a: DeQuienEsElPago;
  /** Lo compartido, si la pantalla ya lo tiene. Sin esto se pide recién acá. */
  datos?: DatosCompartidos | null;
  children: (x: DatosDelPago) => ReactNode;
}) {
  if (p.a.grupo)
    return (
      <DelGrupo a={p.a} x={p.a.grupo}>
        {p.children}
      </DelGrupo>
    );
  if (p.datos === undefined) return <ConSusDatos a={p.a}>{p.children}</ConSusDatos>;
  if (!p.datos) return null;
  return (
    <Solo a={p.a} datos={p.datos}>
      {p.children}
    </Solo>
  );
}

type Hijos = { children: (x: DatosDelPago) => ReactNode };

function ConSusDatos(p: { a: DeQuienEsElPago } & Hijos) {
  const { datos } = useCompartido();
  if (!datos) return null;
  return (
    <Solo a={p.a} datos={datos}>
      {p.children}
    </Solo>
  );
}

/** Con alguien sin grupo: la cuenta la llevás solo vos. */
function Solo(p: { a: DeQuienEsElPago; datos: DatosCompartidos } & Hijos) {
  const { persona, pago, moneda } = p.a;
  const guardar = useCambios();
  // el saldo sin este pago (al editar, sin el guardado)
  const sinEste = { ...p.datos, pagos: p.datos.pagos.filter((x) => x.id !== pago?.id) };
  return p.children({
    persona,
    moneda,
    pago,
    saldoAl: (mes) => cuentaAl(persona, sinEste, mes, moneda).saldo,
    onGuardar: (f) =>
      guardar(cambiosDeSaldar(f, { persona: persona.id, moneda, pago }), {
        aviso: pago
          ? "Guardaste el pago"
          : f.sentido === "me_paso"
            ? `Anotaste lo que te pagó ${persona.nombre}`
            : `Anotaste lo que le pagaste a ${persona.nombre}`,
      }),
    onBorrar: () => {
      if (pago) guardar([borrar("pagos_entre_personas", pago)], { aviso: "Borraste el pago" });
    },
  });
}

/** Con alguien del grupo: el pago lo ven los dos; la cuenta y la nota, cada uno las suyas. */
function DelGrupo(p: { a: DeQuienEsElPago; x: NonNullable<DeQuienEsElPago["grupo"]> } & Hijos) {
  const { g, pago } = p.x;
  const { datos } = useDatosDelGrupo(g);
  const cambios = useCambiosDeGrupo();
  const mios = useQuery(consultas.misPagosDeGrupo());
  const mio = pago && mios.data?.find((m) => m.pago_id === pago.id);
  const moneda = (pago?.moneda as Currency | undefined) ?? p.a.moneda;
  const dolar = useDolarDelGrupo(datos, g, moneda);
  // guardar sin saber lo tuyo lo borraría
  if (!datos || dolar.esperando || dolar.error || (pago && !mios.data)) return null;
  const sinEste = { ...datos, pagos: datos.pagos.filter((x) => x.id !== pago?.id) };
  return p.children({
    persona: p.a.persona,
    moneda,
    pago: pago && pagoDelGrupo(pago, mio, g.yo),
    saldoAl: (mes) => cuentaDelGrupo(sinEste, g.yo, mes, moneda, dolar.cambio).saldo,
    grupo: g,
    onGuardar: (f) => {
      const x = pagoAGuardar(f, g, moneda, pago?.id ?? nuevaId());
      if (x) void cambios.guardarPago(g, x, pago, mio);
    },
    onBorrar: () => {
      if (pago) void cambios.borrarPago(g, pago);
    },
  });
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

/**
 * El formulario de un pago entre los dos: arranca en lo que se deben, para el lado que los deja a mano. `cuerpo` son los
 * campos y `guardar` da si se pudo (si falta algo, lo marca).
 */
export function usePago(x: DatosDelPago, tabs: TabsProps["variant"] = "line") {
  const { persona, pago, moneda, saldoAl, grupo } = x;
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
  const set = (y: Partial<FormSaldar>) => setF((s) => ({ ...s, ...y }));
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

  function guardar(): boolean {
    if (Object.keys(errores).length) {
      setIntentado(true);
      return false;
    }
    x.onGuardar(form);
    return true;
  }

  const cuerpo = (
    <>
      <Tabs
        items={[
          { value: "me_paso", icon: "arrow-left-down", label: `${nombre} te pagó` },
          { value: "le_pase", icon: "arrow-right-up", label: `Le pagaste a ${nombre}` },
        ]}
        value={form.sentido}
        onChange={(v) => set({ sentido: v as Sentido })}
        variant={tabs}
        aria-label="Quién le pagó a quién"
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
    </>
  );
  return { cuerpo, guardar };
}
